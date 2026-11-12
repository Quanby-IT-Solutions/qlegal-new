import { createHmac, randomInt, timingSafeEqual } from "node:crypto"

import { decodeEnvelopeEncryptionKey } from "@/common/security/envelope-encryption"

export const LINK_REQUEST_TTL_MS = 24 * 60 * 60 * 1000
export const LINK_CODE_TTL_MS = 10 * 60 * 1000
export const LINK_RECOVERY_TTL_MS = 10 * 60 * 1000
export const LINK_MAX_ATTEMPTS = 5
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"

export function generateLinkCode(): string {
	return Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")
}

export function linkDigest(secret: string, purpose: string, value: string): string {
	return createHmac("sha256", decodeEnvelopeEncryptionKey(secret))
		.update(JSON.stringify(["partner-link-v1", purpose, value]))
		.digest("hex")
}

export function matchesLinkDigest(expected: string | null, actual: string): boolean {
	if (!expected || !/^[a-f0-9]{64}$/.test(expected) || !/^[a-f0-9]{64}$/.test(actual)) return false
	return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(actual, "hex"))
}
