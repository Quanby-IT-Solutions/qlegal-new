import { tlpeRequest } from "./tlpe.client"

interface TlpeUndoApiResponse {
	data?: {
		status_code?: string
		status_description?: string
	}
}

const REFUND_SUCCESS = new Set(["OK.02.00", "OK.02.10", "OK.03.00", "OK.04.00", "OK.04.10", "OK.05.00"])
const REVERSAL_SUCCESS = new Set(["OK.06.00", "OK.06.10", "OK.07.00"])
const ALREADY_UNDONE = new Set(["ER.20.20", "ER.30.20"])

function isUndoSuccess(code: string | undefined): boolean {
	if (!code) return false
	return REFUND_SUCCESS.has(code) || REVERSAL_SUCCESS.has(code) || ALREADY_UNDONE.has(code)
}

async function postTlpeUndo(
	path: "/refund" | "/reversal",
	transactionId: string,
	reason: string
): Promise<{ ok: true; statusCode: string } | { ok: false; statusCode: string; message: string }> {
	const data = await tlpeRequest<TlpeUndoApiResponse>(path, {
		method: "POST",
		body: JSON.stringify({
			transaction_id: transactionId,
			notify_user: false,
			reason: reason.slice(0, 500),
		}),
	})
	const statusCode = data.data?.status_code ?? ""
	if (isUndoSuccess(statusCode)) {
		return { ok: true, statusCode }
	}
	const desc = data.data?.status_description ?? "TLPE undo failed"
	return { ok: false, statusCode, message: `${statusCode}: ${desc}` }
}

/** Full refund, falling back to reversal when refund is not allowed. */
export async function executeTlpeFullUndo(
	transactionId: string,
	reason: string
): Promise<{ ok: true } | { ok: false; message: string }> {
	const trimmed = transactionId.trim()
	if (!trimmed) return { ok: false, message: "Missing TLPE transaction id" }

	const refund = await postTlpeUndo("/refund", trimmed, reason)
	if (refund.ok) return { ok: true }

	const notRefundable =
		refund.statusCode === "ER.20.10" ||
		refund.message.toLowerCase().includes("not refundable")
	if (notRefundable) {
		const reversal = await postTlpeUndo("/reversal", trimmed, reason)
		if (reversal.ok) return { ok: true }
		return { ok: false, message: reversal.message }
	}

	return { ok: false, message: refund.message }
}
