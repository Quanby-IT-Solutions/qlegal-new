/** QUA-614: upload statuses that keep an act out of a monthly book submit. */
export const MONTHLY_BOOK_BLOCKING_UPLOAD_STATUSES = ["failed", "missing_pdf"] as const

export type UploadGateRow = {
	actNumber: string
	entryNumber: string | null
	scUploadStatus: string | null
}

/** The refusal message for a monthly book, or null when no entry has a failed or missing upload. */
export function monthlyBookUploadGateFromRows(
	rows: readonly UploadGateRow[],
	bookLabel: string
): string | null {
	const blocked = rows.filter(r =>
		(MONTHLY_BOOK_BLOCKING_UPLOAD_STATUSES as readonly string[]).includes(r.scUploadStatus ?? "")
	)
	if (blocked.length === 0) return null
	const names = blocked.map(r => r.entryNumber?.trim() || r.actNumber)
	const shown =
		names.slice(0, 5).join(", ") + (names.length > 5 ? `, +${names.length - 5} more` : "")
	return `${blocked.length} ${blocked.length === 1 ? "entry in" : "entries in"} ${bookLabel} ${blocked.length === 1 ? "has" : "have"} no uploaded notarized document at the Supreme Court (${shown}). Retry the document upload for ${blocked.length === 1 ? "it" : "each"} first — SC accepts each monthly book only once.`
}
