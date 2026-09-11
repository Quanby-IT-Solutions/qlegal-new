import { Logger } from "@nestjs/common"
import { and, eq, isNull, sql } from "drizzle-orm"

import { adobeSignSubOrgCredentials, auditEvents, enpProfiles, users } from "@repo/db/schema"

import {
	decryptEnvelopeString,
	encryptEnvelopeString,
	isEnvelopeEncrypted,
} from "@/common/security/envelope-encryption"
import { env } from "@/config/env.config"

const log = new Logger("AdobeSignApiCredentials")

export type AdobeSignApiCredentialSource = "parent" | "sub-org"

export type AdobeSignApiCredentials = {
	source: AdobeSignApiCredentialSource
	oauthClientId: string
	oauthClientSecret: string
	/** Null until the firm's admin completes the one-time consent flow. */
	oauthRefreshToken: string | null
	apiBaseUrl: string
	subOrgId?: string
}

export function parentAdobeSignApiCredentialsFromEnv(): AdobeSignApiCredentials | null {
	const oauthClientId = env.ADOBE_SIGN_OAUTH_CLIENT_ID?.trim()
	const oauthClientSecret = env.ADOBE_SIGN_OAUTH_CLIENT_SECRET?.trim()
	const apiBaseUrl = env.ADOBE_SIGN_API_BASE_URL?.trim()
	if (!oauthClientId || !oauthClientSecret || !apiBaseUrl) return null
	return {
		source: "parent",
		oauthClientId,
		oauthClientSecret,
		oauthRefreshToken: env.ADOBE_SIGN_OAUTH_REFRESH_TOKEN?.trim() || null,
		apiBaseUrl,
	}
}

export function decryptStoredAdobeSignSecret(
	stored: string,
	keyMaterial: string | undefined
): string | null {
	const value = stored.trim()
	if (!value) return null
	if (!isEnvelopeEncrypted(value)) return value
	try {
		return decryptEnvelopeString(value, keyMaterial)
	} catch (err) {
		log.warn(
			`Failed to decrypt Adobe Sign sub-org secret: ${err instanceof Error ? err.message : String(err)}`
		)
		return null
	}
}

/**
 * ENPs who belong to a Quanby firm with its own Adobe Acrobat Sign account use that
 * firm's stored OAuth credentials. Everyone else (and explicit parent admin calls) uses
 * the global ADOBE_SIGN_OAUTH_* env vars.
 */
export async function resolveAdobeSignCredentialsForEmail(
	email: string,
	options?: { forceParent?: boolean }
): Promise<AdobeSignApiCredentials | null> {
	const parent = parentAdobeSignApiCredentialsFromEnv()
	if (options?.forceParent) return parent

	const normalized = email.trim().toLowerCase()
	if (!normalized) return parent

	try {
		const { db } = await import("@/common/database/database.client")
		const [row] = await db
			.select({
				oauthClientId: adobeSignSubOrgCredentials.oauthClientId,
				oauthClientSecretEncrypted: adobeSignSubOrgCredentials.oauthClientSecretEncrypted,
				oauthRefreshTokenEncrypted: adobeSignSubOrgCredentials.oauthRefreshTokenEncrypted,
				apiBaseUrl: adobeSignSubOrgCredentials.apiBaseUrl,
				subOrgId: adobeSignSubOrgCredentials.subOrgId,
			})
			.from(users)
			.innerJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.innerJoin(adobeSignSubOrgCredentials, eq(adobeSignSubOrgCredentials.subOrgId, enpProfiles.subOrgId))
			.where(and(sql`lower(${users.email}) = ${normalized}`, isNull(users.deletedAt)))
			.limit(1)

		if (!row) return parent

		const oauthClientId = row.oauthClientId?.trim()
		const apiBaseUrl = row.apiBaseUrl?.trim()
		const oauthClientSecret = decryptStoredAdobeSignSecret(
			row.oauthClientSecretEncrypted,
			env.DATA_ENCRYPTION_KEY
		)
		if (!oauthClientId || !oauthClientSecret || !apiBaseUrl) return parent

		const oauthRefreshToken = row.oauthRefreshTokenEncrypted
			? decryptStoredAdobeSignSecret(row.oauthRefreshTokenEncrypted, env.DATA_ENCRYPTION_KEY)
			: null

		return {
			source: "sub-org",
			oauthClientId,
			oauthClientSecret,
			oauthRefreshToken,
			apiBaseUrl,
			subOrgId: row.subOrgId,
		}
	} catch (err) {
		log.warn(
			`Adobe Sign sub-org credential lookup failed for ${normalized}: ${
				err instanceof Error ? err.message : String(err)
			}`
		)
	}

	return parent
}

