import type { AppointmentEdstDocument } from "@repo/contracts"

export const EDST_SESSION_START_BLOCKED_TITLE =
	"Save the eDST transaction number, payment date, and ATC code before starting this session."

type EdstReceiptFields = Pick<
	AppointmentEdstDocument,
	"transactionNo" | "paidAt" | "atcCode" | "edstCount" | "stamps" | "amountPhp"
>

/** Matches the eDST card's Saved badge: txn, paid time, and shared amount/ATC. */
export function edstReceiptIsSaved(doc: EdstReceiptFields): boolean {
	if (!doc.transactionNo?.trim() || !doc.paidAt) return false
	const stamps = doc.stamps ?? []
	if (stamps.length > 0) {
		const amountPhp = stamps.reduce((sum, stamp) => sum + (stamp.amountPhp || 0), 0)
		return amountPhp > 0 && Boolean(stamps[0]?.atcCode?.trim())
	}
	return Boolean(doc.atcCode?.trim() && (doc.amountPhp ?? 0) > 0)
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

/**
 * Fail closed for Start REN / Enter REN while the eDST list is still loading or failed.
 * Returning "not blocked" before data arrives let ENPs deep-link into the lobby and skip
 * the appointment eDST card.
 */
export function sessionStartBlockedByEdstQueryState(args: {
	enabled: boolean
	documents: readonly EdstReceiptFields[] | undefined
	hasData: boolean
}): boolean {
	if (!args.enabled) return false
	if (!args.hasData) return true
	return sessionStartBlockedByIncompleteEdst(args.documents)
}

/**
 * Same fail-closed rule for SE-1 View Details / eDST review gates.
 */
export function sessionStartBlockedByUnreviewedDetailsQueryState(args: {
	enabled: boolean
	documents: readonly EdstReceiptFields[] | undefined
	hasData: boolean
	detailsReviewedAt: string | null | undefined
}): boolean {
	if (!args.enabled) return false
	if (!args.hasData) return true
	return sessionStartBlockedByUnreviewedDetails(args.documents, args.detailsReviewedAt)
}

/**
 * eDST receipt completion is the assigned ENP's responsibility.
 * Clients must never see the start-block tooltip or a disabled Start/Join
 * button because receipts are missing.
 */
export function sessionStartEdstBlockAppliesToViewer(args: {
	viewerIsAssignedEnp: boolean
	blockedByIncompleteEdst: boolean
}): boolean {
	return args.viewerIsAssignedEnp && args.blockedByIncompleteEdst
}

export const VIEW_DETAILS_REVIEW_REQUIRED_TITLE = "Review details and EDST in View Details first."

/**
 * SE-1: a session with an IEN leg may not start until the assigned ENP saved View
 * Details — saving an eDST receipt there stamps `detailsReviewedAt`. Stamped documents
 * with no stamp yet (or with a receipt still unsaved) block the start. No stamped
 * documents means the stamps are attached in-session, so nothing blocks.
 */
export function sessionStartBlockedByUnreviewedDetails(
	documents: readonly EdstReceiptFields[] | undefined,
	detailsReviewedAt: string | null | undefined
): boolean {
	if (!documents?.length) return false
	if (!detailsReviewedAt) return true
	return documents.some(doc => !edstReceiptIsSaved(doc))
}
