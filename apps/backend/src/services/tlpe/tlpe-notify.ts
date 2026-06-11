import { verifyTlpeJwt } from "./tlpe-jwt"
import { isTlpePaymentSucceeded } from "./tlpe-status"

export interface TlpeNotifyPayload extends Record<string, unknown> {
	transaction_id?: string
	status_code?: string
	status_message?: string
	amount?: string | number
	reference?: string
	data?: {
		transaction_id?: string
		payment?: {
			merchant_reference_id?: string
		}
		result?: {
			statusCode?: string
			message?: string
		}
	}
}

export interface ParsedTlpeNotify {
	transactionId: string
	referenceNumber: string | null
	statusCode: string
	paid: boolean
}

function extractNotifyFields(decoded: TlpeNotifyPayload): {
	transactionId: string | null
	referenceNumber: string | null
	statusCode: string
} {
	const nested = decoded.data
	const transactionId =
		(typeof nested?.transaction_id === "string" && nested.transaction_id.trim().length > 0
			? nested.transaction_id.trim()
			: null) ??
		(typeof decoded.transaction_id === "string" && decoded.transaction_id.trim().length > 0
			? decoded.transaction_id.trim()
			: null)

	const referenceNumber =
		(typeof nested?.payment?.merchant_reference_id === "string" &&
		nested.payment.merchant_reference_id.trim().length > 0
			? nested.payment.merchant_reference_id.trim()
			: null) ??
		(typeof decoded.reference === "string" && decoded.reference.trim().length > 0
			? decoded.reference.trim()
			: null)

	const statusCode =
		(typeof nested?.result?.statusCode === "string" ? nested.result.statusCode.trim() : "") ||
		(typeof decoded.status_code === "string" ? decoded.status_code.trim() : "")

	return { transactionId, referenceNumber, statusCode }
}

/**
 * Parse TLPE notify webhook body. AltPayNet sends a JWT string or JSON with `payload` JWT.
 * ([notify docs](https://developers.tlpe.io/post-notify-payment-result/))
 */
export function parseTlpeNotifyBody(
	rawBody: string,
	secret: string,
	authorization?: string
): ParsedTlpeNotify | null {
	const trimmed = rawBody.trim()
	if (!trimmed) return null

	let jwtToken: string | null = null

	if (trimmed.startsWith("{")) {
		try {
			const outer = JSON.parse(trimmed) as Record<string, unknown>
			if (typeof outer.payload === "string") {
				jwtToken = outer.payload
			} else if (typeof outer.key === "string") {
				jwtToken = outer.key
			}
		} catch {
			return null
		}
	} else if (trimmed.includes(".")) {
		jwtToken = trimmed
	}

	if (!jwtToken) return null

	const decoded = verifyTlpeJwt<TlpeNotifyPayload>(jwtToken, secret, authorization)
	if (!decoded) return null

	const { transactionId, referenceNumber, statusCode } = extractNotifyFields(decoded)
	if (!transactionId && !referenceNumber) return null

	return {
		transactionId: transactionId ?? referenceNumber!,
		referenceNumber,
		statusCode,
		paid: isTlpePaymentSucceeded(statusCode),
	}
}
