import { timingSafeEqual } from "node:crypto"

import { isTlpeJwtNotExpired, verifyTlpeJwt } from "./tlpe-jwt"
import {
	isTlpeCardRegistrationNotify,
	isTlpeCardRegistrationSucceeded,
	isTlpePaymentSucceeded,
} from "./tlpe-status"

export function readTlpeNotifyHeader(
	headers: Record<string, unknown>,
	name: string
): string | undefined {
	const lower = name.toLowerCase()
	for (const [k, v] of Object.entries(headers)) {
		if (k.toLowerCase() !== lower) continue
		if (Array.isArray(v)) return typeof v[0] === "string" ? v[0] : undefined
		return typeof v === "string" ? v : undefined
	}
	return undefined
}

/** Require integrator Authorization header per TLPE notify webhook spec. */
export function validateTlpeNotifyAuthorization(
	headers: Record<string, unknown>,
	expectedAuthorization: string
): boolean {
	const provided = readTlpeNotifyHeader(headers, "authorization")?.trim()
	const expected = expectedAuthorization.trim()
	if (!provided || !expected) return false
	const a = Buffer.from(provided, "utf8")
	const b = Buffer.from(expected, "utf8")
	return a.length === b.length && timingSafeEqual(a, b)
}

export interface TlpeNotifyPayload extends Record<string, unknown> {
	transaction_id?: string
	status_code?: string
	status_message?: string
	amount?: string | number
	reference?: string
	masked_pan?: string
	data?: {
		transaction_id?: string
		reference?: string
		masked_pan?: string
		custom_parameters?: Record<string, unknown>
		payment?: {
			merchant_reference_id?: string
			amount?: string | number
		}
		result?: {
			statusCode?: string
			message?: string
		}
		credit_card?: {
			reference?: string
			masked_pan?: string
		}
	}
	custom_parameters?: Record<string, unknown>
}

export interface ParsedTlpeNotify {
	kind: "payment" | "card_registration"
	transactionId: string
	referenceNumber: string | null
	statusCode: string
	paid: boolean
	/** Remote amount in whole PHP when present on the notify payload. */
	amountPhp: number | null
	/** Card registration fields (kind === card_registration). */
	cardRegistration: {
		pendingCardId: string | null
		tlpeReference: string | null
		maskedPan: string | null
		success: boolean
	} | null
}

function readCustomParam(
	decoded: TlpeNotifyPayload,
	key: string
): string | null {
	const nested = decoded.data?.custom_parameters
	const top = decoded.custom_parameters
	for (const bag of [nested, top]) {
		if (!bag || typeof bag !== "object") continue
		const v = (bag as Record<string, unknown>)[key]
		if (typeof v === "string" && v.trim()) return v.trim()
	}
	return null
}

function extractNotifyFields(decoded: TlpeNotifyPayload): {
	transactionId: string | null
	referenceNumber: string | null
	statusCode: string
	amountPhp: number | null
	maskedPan: string | null
	cardReference: string | null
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
		(typeof nested?.reference === "string" && nested.reference.trim().length > 0
			? nested.reference.trim()
			: null) ??
		(typeof decoded.reference === "string" && decoded.reference.trim().length > 0
			? decoded.reference.trim()
			: null)

	const statusCode =
		(typeof nested?.result?.statusCode === "string" ? nested.result.statusCode.trim() : "") ||
		(typeof decoded.status_code === "string" ? decoded.status_code.trim() : "")

	const rawAmount = nested?.payment?.amount ?? decoded.amount
	let amountPhp: number | null = null
	if (typeof rawAmount === "number" && Number.isFinite(rawAmount)) {
		amountPhp = Math.floor(rawAmount)
	} else if (typeof rawAmount === "string" && rawAmount.trim()) {
		const n = Number(rawAmount.trim())
		if (Number.isFinite(n)) amountPhp = Math.floor(n)
	}

	const maskedPan =
		(typeof nested?.masked_pan === "string" && nested.masked_pan.trim()
			? nested.masked_pan.trim()
			: null) ??
		(typeof nested?.credit_card?.masked_pan === "string" && nested.credit_card.masked_pan.trim()
			? nested.credit_card.masked_pan.trim()
			: null) ??
		(typeof decoded.masked_pan === "string" && decoded.masked_pan.trim()
			? decoded.masked_pan.trim()
			: null)

	const cardReference =
		(typeof nested?.credit_card?.reference === "string" && nested.credit_card.reference.trim()
			? nested.credit_card.reference.trim()
			: null) ??
		(typeof nested?.reference === "string" && nested.reference.trim()
			? nested.reference.trim()
			: null) ??
		(typeof decoded.reference === "string" && decoded.reference.trim()
			? decoded.reference.trim()
			: null)

	return { transactionId, referenceNumber, statusCode, amountPhp, maskedPan, cardReference }
}

/**
 * Parse TLPE notify webhook body (`application/json` with `payload` JWT, HS256 + secret).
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
			if (typeof outer.payload === "string" && outer.payload.includes(".")) {
				jwtToken = outer.payload
			}
		} catch {
			return null
		}
	} else if (trimmed.includes(".")) {
		// Some sandboxes POST the JWT directly; production uses `{ "payload": "<jwt>" }`.
		jwtToken = trimmed
	}

	if (!jwtToken) return null

	const decoded = verifyTlpeJwt<TlpeNotifyPayload>(jwtToken, secret, authorization)
	if (!decoded || !isTlpeJwtNotExpired(decoded)) return null

	const { transactionId, referenceNumber, statusCode, amountPhp, maskedPan, cardReference } =
		extractNotifyFields(decoded)

	if (isTlpeCardRegistrationNotify(statusCode)) {
		const pendingCardId = readCustomParam(decoded, "qlegal_saved_card_id")
		const tlpeReference = cardReference ?? referenceNumber
		if (!pendingCardId && !tlpeReference) return null
		return {
			kind: "card_registration",
			transactionId: tlpeReference ?? pendingCardId!,
			referenceNumber: tlpeReference,
			statusCode,
			paid: false,
			amountPhp: null,
			cardRegistration: {
				pendingCardId,
				tlpeReference,
				maskedPan,
				success: isTlpeCardRegistrationSucceeded(statusCode),
			},
		}
	}

	if (!transactionId && !referenceNumber) return null

	return {
		kind: "payment",
		transactionId: transactionId ?? referenceNumber!,
		referenceNumber,
		statusCode,
		paid: isTlpePaymentSucceeded(statusCode),
		amountPhp,
		cardRegistration: null,
	}
}
