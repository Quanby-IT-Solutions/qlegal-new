import { randomBytes } from "node:crypto"

/**
 * Short, human-transcribable codes stamped into a signed PDF's footer.
 *
 * A code is an *identifier*, not a secret and not a proof. Holding one shows
 * that a document with that code was signed here; it says nothing about the
 * bytes of the copy in front of you, because whoever can edit a page can keep
 * the footer intact while changing the content above it. Integrity comes from
 * the content hash. The code exists so that somebody holding only a printout
 * has a way to find the record at all.
 */

/**
 * Crockford base32: the digits and uppercase letters with I, L, O and U
 * removed.
 *
 * Chosen because these codes get read off paper and typed back in by hand. The
 * excluded letters are the ones people confuse with digits (I/L with 1, O with
 * 0), and U is dropped so a random code cannot spell something unfortunate. 32
 * symbols also divides 256 exactly, which keeps generation unbiased — see
 * {@link generateVerificationCode}.
 */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"

/** Symbols in a code, excluding the prefix. 10 × 5 bits = 50 bits. */
const CODE_LENGTH = 10

/** Marks a string as one of our codes, for humans scanning a page. */
const PREFIX = "QS"

/**
 * Characters people type instead of the canonical symbol, mapped back.
 *
 * Applied before validation so a transcription slip is corrected rather than
 * rejected: none of these are valid symbols, so there is no ambiguity about
 * what was meant. U is deliberately absent — it is excluded from the alphabet
 * rather than substituted for, so a code containing one is simply invalid.
 */
const CONFUSIONS: Record<string, string> = { I: "1", L: "1", O: "0" }

/**
 * A fresh code, as 10 canonical symbols without the prefix.
 *
 * `byte & 31` is uniform over the alphabet because 256 is an exact multiple of
 * 32, so no rejection sampling or modulo correction is needed. 50 bits is far
 * more than collision-safety requires at any realistic document volume, and
 * the unique index on `documents.verification_code` is the backstop if one
 * ever does collide.
 *
 * `node:crypto` rather than the Web Crypto global the browser-importable
 * original used: this module is server-only here, and the contracts package is
 * where anything shared with the client lives.
 */
export function generateVerificationCode(): string {
	const bytes = randomBytes(CODE_LENGTH)

	let code = ""
	for (const byte of bytes) {
		code += ALPHABET[byte & 31]
	}

	return code
}

/**
 * The display form: `QS-7F3KM-9D2BX`.
 *
 * Grouped because a 10-character run is hard to read off a printed footer and
 * hard to keep your place in while typing.
 */
export function formatVerificationCode(code: string): string {
	const normalized = normalizeVerificationCode(code)
	if (!normalized) {
		return code
	}

	return `${PREFIX}-${normalized.slice(0, 5)}-${normalized.slice(5)}`
}

/**
 * Parses a code as a human might type it and returns the canonical 10 symbols,
 * or null when it is not a well-formed code.
 *
 * Accepts it with or without the prefix, with any separators, in any case, and
 * with the common character confusions corrected.
 */
export function normalizeVerificationCode(raw: string): string | null {
	let cleaned = raw
		.toUpperCase()
		.replace(/[^0-9A-Z]/g, "")
		.split("")
		.map(char => CONFUSIONS[char] ?? char)
		.join("")

	// Strip the prefix only at the length that proves it is a prefix. Q and S
	// are both valid symbols, so a bare code can legitimately start with "QS"
	// — stripping unconditionally would corrupt it.
	if (cleaned.length === PREFIX.length + CODE_LENGTH && cleaned.startsWith(PREFIX)) {
		cleaned = cleaned.slice(PREFIX.length)
	}

	if (cleaned.length !== CODE_LENGTH) {
		return null
	}
	if (![...cleaned].every(char => ALPHABET.includes(char))) {
		return null
	}

	return cleaned
}
