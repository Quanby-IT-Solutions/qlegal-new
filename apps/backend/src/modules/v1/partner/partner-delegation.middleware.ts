import { Logger } from "@nestjs/common"
import { randomBytes } from "node:crypto"
import { ORPCError } from "@orpc/server"
import { and, eq, isNull } from "drizzle-orm"
import type { NextFunction, Request, Response } from "express"

import { getAuth } from "@repo/auth"
import { PARTNER_USER_TOKEN_HEADER } from "@repo/contracts"
import { integrationApiKeys, integrationUserLinks, sessions, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import {
	hashPartnerSecret,
	INTEGRATION_NOTARIZATION_SCOPE,
	readIntegrationApiKeyFromHeaders,
} from "@/modules/v1/external-api/lib/integration-api-key"

import { isDelegatedRouteAllowed, signSessionCookieValue } from "./lib/partner-delegation"

export type PartnerDelegationContext = {
	apiKeyId: string
	apiKeyName: string
	linkId: string
	userId: string
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000
const SESSION_MIN_REMAINING_MS = 60 * 60 * 1000
const LAST_USED_WRITE_INTERVAL_MS = 60 * 1000

const logger = new Logger("PartnerDelegation")

class DelegationError extends Error {
	constructor(
		readonly status: number,
		readonly code: string,
		message: string
	) {
		super(message)
	}
}

let sessionCookieConfig: Promise<{ name: string; secret: string }> | null = null

function getSessionCookieConfig() {
	sessionCookieConfig ??= getAuth().$context.then(ctx => ({
		name: ctx.authCookies.sessionToken.name,
		secret: ctx.secret,
	}))
	return sessionCookieConfig
}

function headerValue(value: string | string[] | undefined): string | null {
	const raw = Array.isArray(value) ? value[0] : value
	const trimmed = raw?.trim()
	return trimmed ? trimmed : null
}

async function resolveApiKey(req: Request) {
	const plaintext = readIntegrationApiKeyFromHeaders(req.headers)
	if (!plaintext) {
		throw new DelegationError(
			401,
			"UNAUTHORIZED",
			"Partner API key required (X-Api-Key or Authorization: Bearer)"
		)
	}
	const [key] = await db
		.select({
			id: integrationApiKeys.id,
			name: integrationApiKeys.name,
			scopes: integrationApiKeys.scopes,
			revokedAt: integrationApiKeys.revokedAt,
			expiresAt: integrationApiKeys.expiresAt,
		})
		.from(integrationApiKeys)
		.where(eq(integrationApiKeys.keyHash, hashPartnerSecret(plaintext)))
		.limit(1)

	if (!key || key.revokedAt) {
		throw new DelegationError(401, "UNAUTHORIZED", "Invalid or revoked API key")
	}
	if (key.expiresAt && key.expiresAt.getTime() <= Date.now()) {
		throw new DelegationError(401, "UNAUTHORIZED", "API key expired")
	}
	if (!(key.scopes ?? []).includes(INTEGRATION_NOTARIZATION_SCOPE)) {
		throw new DelegationError(
			403,
			"FORBIDDEN",
			`API key missing required scope: ${INTEGRATION_NOTARIZATION_SCOPE}`
		)
	}
	return key
}

async function resolveLink(apiKeyId: string, userToken: string) {
	const [link] = await db
		.select({
			id: integrationUserLinks.id,
			userId: integrationUserLinks.userId,
			sessionId: integrationUserLinks.sessionId,
			lastUsedAt: integrationUserLinks.lastUsedAt,
			userDeletedAt: users.deletedAt,
			activeWorkspace: users.activeWorkspace,
			accessMode: integrationUserLinks.accessMode,
		})
		.from(integrationUserLinks)
		.innerJoin(users, eq(users.id, integrationUserLinks.userId))
		.where(
			and(
				eq(integrationUserLinks.tokenHash, hashPartnerSecret(userToken)),
				eq(integrationUserLinks.apiKeyId, apiKeyId),
				isNull(integrationUserLinks.revokedAt)
			)
		)
		.limit(1)

	if (!link || link.userDeletedAt) {
		throw new DelegationError(401, "UNAUTHORIZED", "Invalid or revoked user token")
	}
	if (link.accessMode === "connection_only") {
		throw new DelegationError(
			403,
			"FORBIDDEN",
			"This connection does not grant notarization access"
		)
	}
	return link
}

/** Reuse the link's backing session while it has >1h left; otherwise mint a fresh one. */
async function ensureSessionToken(
	link: Awaited<ReturnType<typeof resolveLink>>,
	partnerName: string,
	ipAddress: string | null
): Promise<string> {
	const now = new Date()
	if (link.sessionId) {
		const [existing] = await db
			.select({ token: sessions.token, expiresAt: sessions.expiresAt })
			.from(sessions)
			.where(and(eq(sessions.id, link.sessionId), eq(sessions.userId, link.userId)))
			.limit(1)
		if (existing && existing.expiresAt.getTime() - now.getTime() > SESSION_MIN_REMAINING_MS) {
			return existing.token
		}
	}

	const sessionId = randomBytes(24).toString("base64url")
	const token = randomBytes(32).toString("base64url")
	await db.insert(sessions).values({
		id: sessionId,
		token,
		userId: link.userId,
		expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
		ipAddress,
		userAgent: `QLegal Partner: ${partnerName}`.slice(0, 250),
		mfaRequiredAt: null,
		mfaVerifiedAt: now,
		activeWorkspace: link.activeWorkspace ?? null,
		createdAt: now,
		updatedAt: now,
	})
	await db
		.update(integrationUserLinks)
		.set({ sessionId, updatedAt: now })
		.where(eq(integrationUserLinks.id, link.id))
	if (link.sessionId) {
		await db
			.delete(sessions)
			.where(eq(sessions.id, link.sessionId))
			.catch(() => undefined)
	}
	return token
}

/** Delegated responses must never hand the backing Better Auth session cookie to the partner. */
function suppressSetCookie(res: Response) {
	const originalSetHeader = res.setHeader.bind(res)
	res.setHeader = ((name: string, value: number | string | readonly string[]) => {
		if (name.toLowerCase() === "set-cookie") return res
		return originalSetHeader(name, value)
	}) as Response["setHeader"]
}

function sendError(res: Response, status: number, code: string, message: string) {
	if (res.headersSent) return
	res.status(status).json({ statusCode: status, code, message })
}

/**
 * Express middleware: `X-Api-Key` (scope `notarization`) + `X-Qlegal-User-Token` → acts as the
 * linked user by injecting a signed Better Auth session cookie. Registered before Nest routing
 * so all existing session-based controllers work unchanged.
 */
export function createPartnerDelegationMiddleware(rateLimit: SlidingWindowRateLimitService) {
	return async (req: Request, res: Response, next: NextFunction) => {
		const userToken = headerValue(req.headers[PARTNER_USER_TOKEN_HEADER])
		if (!userToken) return next()

		const pathname = (req.originalUrl ?? req.url ?? "").split("?", 1)[0] ?? ""
		try {
			if (!isDelegatedRouteAllowed(req.method, pathname)) {
				throw new DelegationError(
					403,
					"FORBIDDEN",
					`Route not available to partner integrations: ${req.method} ${pathname}`
				)
			}

			const key = await resolveApiKey(req)
			const link = await resolveLink(key.id, userToken)

			await rateLimit.check(`partner-delegation:${link.id}`, {
				limit: 600,
				windowMs: 60_000,
				message: "Partner rate limit exceeded for this user. Try again shortly.",
				failClosed: true,
			})

			const token = await ensureSessionToken(link, key.name, req.ip ?? null)
			const cookie = await getSessionCookieConfig()

			req.headers.cookie = `${cookie.name}=${signSessionCookieValue(token, cookie.secret)}`
			delete req.headers.authorization
			delete req.headers["x-api-key"]
			delete req.headers[PARTNER_USER_TOKEN_HEADER]
			req.partnerDelegation = {
				apiKeyId: key.id,
				apiKeyName: key.name,
				linkId: link.id,
				userId: link.userId,
			}
			suppressSetCookie(res)

			const now = new Date()
			if (
				!link.lastUsedAt ||
				now.getTime() - link.lastUsedAt.getTime() > LAST_USED_WRITE_INTERVAL_MS
			) {
				void db
					.update(integrationUserLinks)
					.set({ lastUsedAt: now })
					.where(eq(integrationUserLinks.id, link.id))
					.catch(() => undefined)
				void db
					.update(integrationApiKeys)
					.set({ lastUsedAt: now })
					.where(eq(integrationApiKeys.id, key.id))
					.catch(() => undefined)
			}
			next()
		} catch (error) {
			if (error instanceof DelegationError) {
				return sendError(res, error.status, error.code, error.message)
			}
			if (error instanceof ORPCError) {
				return sendError(res, Number(error.status), String(error.code), error.message)
			}
			logger.error(
				`Partner delegation failed: ${error instanceof Error ? error.message : String(error)}`
			)
			return sendError(res, 500, "INTERNAL_SERVER_ERROR", "Partner delegation failed")
		}
	}
}
