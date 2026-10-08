import { TOKEN_PHP_PER_TOKEN } from "@/modules/v1/tokens/lib/token-purchase"

const CHARGE_LABELS: Record<string, string> = {
	session_fee: "Session fee",
	session_liveness: "Liveness check",
	session_documents: "Session documents",
	session_livekit: "Video session",
	session_kyc: "Session KYC",
	session_time: "Session time",
	kyc: "KYC",
	ren_reschedule: "REN reschedule",
	storage_upgrade: "Storage upgrade",
	quote_apply: "Quote",
	hearing_apply: "Commission hearing",
}

export function postpaidChargeLabel(entryType: string): string {
	return (
		CHARGE_LABELS[entryType] ??
		entryType.replaceAll("_", " ").replace(/^\w/, c => c.toUpperCase())
	)
}

/** Per-charge-type subtotals, largest first. */
export function summarizePostpaidUsage(
	rows: { entryType: string; count: number; postpaidTokens: number }[]
): { entryType: string; chargeLabel: string; count: number; postpaidTokens: number; postpaidPhp: number }[] {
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