export async function resolveAdobeSignCredentialsForSubOrg(
	subOrgId: string
): Promise<AdobeSignApiCredentials | null> {
	const id = subOrgId.trim()
	if (!id) return null

	try {
		const { db } = await import("@/common/database/database.client")
		const [row] = await db
			.select({
				oauthClientId: adobeSignSubOrgCredentials.oauthClientId,
				oauthClientSecretEncrypted: adobeSignSubOrgCredentials.oauthClientSecretEncrypted,
				oauthRefreshTokenEncrypted: adobeSignSubOrgCredentials.oauthRefreshTokenEncrypted,
				apiBaseUrl: adobeSignSubOrgCredentials.apiBaseUrl,
				subOrgId: adobeSignSubOrgCredentials.subOrgId,
			})
			.from(adobeSignSubOrgCredentials)
			.where(eq(adobeSignSubOrgCredentials.subOrgId, id))
			.limit(1)

		if (!row) return null

		const oauthClientId = row.oauthClientId?.trim()
		const apiBaseUrl = row.apiBaseUrl?.trim()
		const oauthClientSecret = decryptStoredAdobeSignSecret(
			row.oauthClientSecretEncrypted,
			env.DATA_ENCRYPTION_KEY
		)
		if (!oauthClientId || !oauthClientSecret || !apiBaseUrl) return null

		const oauthRefreshToken = row.oauthRefreshTokenEncrypted
			? decryptStoredAdobeSignSecret(row.oauthRefreshTokenEncrypted, env.DATA_ENCRYPTION_KEY)
			: null

		return {
			source: "sub-org",
			oauthClientId,
			oauthClientSecret,
			oauthRefreshToken,
			apiBaseUrl,
			subOrgId: row.subOrgId,
		}
	} catch (err) {
		log.warn(
			`Adobe Sign sub-org credential lookup failed for ${id}: ${
				err instanceof Error ? err.message : String(err)
			}`
		)
		return null
	}
}

export async function persistAdobeSignSubOrgRefreshToken(
	subOrgId: string,
	refreshToken: string,
	options?: { actorUserId?: string | null }
): Promise<void> {
	const { db } = await import("@/common/database/database.client")
	const encrypted = encryptEnvelopeString(refreshToken, env.DATA_ENCRYPTION_KEY)
	const updated = await db
		.update(adobeSignSubOrgCredentials)
		.set({ oauthRefreshTokenEncrypted: encrypted, updatedAt: new Date() })
		.where(eq(adobeSignSubOrgCredentials.subOrgId, subOrgId))
		.returning({ subOrgId: adobeSignSubOrgCredentials.subOrgId })

	if (updated.length === 0) {
		throw new Error(
			`Adobe Sign credential row for sub-org ${subOrgId} no longer exists — refresh token not stored.`
		)
	}

	// Audit here rather than via AdminService.insertAudit: AdobeSignModule cannot import
	// AdminModule (circular — see AdobeSignSubOrgOAuthController's header comment), so this
	// writes the same auditEvents row shape AdminService.insertAudit uses.
	try {
		await db.insert(auditEvents).values({
			actorUserId: options?.actorUserId ?? null,
			subOrgId,
			eventType: "admin_adobe_sign_sub_org_refresh_token_stored",
			targetTable: "adobe_sign_sub_org_credentials",
			targetId: subOrgId,
			payload: { subOrgId },
		})
	} catch (err) {
		// The token itself is already stored; never fail the OAuth callback on an audit write.
		log.warn(
			`Failed to audit Adobe Sign refresh-token store for ${subOrgId}: ${
				err instanceof Error ? err.message : String(err)
			}`
		)
	}
}
