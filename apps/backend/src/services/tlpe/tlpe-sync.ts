import { isTlpePaymentSucceeded } from "./tlpe-status"
import { tlpeRequest } from "./tlpe.client"

export interface TlpeSyncResult {
	transactionId: string
	statusCode: string
	statusMessage: string
	paid: boolean
}

type JsonRecord = Record<string, unknown>

function asRecord(value: unknown): JsonRecord | null {
	return value && typeof value === "object" && !Array.isArray(value)
		? (value as JsonRecord)
		: null
}

function readString(record: JsonRecord | null, ...keys: string[]): string {
	if (!record) return ""
	for (const key of keys) {
		const value = record[key]
		if (typeof value === "string" && value.trim()) return value.trim()
	}
	return ""
}

/**
 * TLPE /sync payloads vary by environment: snake_case `status_code`, camelCase
 * `statusCode`, nested `result`, or a stringified `data` blob.
 */
export function parseTlpeSyncResponse(
	raw: unknown,
	fallbackTransactionId: string
): TlpeSyncResult {
	const root = asRecord(raw) ?? {}
	let data = asRecord(root.data)
	if (!data && typeof root.data === "string" && root.data.trim()) {
		try {
			data = asRecord(JSON.parse(root.data))
		} catch {
			data = null
		}
	}
	const result = asRecord(data?.result) ?? asRecord(root.result)

	const dataStatus =
		readString(data, "status_code", "statusCode") ||
		readString(root, "status_code", "statusCode")
	const resultStatus = readString(result, "status_code", "statusCode")
	/**
	 * Prefer nested `result` when it is the paid code — some payloads keep a
	 * checkout-level `OK.01.00` on `data` after the card charge succeeds.
	 */
	const statusCode =
		(isTlpePaymentSucceeded(resultStatus) ? resultStatus : "") ||
		dataStatus ||
		resultStatus

	const statusMessage =
		readString(data, "status_description", "status_message", "statusMessage", "message") ||
		readString(result, "status_description", "status_message", "statusMessage", "message") ||
		readString(root, "status_description", "status_message", "statusMessage", "message")

	const transactionId =
		readString(data, "transaction_id", "transactionId") ||
		readString(root, "transaction_id", "transactionId") ||
		fallbackTransactionId

	return {
		transactionId,
		statusCode,
		statusMessage,
		paid: isTlpePaymentSucceeded(statusCode),
	}
}

export { TLPE_STATUS_SUCCEEDED, isTlpePaymentSucceeded } from "./tlpe-status"

export async function syncTlpePayment(
	transactionId: string,
	opts?: { useReportFallback?: boolean }
): Promise<TlpeSyncResult> {
	const data = await tlpeRequest<unknown>("/sync", {
		method: "POST",
		body: JSON.stringify({ transaction_id: transactionId, notify_user: "false" }),
	})

	const parsed = parseTlpeSyncResponse(data, transactionId)
	/** Always consult /report when unpaid — /sync can lag behind a completed card charge. */
	const shouldUseReport = opts?.useReportFallback !== false
	if (parsed.paid || !shouldUseReport) return parsed

	/** Report nests `result.status_code` and helps when /sync payloads differ by environment. */
	try {
		const report = await tlpeRequest<unknown>(`/report/${encodeURIComponent(transactionId)}`, {
			method: "GET",
		})
		const fromReport = parseTlpeSyncResponse(report, transactionId)
		if (fromReport.paid || fromReport.statusCode) return fromReport
	} catch {
		/** Report is optional — keep the /sync result. */
	}

	return parsed
}
