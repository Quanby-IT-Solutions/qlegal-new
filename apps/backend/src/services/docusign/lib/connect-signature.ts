import { createHmac, timingSafeEqual } from "node:crypto"

/**
 * Verify a DocuSign Connect delivery (DS-HOOK-1).
 *
 * Two things differ from the payment webhook this is modelled on, and both matter:
 *
 * DocuSign supports several active secrets at once and sends one header per
 * secret — `X-DocuSign-Signature-1`, `-2`, and so on. Checking only the first
 * would silently drop every delivery during a secret rotation, which is exactly
 * when dropping them is least acceptable.
 *
 * The digest is base64, not hex.
 *
 * Comparison is constant-time, and length is checked first because
 * `timingSafeEqual` throws on a length mismatch rather than returning false.
 */

const HEADER_PREFIX = "x-docusign-signature-"

/** Every signature DocuSign attached, in header order. */
export function collectDocusignSignatures(headers: Record<string, unknown>): string[] {
	const found: Array<{ index: number; value: string }> = []
	for (const [rawKey, rawValue] of Object.entries(headers)) {
		const key = rawKey.toLowerCase()
		if (!key.startsWith(HEADER_PREFIX)) continue
		const index = Number.parseInt(key.slice(HEADER_PREFIX.length), 10)
		if (!Number.isFinite(index)) continue
		const value = Array.isArray(rawValue) ? rawValue[0] : rawValue
		if (typeof value === "string" && value.trim()) {
			found.push({ index, value: value.trim() })
		}
	}
	return found.sort((a, b) => a.index - b.index).map(f => f.value)
}

function matches(expected: string, provided: string): boolean {
	const a = Buffer.from(expected, "utf8")
	const b = Buffer.from(provided, "utf8")
	// timingSafeEqual throws when lengths differ, so guard before comparing.
	if (a.length !== b.length) return false
	return timingSafeEqual(a, b)
}

/**
 * True when any provided signature matches an HMAC-SHA256 of the raw body.
 *
 * The body must be the bytes exactly as received: re-parsing or re-serialising
 * JSON changes whitespace and key order, and the signature will never match again.
 */
export function isValidDocusignConnectSignature(args: {
	secret: string
	rawBody: Buffer
	headers: Record<string, unknown>
}): boolean {
	const secret = args.secret?.trim()
	if (!secret || !args.rawBody?.length) return false

	const provided = collectDocusignSignatures(args.headers)
	if (!provided.length) return false

	const expected = createHmac("sha256", secret).update(args.rawBody).digest("base64")
	return provided.some(candidate => matches(expected, candidate))
}
