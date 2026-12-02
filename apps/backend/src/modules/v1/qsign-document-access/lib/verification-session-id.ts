import { randomBytes } from "node:crypto"

/** Crockford base32 (no I, L, O, U), the same alphabet as the QS verification codes. */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
const SUFFIX_LENGTH = 5

const PHT_DATE = new Intl.DateTimeFormat("en-CA", {
	timeZone: "Asia/Manila",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
})

/**
 * A verification session id, `V-YYYYMMDD-XXXXX`: the PHT calendar day plus 5 random
 * symbols. It labels one verifier's visit in the trail (scan, then any Tier 2 steps);
 * it is a reference people can read out, not a secret or an authorization.
 */
export function mintVerificationSessionId(now: Date = new Date()): string {
	const day = PHT_DATE.format(now).replace(/-/g, "")
	let suffix = ""
	for (const byte of randomBytes(SUFFIX_LENGTH)) suffix += ALPHABET[byte & 31]
	return `V-${day}-${suffix}`
}

const SESSION_ID = /^V-\d{8}-[0-9A-HJKMNP-TV-Z]{5}$/

export function isVerificationSessionId(value: string | null | undefined): value is string {
	return typeof value === "string" && SESSION_ID.test(value)
}
