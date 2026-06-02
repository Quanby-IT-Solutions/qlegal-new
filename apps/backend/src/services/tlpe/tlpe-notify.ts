import { verifyTlpeJwt } from "./tlpe-jwt"
import { isTlpePaymentSucceeded } from "./tlpe-status"

export interface TlpeNotifyPayload extends Record<string, unknown> {
	transaction_id?: string
	status_code?: string
	status_message?: string
	amount?: string | number
	reference?: string
}

export interface ParsedTlpeNotify {
	transactionId: string
	referenceNumber: string | null
	statusCode: string
	paid: boolean
}

/**
 * Parse TLPE notify webhook body. AltPayNet sends a JWT string or JSON with `payload` JWT.
 * ([notify docs](https://developers.tlpe.io/post-notify-payment-result/))
 */
export function parseTlpeNotifyBody(rawBody: string, secret: string): ParsedTlpeNotify | null {
	const trimmed = rawBody.trim()
	if (!trimmed) return null

	const key = secret
	let jwtToken: string | null = null
	let outer: Record<string, unknown> | null = null

	if (trimmed.startsWith("{")) {
		try {
			outer = JSON.parse(trimmed) as Record<string, unknown>
		} catch {
			return null
		}
		if (typeof outer.payload === "string") {
			jwtToken = outer.payload
		} else if (typeof outer.key === "string") {
			jwtToken = outer.key
		}
	} else if (trimmed.includes(".")) {
		jwtToken = trimmed
	}

	if (!jwtToken) return null

	const decoded = verifyTlpeJwt<TlpeNotifyPayload>(jwtToken, key)
	if (!decoded) return null

	const transactionId =
		typeof decoded.transaction_id === "string" && decoded.transaction_id.trim().length > 0
			? decoded.transaction_id.trim()
			: null
	if (!transactionId) return null

	const statusCode = typeof decoded.status_code === "string" ? decoded.status_code.trim() : ""
	const referenceNumber =
		typeof decoded.reference === "string" && decoded.reference.trim().length > 0
			? decoded.reference.trim()
			: null

	return {
		transactionId,
		referenceNumber,
		statusCode,
		paid: isTlpePaymentSucceeded(statusCode),
	}
}
