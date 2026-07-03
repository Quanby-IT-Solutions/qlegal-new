import {
	isTlpeRefundPending,
	isTlpeRefundSucceeded,
	isTlpeReversalNotReversible,
	isTlpeUndoIdempotentlyComplete,
	parseTlpeRefundStatusCode,
} from "./tlpe-status"
import { tlpeRequest } from "./tlpe.client"

export interface TlpeUndoPaymentInput {
	transactionId: string
	reason: string
	amountPhp?: number
}

export interface TlpeUndoPaymentResult {
	transactionId: string
	statusCode: string
	statusDescription: string
	succeeded: boolean
	pending: boolean
	notReversible: boolean
	kind: "reversal" | "refund"
}

interface TlpeUndoApiResponse {
	data?: {
		transaction_id?: string
		status_code?: string
		status_description?: string
	}
}

function buildUndoBody(input: TlpeUndoPaymentInput): Record<string, unknown> {
	const body: Record<string, unknown> = {
		transaction_id: input.transactionId,
		notify_user: "false",
		reason: input.reason.slice(0, 500),
	}
	if (input.amountPhp !== undefined) {
		body.amount = Math.round(input.amountPhp * 100) / 100
	}
	return body
}

async function postTlpeUndo(
	path: "/reversal" | "/refund",
	kind: "reversal" | "refund",
	input: TlpeUndoPaymentInput
): Promise<TlpeUndoPaymentResult> {
	const data = await tlpeRequest<TlpeUndoApiResponse>(path, {
		method: "POST",
		body: JSON.stringify(buildUndoBody(input)),
	})

	const statusCode = parseTlpeRefundStatusCode(data)
	const statusDescription =
		typeof data.data?.status_description === "string" ? data.data.status_description : ""
	const transactionId =
		typeof data.data?.transaction_id === "string" ? data.data.transaction_id : input.transactionId

	return {
		transactionId,
		statusCode,
		statusDescription,
		succeeded:
			isTlpeRefundSucceeded(statusCode, kind) || isTlpeUndoIdempotentlyComplete(statusCode),
		pending: isTlpeRefundPending(statusCode),
		notReversible: kind === "reversal" && isTlpeReversalNotReversible(statusCode),
		kind,
	}
}

/** POST /reversal — cancel before settlement ([docs](https://developers.tlpe.io/post-reversal-payment/)). */
export async function reverseTlpePayment(
	input: TlpeUndoPaymentInput
): Promise<TlpeUndoPaymentResult> {
	return postTlpeUndo("/reversal", "reversal", input)
}

/** POST /refund — return funds after settlement ([docs](https://developers.tlpe.io/post-refund-payment/)). */
export async function refundTlpePayment(
	input: TlpeUndoPaymentInput
): Promise<TlpeUndoPaymentResult> {
	return postTlpeUndo("/refund", "refund", input)
}
