import { UnauthorizedException } from "@nestjs/common"
import { createHmac, timingSafeEqual } from "node:crypto"
import stringify from "fast-json-stable-stringify"

export const HV_OFFICIAL_SIGNATURE_HEADER = "x-hv-signature"
export const HV_LEGACY_SIGNATURE_HEADER_DEFAULT = "x-hyperverge-signature"

function readHeader(headers: Record<string, unknown>, name: string): string | undefined {
	const lower = name.toLowerCase()
	for (const [k, v] of Object.entries(headers)) {
		if (k.toLowerCase() === lower) {
			if (Array.isArray(v)) return typeof v[0] === "string" ? v[0] : undefined
			return typeof v === "string" ? v : undefined
		}
	}
	return undefined
}

function normalizeSignatureHex(provided: string): string {
	return provided
		.replace(/^sha256=/i, "")
		.trim()
		.toLowerCase()
}

function timingSafeHexEqual(expectedHex: string, provided: string): boolean {
	const received = Buffer.from(normalizeSignatureHex(provided), "hex")
	const computed = Buffer.from(expectedHex.toLowerCase(), "hex")
	if (received.length === 0 || received.length !== computed.length) return false
	return timingSafeEqual(received, computed)
}

/** HyperVerge Results webhook: HMAC-SHA256(secret, transactionId + "_" + canonicalJson). */
export function verifyOfficialHvSignature(input: {
	secret: string
	transactionId: string
	payload: unknown
	signature: string
}): boolean {
	const { secret, transactionId, payload, signature } = input
	if (!secret || !transactionId || payload === null || payload === undefined || !signature)
		return false
	const signedPayload = `${transactionId}_${stringify(payload)}`
	const expected = createHmac("sha256", secret).update(signedPayload, "utf8").digest("hex")
	return timingSafeHexEqual(expected, signature)
}

/** Legacy QLegal scheme: hex HMAC-SHA256 of the raw JSON body. */
export function verifyRawBodyHmacSignature(input: {
	secret: string
	rawBody: Buffer
	signature: string
}): boolean {
	const { secret, rawBody, signature } = input
	if (!secret || !rawBody?.length || !signature) return false
	const expected = createHmac("sha256", secret).update(rawBody).digest("hex")
	return timingSafeHexEqual(expected, signature)
}

function extractTransactionIdFromPayload(payload: unknown): string {
	if (!payload || typeof payload !== "object") return ""
	const o = payload as Record<string, unknown>
	const id = o.transactionId ?? o.transaction_id
	return typeof id === "string" ? id : ""
}

/**
 * Accept either HyperVerge's official `x-hv-signature` scheme or the legacy
 * raw-body HMAC on the configured header. Either match is enough.
 */
export function assertHypervergeWebhookSignature(input: {
	headers: Record<string, unknown>
	rawBody: Buffer
	payload: unknown
	secret: string
	legacyHeaderName?: string
}): void {
	const {
		headers,
		rawBody,
		payload,
		secret,
		legacyHeaderName = HV_LEGACY_SIGNATURE_HEADER_DEFAULT,
	} = input

	if (!secret.trim()) {
		throw new UnauthorizedException("Hyperverge webhook is not configured")
	}

	const officialSig = readHeader(headers, HV_OFFICIAL_SIGNATURE_HEADER)
	const legacySig = readHeader(headers, legacyHeaderName)

	if (!officialSig && !legacySig) {
		throw new UnauthorizedException("Missing webhook signature")
	}

	if (officialSig) {
		const transactionId = extractTransactionIdFromPayload(payload)
		if (
			verifyOfficialHvSignature({
				secret,
				transactionId,
				payload,
				signature: officialSig,
			})
		) {
			return
		}
	}

	if (legacySig && verifyRawBodyHmacSignature({ secret, rawBody, signature: legacySig })) {
		return
	}

	throw new UnauthorizedException("Invalid webhook signature")
}
