/**
 * KYC transactions decided by Quanby's in-house eKYC (qkyc) instead of HyperVerge. They live in
 * `hyperverge_transactions` so every identity reader keeps working, but their transaction id
 * (`qkyc-…`) is unknown to HyperVerge, so HyperVerge Logs/Results lookups, refresh and reconcile
 * must skip them. Marked by `raw_response_json.provider = "inhouse"`.
 */
export const INHOUSE_KYC_PROVIDER = "inhouse" as const
export const INHOUSE_KYC_TXN_PREFIX = "qkyc-"

export function isInhouseKycRaw(raw: unknown): boolean {
	return (
		!!raw &&
		typeof raw === "object" &&
		!Array.isArray(raw) &&
		(raw as Record<string, unknown>).provider === INHOUSE_KYC_PROVIDER
	)
}

export function isInhouseKycTransactionId(transactionId: string | null | undefined): boolean {
	return typeof transactionId === "string" && transactionId.startsWith(INHOUSE_KYC_TXN_PREFIX)
}
