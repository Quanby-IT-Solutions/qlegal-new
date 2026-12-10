/**
 * SE-1: starting a session with an IEN leg requires the assigned ENP to have saved
 * View Details first — that is where the eDST receipt details are edited. Saving any
 * receipt stamps `detailsReviewedAt` on the upload / appointment; start is refused
 * while stamped documents exist and the stamp is empty or a receipt is incomplete.
 *
 * Uploads with no stamped documents pass: their eDST stamps are attached in-session,
 * so there is nothing to review yet and blocking would lock the ENP out entirely.
 */
export const DETAILS_REVIEW_REQUIRED_MESSAGE = "Review details and EDST in View Details first"

/** Remote REN: ENP must save eDST receipt fields before moving the booking to in_session. */
export const EDST_SESSION_START_BLOCKED_MESSAGE =
	"Save the eDST transaction number, payment date, and ATC code before starting this session."

type EdstReceiptRow = {
	edstTransactionNo: string | null
	edstPaidAt: Date | null
	edstAtcCode: string | null
}

function edstReceiptComplete(row: EdstReceiptRow): boolean {
	return Boolean(row.edstTransactionNo?.trim() && row.edstPaidAt && row.edstAtcCode?.trim())
}

/**
 * Block Start REN when at least one stamped document still lacks a saved BIR receipt.
 * No stamped rows means the buttons stay available (stamps may be attached in-session).
 */
export function sessionStartBlockedByIncompleteEdst(
	stampedRows: readonly EdstReceiptRow[]
): boolean {
	if (!stampedRows.length) return false
	return stampedRows.some(row => !edstReceiptComplete(row))
}

export function sessionStartBlockedByUnreviewedDetails(
	stampedRows: readonly EdstReceiptRow[],
	detailsReviewedAt: Date | null
): boolean {
	if (!stampedRows.length) return false
	if (!detailsReviewedAt) return true
	return sessionStartBlockedByIncompleteEdst(stampedRows)
}
