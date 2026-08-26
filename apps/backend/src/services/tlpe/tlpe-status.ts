/** TLPE success status for completed payment ([sync docs](https://developers.tlpe.io/post-sync-payment-status/)). */
export const TLPE_STATUS_SUCCEEDED = "OK.00.00"

export const TLPE_STATUS_FULL_REFUND_SUCCEEDED = "OK.02.00"
export const TLPE_STATUS_PARTIAL_REFUND_SUCCEEDED = "OK.04.00"
export const TLPE_STATUS_REVERSAL_SUCCEEDED = "OK.06.00"

export const TLPE_STATUS_REVERSAL_NOT_REVERSABLE = "ER.30.10"
export const TLPE_STATUS_REVERSAL_ALREADY_REVERSED = "ER.30.20"
export const TLPE_STATUS_REFUND_ALREADY_REFUNDED = "ER.20.20"

const TLPE_REFUND_SUCCEEDED = new Set([
	TLPE_STATUS_FULL_REFUND_SUCCEEDED,
	TLPE_STATUS_PARTIAL_REFUND_SUCCEEDED,
])

const TLPE_REVERSAL_SUCCEEDED = new Set([
	TLPE_STATUS_REVERSAL_SUCCEEDED,
	TLPE_STATUS_FULL_REFUND_SUCCEEDED,
	TLPE_STATUS_PARTIAL_REFUND_SUCCEEDED,
])

const TLPE_REFUND_PENDING = new Set([
	"OK.02.10",
	"OK.03.00",
	"OK.04.10",
	"OK.05.00",
	"OK.06.10",
	"OK.07.00",
])

export function isTlpePaymentSucceeded(statusCode: string | undefined | null): boolean {
	if (!statusCode) return false
	return statusCode.trim() === TLPE_STATUS_SUCCEEDED
}

/** Card registration pending/success notify ([docs](https://developers.tlpe.io/post-card-registration/)). */
export function isTlpeCardRegistrationNotify(statusCode: string | undefined | null): boolean {
	if (!statusCode) return false
	return statusCode.trim().startsWith("OK.11.")
}

/** Successful card registration (tokenized). OK.11.10 = pending/registered; OK.11.20 = deleted. */
export function isTlpeCardRegistrationSucceeded(statusCode: string | undefined | null): boolean {
	if (!statusCode) return false
	const code = statusCode.trim()
	return code === "OK.11.10" || code === "OK.11.00"
}

/** Still at checkout / awaiting customer action — keep polling. */
export function isTlpePaymentWaiting(statusCode: string | undefined | null): boolean {
	if (!statusCode) return false
	const code = statusCode.trim()
	return code === "OK.01.00" || code === "OK.00.10"
}

/**
 * Provider reported a terminal unpaid outcome (abandon / reject / hard error).
 * Stop forcing remote sync for this intent.
 */
export function isTlpePaymentTerminalFailure(
	statusCode: string | undefined | null,
	statusMessage?: string | null
): boolean {
	const code = typeof statusCode === "string" ? statusCode.trim() : ""
	const message = typeof statusMessage === "string" ? statusMessage.trim().toUpperCase() : ""
	if (!code && !message) return false
	if (message.includes("REJECTED DUE TO TIMEOUT")) return true
	if (code.startsWith("ER.")) return true
	return false
}

export function parseTlpeRefundStatusCode(response: { data?: { status_code?: string } }): string {
	return typeof response.data?.status_code === "string" ? response.data.status_code.trim() : ""
}

export function isTlpeRefundSucceeded(
	statusCode: string | undefined | null,
	kind: "reversal" | "refund"
): boolean {
	if (!statusCode) return false
	const code = statusCode.trim()
	if (kind === "reversal") return TLPE_REVERSAL_SUCCEEDED.has(code)
	return TLPE_REFUND_SUCCEEDED.has(code) || code === TLPE_STATUS_REVERSAL_SUCCEEDED
}

export function isTlpeRefundPending(statusCode: string | undefined | null): boolean {
	if (!statusCode) return false
	return TLPE_REFUND_PENDING.has(statusCode.trim())
}

export function isTlpeReversalNotReversible(statusCode: string | undefined | null): boolean {
	if (!statusCode) return false
	const code = statusCode.trim()
	return (
		code === TLPE_STATUS_REVERSAL_NOT_REVERSABLE || code === TLPE_STATUS_REVERSAL_ALREADY_REVERSED
	)
}

export function isTlpeRefundOrReversalSucceeded(statusCode: string | undefined | null): boolean {
	if (!statusCode) return false
	const code = statusCode.trim()
	return (
		TLPE_REFUND_SUCCEEDED.has(code) ||
		TLPE_REVERSAL_SUCCEEDED.has(code) ||
		code === TLPE_STATUS_REVERSAL_SUCCEEDED
	)
}

/** TLPE reports undo already completed (e.g. refund done in Postman or provider portal). */
export function isTlpeUndoIdempotentlyComplete(statusCode: string | undefined | null): boolean {
	if (!statusCode) return false
	const code = statusCode.trim()
	return (
		code === TLPE_STATUS_REVERSAL_ALREADY_REVERSED || code === TLPE_STATUS_REFUND_ALREADY_REFUNDED
	)
}
