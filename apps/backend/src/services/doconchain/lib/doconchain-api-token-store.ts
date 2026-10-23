import { Logger } from "@nestjs/common"
import { createHash } from "node:crypto"
import { and, eq } from "drizzle-orm"

import { doconchainApiTokens } from "@repo/db/schema"

import {
	decryptEnvelopeString,
	encryptEnvelopeString,
	isEnvelopeEncrypted,
} from "@/common/security/envelope-encryption"
import { env } from "@/config/env.config"

const log = new Logger("DoconchainApiTokenStore")

/** Match {@link DoconchainAdapterService} in-process cache key fingerprint. */
export function doconchainApiTokenClientKeyFingerprint(clientKey: string): string {
	return createHash("sha256").update(clientKey).digest("hex").slice(0, 16)
}

export function doconchainApiTokenCacheKey(email: string, clientKey: string): string {
	return `${email.trim().toLowerCase()}::${doconchainApiTokenClientKeyFingerprint(clientKey)}`
}

function decryptStoredToken(stored: string): string | null {
	const value = stored.trim()
	if (!value) return null
	if (!isEnvelopeEncrypted(value)) return value
	try {
		return decryptEnvelopeString(value, env.DATA_ENCRYPTION_KEY)
	} catch (err) {
		log.warn(
			`Failed to decrypt DocOnChain API token: ${err instanceof Error ? err.message : String(err)}`
		)
		return null
	}
}

function encryptTokenForStorage(token: string): string {
	if (env.DATA_ENCRYPTION_KEY?.trim()) {
		return encryptEnvelopeString(token, env.DATA_ENCRYPTION_KEY)
	}
	return token
}

export type PersistedDoconchainApiToken = {
	token: string
	expiresAtMs: number
	updatedAtMs?: number
}

/**
 * Load a still-valid DocOnChain bearer from Postgres (shared across workers / restarts).
 * Returns null when missing, expired, or undecryptable — caller may then mint.
 */
export async function loadPersistedDoconchainApiToken(args: {
	email: string
	clientKey: string
	/** Treat as expired this many ms before `expires_at` (default 30s). */
	skewMs?: number
}): Promise<PersistedDoconchainApiToken | null> {
	const email = args.email.trim().toLowerCase()
	const fingerprint = doconchainApiTokenClientKeyFingerprint(args.clientKey)
	if (!email || !fingerprint) return null

	try {
		const { db } = await import("@/common/database/database.client")
		const [row] = await db
			.select({
				tokenEncrypted: doconchainApiTokens.tokenEncrypted,
				expiresAt: doconchainApiTokens.expiresAt,
				updatedAt: doconchainApiTokens.updatedAt,
			})
			.from(doconchainApiTokens)
			.where(
				and(
					eq(doconchainApiTokens.email, email),
					eq(doconchainApiTokens.clientKeyFingerprint, fingerprint)
				)
			)
			.limit(1)

		if (!row) return null

		const expiresAtMs = row.expiresAt.getTime()
		const skewMs = args.skewMs ?? 30_000
		if (Date.now() >= expiresAtMs - skewMs) return null

		const token = decryptStoredToken(row.tokenEncrypted)
		if (!token) return null

		return { token, expiresAtMs, updatedAtMs: row.updatedAt.getTime() }
	} catch (err) {
		log.warn(
			`loadPersistedDoconchainApiToken failed email=${email}: ${
				err instanceof Error ? err.message : String(err)
			}`
		)
		return null
	}
}

/** Upsert the DocOnChain bearer so remint is not required after process restart. */
export async function persistDoconchainApiToken(args: {
	email: string
	clientKey: string
	token: string
	expiresAtMs: number
}): Promise<void> {
	const email = args.email.trim().toLowerCase()
	const fingerprint = doconchainApiTokenClientKeyFingerprint(args.clientKey)
	const token = args.token.trim()
	if (!email || !fingerprint || !token || !Number.isFinite(args.expiresAtMs)) return

	try {
		const { db } = await import("@/common/database/database.client")
		const now = new Date()
		const expiresAt = new Date(args.expiresAtMs)
		const tokenEncrypted = encryptTokenForStorage(token)

		await db
			.insert(doconchainApiTokens)
			.values({
				email,
				clientKeyFingerprint: fingerprint,
				tokenEncrypted,
				expiresAt,
				createdAt: now,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: [doconchainApiTokens.email, doconchainApiTokens.clientKeyFingerprint],
				set: {
					tokenEncrypted,
					expiresAt,
					updatedAt: now,
				},
			})
	} catch (err) {
		log.warn(
			`persistDoconchainApiToken failed email=${email}: ${
				err instanceof Error ? err.message : String(err)
			}`
		)
	}
}

/** Drop all persisted tokens for an email (e.g. after a real DocOnChain 401). */
export async function invalidatePersistedDoconchainApiTokensForEmail(email: string): Promise<void> {
	const normalized = email.trim().toLowerCase()
	if (!normalized) return

	try {
		const { db } = await import("@/common/database/database.client")
		await db.delete(doconchainApiTokens).where(eq(doconchainApiTokens.email, normalized))
	} catch (err) {
		log.warn(
			`invalidatePersistedDoconchainApiTokensForEmail failed email=${normalized}: ${
				err instanceof Error ? err.message : String(err)
			}`
		)
	}
}
