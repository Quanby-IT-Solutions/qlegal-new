import { createHash, createHmac, hkdfSync, randomInt, timingSafeEqual } from "node:crypto"

import { env } from "@/config/env.config"

/** A Tier 2 email code stays valid this long (5 minutes) after it was (re)sent. */
export const VERIFIER_CODE_TTL_MS = 5 * 60 * 1000
/** Wrong guesses allowed against one code before a resend is needed. */
export const VERIFIER_CODE_MAX_ATTEMPTS = 5
/** Minimum gap between two sends for the same request (or the same email and document). */
export const VERIFIER_CODE_RESEND_COOLDOWN_MS = 60 * 1000

const CODE_PATTERN = /^\d{6}$/

let derivedKey: Buffer | null = null

/**
 * HMAC key derived from BETTER_AUTH_SECRET with its own HKDF label, so a leaked table of
 * code hashes cannot be brute-forced offline (a bare SHA-256 of 6 digits could) and the
 * key can never collide with the document access token or Better Auth.
 */
function codeKey(): Buffer {
	if (derivedKey) return derivedKey
	const secret = env.BETTER_AUTH_SECRET
	if (!secret?.trim()) throw new Error("BETTER_AUTH_SECRET is not configured")
	derivedKey = Buffer.from(hkdfSync("sha256", secret, "qlegal", "qsign-verifier-email-code/v1", 32))
	return derivedKey
}

/** A uniformly random 6-digit code, leading zeros kept. */
export function generateVerifierCode(): string {
	return randomInt(0, 1_000_000).toString().padStart(6, "0")
}

/** HMAC of the code bound to its request row, so a hash is useless for any other request. */
export function hashVerifierCode(requestId: string, code: string): string {
	return createHmac("sha256", codeKey()).update(`${requestId}:${code}`).digest("base64url")
}

export function isVerifierCodeShape(code: string): boolean {
	return CODE_PATTERN.test(code)
}

export function verifierCodeMatches(requestId: string, code: string, storedHash: string): boolean {
	if (!isVerifierCodeShape(code)) return false
	const expected = Buffer.from(storedHash)
	const given = Buffer.from(hashVerifierCode(requestId, code))
	return expected.length === given.length && timingSafeEqual(expected, given)
}

/** Lowercased, trimmed email as stored and compared. */
export function normalizeVerifierEmail(email: string): string {
	return email.trim().toLowerCase()
}

/** Rate-limit key part for an email, so raw addresses never sit in Redis keys. */
export function verifierEmailKey(email: string): string {
	return createHash("sha256").update(normalizeVerifierEmail(email)).digest("hex").slice(0, 32)
}

/** `j***@example.com`: enough for the verifier to recognise the address, not to read it. */
export function maskVerifierEmail(email: string): string {
	const [local = "", domain = ""] = normalizeVerifierEmail(email).split("@")
	const head = local.slice(0, 1) || "*"
	return `${head}${"*".repeat(Math.max(2, Math.min(local.length - 1, 6)))}@${domain}`
}
