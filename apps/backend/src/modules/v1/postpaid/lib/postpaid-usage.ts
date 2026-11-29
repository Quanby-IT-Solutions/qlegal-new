import { qreditChargeLabel } from "@/modules/v1/tokens/lib/qredit-charge-summary"
import { TOKEN_PHP_PER_TOKEN } from "@/modules/v1/tokens/lib/token-purchase"

export const postpaidChargeLabel = qreditChargeLabel

/** Ledger charge types that appear on the ENP Qredit usage page. */
export const POSTPAID_USAGE_CHARGE_TYPES = [
	"session_fee",
	"session_liveness",
	"session_documents",
	"session_livekit",
	"session_kyc",
	"session_time",
	"ren_reschedule",
	"enp_full_cancellation",
	"enp_reschedule",
	"notarial_request_processing",
	"storage_upgrade",
	"kyc",
] as const

/** Per-charge-type subtotals, largest first (by total consumed tokens). */
export function summarizePostpaidUsage(
	rows: {
		entryType: string
		count: number
		postpaidTokens: number
		coveredByBalanceTokens?: number
	}[]
): {
	entryType: string
	chargeLabel: string
	count: number
	postpaidTokens: number
	postpaidPhp: number
	coveredByBalanceTokens: number
}[] {
	return rows
		.filter(row => {
			const postpaid = Number(row.postpaidTokens) || 0
			const free = Number(row.coveredByBalanceTokens) || 0
			return postpaid > 0 || free > 0
		})
		.map(row => ({
			entryType: row.entryType,
			chargeLabel: postpaidChargeLabel(row.entryType),
			count: Number(row.count) || 0,
			postpaidTokens: Number(row.postpaidTokens) || 0,
			postpaidPhp: (Number(row.postpaidTokens) || 0) * TOKEN_PHP_PER_TOKEN,
			coveredByBalanceTokens: Number(row.coveredByBalanceTokens) || 0,
		}))
		.toSorted((a, b) => {
			const aTotal = a.postpaidTokens + a.coveredByBalanceTokens
			const bTotal = b.postpaidTokens + b.coveredByBalanceTokens
			return bTotal - aTotal
		})
}
