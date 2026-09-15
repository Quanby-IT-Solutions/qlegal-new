import { createHmac, timingSafeEqual } from "node:crypto"

export type DoconchainWebhookSigningMode = "body" | "timestamp_dot_body" | "auto"

export function readHeader(headers: Record<string, unknown>, name: string): string | undefined {
	const lower = name.toLowerCase()
	for (const [k, v] of Object.entries(headers)) {
		if (k.toLowerCase() === lower) {
			if (Array.isArray(v)) return typeof v[0] === "string" ? v[0] : undefined
			return typeof v === "string" ? v : undefined
		}
	}
	return undefined
}

function normalizeProvidedSignature(provided: string): string {
	return provided.replace(/^sha256=/i, "").trim()
}

function hmacHex(secret: string, message: string | Buffer): string {
	return createHmac("sha256", secret).update(message).digest("hex")
}

function timingSafeHexEqual(expectedHex: string, provided: string): boolean {
	const normalized = normalizeProvidedSignature(provided)
	const a = Buffer.from(expectedHex, "utf8")
	const b = Buffer.from(normalized, "utf8")
	if (a.length !== b.length) return false
	return timingSafeEqual(a, b)
}

/**
 * Verify DocOnChain `X-Doconchain-Signature` (HMAC-SHA256 hex).
 *
 * - `body`: HMAC(secret, rawBody)
 * - `timestamp_dot_body`: HMAC(secret, `${timestamp}.${rawBody}`) — Stripe-style
 * - `auto`: accept either (until DocOnChain documents the exact algorithm)
 */
export function verifyDoconchainWebhookSignature(args: {
	rawBody: Buffer
	providedSignature: string
	secret: string
	mode?: DoconchainWebhookSigningMode | null
	timestamp?: string | null
}): boolean {
	const mode = args.mode?.trim() || "auto"
	const secret = args.secret
	const sig = args.providedSignature
	if (!secret || !sig) return false

	const bodyOk = timingSafeHexEqual(hmacHex(secret, args.rawBody), sig)

	if (mode === "body") return bodyOk

	const ts = args.timestamp?.trim()
	const timestampOk =
		Boolean(ts) &&
		timingSafeHexEqual(hmacHex(secret, `${ts}.${args.rawBody.toString("utf8")}`), sig)

	if (mode === "timestamp_dot_body") return timestampOk

	return bodyOk || timestampOk
}
