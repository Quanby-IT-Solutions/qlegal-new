import { createHmac, timingSafeEqual } from "node:crypto"

/** Header billing.notario.ph sends on invoice webhooks. */
export const NOTARIO_BILLING_SIGNATURE_HEADER = "x-notario-billing-signature"

/**
 * Same shape as partner webhooks: `t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>`.
 * Rejects signatures older than `maxAgeSeconds` (default 5 minutes) to limit replay.
 */
export function verifyNotarioBillingSignature(
	secret: string,
	rawBody: Buffer,
	headerValue: string,
	nowSeconds = Math.floor(Date.now() / 1000),
	maxAgeSeconds = 5 * 60
): boolean {
	const match = /^t=(\d+),v1=([0-9a-f]+)$/i.exec(headerValue.trim())
	if (!match) return false
	const timestamp = Number(match[1])
	const provided = match[2]!
	if (!Number.isFinite(timestamp) || Math.abs(nowSeconds - timestamp) > maxAgeSeconds) {
		return false
	}
	const expected = createHmac("sha256", secret)
		.update(`${timestamp}.${rawBody.toString("utf8")}`)
		.digest("hex")
	const a = Buffer.from(expected, "utf8")
	const b = Buffer.from(provided, "utf8")
	if (a.length !== b.length) return false
	return timingSafeEqual(a, b)
}

export function signNotarioBillingPayload(
	secret: string,
	body: string,
	timestampSeconds: number
): string {
	const signature = createHmac("sha256", secret).update(`${timestampSeconds}.${body}`).digest("hex")
	return `t=${timestampSeconds},v1=${signature}`
}
