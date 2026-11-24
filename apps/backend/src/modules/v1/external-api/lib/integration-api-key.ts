import { createHash, randomBytes, timingSafeEqual } from "node:crypto"

export const INTEGRATION_API_KEY_PREFIX = "qleg_live_"
export const INTEGRATION_ENPS_READ_SCOPE = "enps:read" as const
export const INTEGRATION_NOTARIZATION_SCOPE = "notarization" as const
/** Read ENP Qredit usage for external billing/accounting systems. */
export const INTEGRATION_BILLING_READ_SCOPE = "billing:read" as const

export type IntegrationApiKeyScope =
	| typeof INTEGRATION_ENPS_READ_SCOPE
	| typeof INTEGRATION_NOTARIZATION_SCOPE
	| typeof INTEGRATION_BILLING_READ_SCOPE

export const PARTNER_USER_TOKEN_PREFIX = "qlu_"
export const PARTNER_AUTH_CODE_PREFIX = "qlc_"
export const PARTNER_WEBHOOK_SECRET_PREFIX = "whsec_"

export function generatePartnerUserToken(): string {
	return `${PARTNER_USER_TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`
}

export function generatePartnerAuthCode(): string {
	return `${PARTNER_AUTH_CODE_PREFIX}${randomBytes(32).toString("base64url")}`
}

export function generatePartnerWebhookSecret(): string {
	return `${PARTNER_WEBHOOK_SECRET_PREFIX}${randomBytes(32).toString("base64url")}`
}

/** SHA-256 hex; used for API keys, partner user tokens, and authorization codes. */
export function hashPartnerSecret(plaintext: string): string {
	return createHash("sha256").update(plaintext, "utf8").digest("hex")
}

/** Generate a plaintext integration API key (`qleg_live_<base64url>`). */
export function generateIntegrationApiKeyPlaintext(): string {
	return `${INTEGRATION_API_KEY_PREFIX}${randomBytes(32).toString("base64url")}`
}

/** Public hint stored alongside the hash (first ~16 chars of the key). */
export function integrationApiKeyPrefix(plaintext: string): string {
	return plaintext.slice(0, Math.min(16, plaintext.length))
}

export function hashIntegrationApiKey(plaintext: string): string {
	return createHash("sha256").update(plaintext, "utf8").digest("hex")
}

export function integrationApiKeysEqual(a: string, b: string): boolean {
	const aBuf = Buffer.from(a, "utf8")
	const bBuf = Buffer.from(b, "utf8")
	if (aBuf.length !== bBuf.length) return false
	return timingSafeEqual(aBuf, bBuf)
}

/** Extract Bearer or X-Api-Key credential from request headers. */
export function readIntegrationApiKeyFromHeaders(headers: {
	"authorization"?: string | string[] | undefined
	"x-api-key"?: string | string[] | undefined
}): string | null {
	const rawKey = headers["x-api-key"]
	const xApiKey = Array.isArray(rawKey) ? rawKey[0] : rawKey
	if (typeof xApiKey === "string" && xApiKey.trim()) {
		return xApiKey.trim()
	}

	const rawAuth = headers.authorization
	const authorization = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth
	if (typeof authorization !== "string") return null
	const match = /^Bearer\s+(.+)$/i.exec(authorization.trim())
	const token = match?.[1]?.trim()
	return token || null
}
