import type { AppointmentEdstDocument } from "@repo/contracts"

export const EDST_SESSION_START_BLOCKED_TITLE =
	"Save eDST details before starting this session."

type EdstReceiptFields = Pick<AppointmentEdstDocument, "transactionNo" | "paidAt" | "atcCode">

/** Matches the eDST card's Saved badge: transaction number, payment time, and ATC are stored. */
export function edstReceiptIsSaved(doc: EdstReceiptFields): boolean {
	return Boolean(doc.transactionNo?.trim() && doc.paidAt && doc.atcCode?.trim())
}

/**
 * Block Start REN / Open IEN session only when at least one stamp exists and a receipt
 * is still unsaved. No stamps means the buttons stay available.
 */
export function sessionStartBlockedByIncompleteEdst(
	documents: readonly EdstReceiptFields[] | undefined
): boolean {
	if (!documents?.length) return false
	return documents.some(doc => !edstReceiptIsSaved(doc))
}
