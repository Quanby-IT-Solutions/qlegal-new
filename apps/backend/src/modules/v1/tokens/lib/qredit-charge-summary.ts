const CHARGE_LABELS: Record<string, string> = {
	session_fee: "Session fee",
	session_liveness: "Liveness check",
	session_documents: "Session documents",
	session_livekit: "Video session",
	session_kyc: "Session KYC",
	session_time: "Session time",
	kyc: "KYC",
	ren_reschedule: "REN reschedule",
	enp_full_cancellation: "ENP full cancellation",
	enp_reschedule: "ENP reschedule",
	storage_upgrade: "Storage upgrade",
	quote_apply: "Quote",
	hearing_apply: "Commission hearing",
}

export function qreditChargeLabel(entryType: string): string {
	return (
		CHARGE_LABELS[entryType] ?? entryType.replaceAll("_", " ").replace(/^\w/, c => c.toUpperCase())
	)
}

/** Ledger entry types that count as Qredits consumed by an appointment's session. */
export const APPOINTMENT_QREDIT_CHARGE_TYPES = [
	"session_fee",
	"session_liveness",
	"session_documents",
	"session_livekit",
	"session_kyc",
	"session_time",
	"ren_reschedule",
	"enp_full_cancellation",
	"enp_reschedule",
] as const

export type AppointmentQreditChargeRow = {
	entryType: string
	amountTokens: number
	postpaidTokens: number
	createdAt: Date
}

export type AppointmentQreditCharges = {
	totalTokens: number
	coveredByBalanceTokens: number
	postpaidTokens: number
	chargedAt: string | null
	lines: { entryType: string; label: string; tokens: number }[]
}

const SESSION_CHARGE_TYPES = new Set<string>([
	"session_fee",
	"session_liveness",
	"session_documents",
	"session_livekit",
	"session_kyc",
	"session_time",
])

/**
 * Groups an appointment's charge rows; null when nothing was charged.
 * Session rows are shown with the quote-style `sessionBreakdown` (per signer / add-on lines)
 * only when it adds up to what was actually debited.
 */
export function summarizeAppointmentQreditCharges(
	rows: AppointmentQreditChargeRow[],
	sessionBreakdown?: { label: string; tokens: number }[]
): AppointmentQreditCharges | null {
	const byType = new Map<string, number>()
	let totalTokens = 0
	let postpaidTokens = 0
	let chargedAt: Date | null = null
	for (const row of rows) {
		const tokens = Math.abs(Math.floor(row.amountTokens))
		byType.set(row.entryType, (byType.get(row.entryType) ?? 0) + tokens)
		totalTokens += tokens
		postpaidTokens += Math.max(0, Math.floor(row.postpaidTokens))
		if (!chargedAt || row.createdAt > chargedAt) chargedAt = row.createdAt
	}
	if (rows.length === 0) return null
	postpaidTokens = Math.min(postpaidTokens, totalTokens)

	const sessionTokens = [...byType]
		.filter(([entryType]) => SESSION_CHARGE_TYPES.has(entryType))
		.reduce((sum, [, tokens]) => sum + tokens, 0)
	const detailLines = (sessionBreakdown ?? []).filter(line => line.tokens > 0)
	const useDetail =
		sessionTokens > 0 && detailLines.reduce((sum, line) => sum + line.tokens, 0) === sessionTokens

	const lines: AppointmentQreditCharges["lines"] = []
	if (useDetail) {
		for (const line of detailLines) {
			lines.push({ entryType: "session_fee", label: line.label, tokens: line.tokens })
		}
	}
	for (const [entryType, tokens] of byType) {
		if (tokens <= 0 || (useDetail && SESSION_CHARGE_TYPES.has(entryType))) continue
		lines.push({ entryType, label: qreditChargeLabel(entryType), tokens })
	}

	return {
		totalTokens,
		coveredByBalanceTokens: totalTokens - postpaidTokens,
		postpaidTokens,
		chargedAt: chargedAt ? chargedAt.toISOString() : null,
		lines,
	}
}
