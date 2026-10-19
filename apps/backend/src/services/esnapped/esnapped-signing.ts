import { createHmac } from "node:crypto"

/**
 * e-Snapped canonical JSON: object keys sorted lexicographically, no insignificant
 * whitespace, numbers normalized (JS number serialization already drops trailing zeros).
 * The server re-derives the same form before verifying the signature.
 */
export function canonicalizeJson(value: unknown): string {
	return JSON.stringify(sortKeysDeep(value))
}

function sortKeysDeep(value: unknown): unknown {
	if (Array.isArray(value)) return value.map(sortKeysDeep)
	if (value && typeof value === "object") {
		const out: Record<string, unknown> = {}
		for (const key of Object.keys(value as Record<string, unknown>).sort()) {
			const v = (value as Record<string, unknown>)[key]
			if (v === undefined) continue
			out[key] = sortKeysDeep(v)
		}
		return out
	}
	return value
}

/** ISO-8601 UTC with milliseconds, e.g. 2026-09-04T03:46:44.814Z. */
export function esnappedTimestamp(now: Date = new Date()): string {
	return now.toISOString()
}

/**
 * X-Signature = Base64(HMAC-SHA256(`METHOD\nPATH\nBODY\nTIMESTAMP`, secret)).
 * PATH excludes the query string; BODY is "" for requests without a body.
 */
export function signEsnappedRequest(input: {
	method: string
	path: string
	body: string
	timestamp: string
	secret: string
}): string {
	const path = input.path.split("?")[0] ?? input.path
	const canonical = `${input.method.toUpperCase()}\n${path}\n${input.body}\n${input.timestamp}`
	return createHmac("sha256", input.secret).update(canonical, "utf8").digest("base64")
}
