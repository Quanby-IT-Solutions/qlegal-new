import { qreditChargeLabel } from "@/modules/v1/tokens/lib/qredit-charge-summary"
import { TOKEN_PHP_PER_TOKEN } from "@/modules/v1/tokens/lib/token-purchase"

export const postpaidChargeLabel = qreditChargeLabel

/** Per-charge-type subtotals, largest first. */
export function summarizePostpaidUsage(
	rows: { entryType: string; count: number; postpaidTokens: number }[]
): {
	entryType: string
	chargeLabel: string
	count: number
	postpaidTokens: number
	postpaidPhp: number
}[] {
	return rows
		.filter(row => row.postpaidTokens > 0)
		.map(row => ({
			entryType: row.entryType,
			chargeLabel: postpaidChargeLabel(row.entryType),
			count: Number(row.count) || 0,
			postpaidTokens: Number(row.postpaidTokens) || 0,
			postpaidPhp: (Number(row.postpaidTokens) || 0) * TOKEN_PHP_PER_TOKEN,
		}))
		.toSorted((a, b) => b.postpaidTokens - a.postpaidTokens)
}
