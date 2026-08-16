import { createHash, randomBytes, timingSafeEqual } from "node:crypto"

export const DOCONCHAIN_INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000

export function sha256Hex(value: string): string {
	return createHash("sha256").update(value).digest("hex")
}

export function mintDoconchainInvite(now = new Date()): {
	token: string
	tokenHash: string
	expiresAt: Date
} {
	const token = randomBytes(24).toString("base64url")
	return {
		token,
		tokenHash: sha256Hex(token),
		expiresAt: new Date(now.getTime() + DOCONCHAIN_INVITE_TTL_MS),
	}
}

/** Compare fixed-length SHA-256 values without an early-exit byte comparison. */
export function inviteTokenMatchesHash(token: string, storedHash: string): boolean {
	const candidate = Buffer.from(sha256Hex(token), "hex")
	const stored = Buffer.from(storedHash, "hex")
	return candidate.length === stored.length && timingSafeEqual(candidate, stored)
}
