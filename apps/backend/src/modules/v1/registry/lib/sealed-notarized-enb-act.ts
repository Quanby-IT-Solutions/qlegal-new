/**
 * Mid-session QuickSign can seal a document (documentUrl set) while the ENB act is still
 * `incomplete` until End Session. Cancel / unfinished-end must promote those acts to
 * `completed` instead of rewriting them with a cancel reason.
 */

const PLACEHOLDER_DOCUMENT_HOST = "files.qlegal.invalid"

export type SealedNotarizedActRow = {
	completionStatus: string | null
	documentUrl?: string | null
}

/** True when the act already holds a sealed notarized PDF URL (not a DTO placeholder). */
export function isSealedNotarizedDocumentUrl(url: string | null | undefined): boolean {
	const raw = url?.trim() ?? ""
	if (!raw) return false
	if (raw.includes(PLACEHOLDER_DOCUMENT_HOST)) return false
	return true
}

/** Sealed PDF evidence that must survive cancel / unfinished-end demotion. */
export function hasSealedNotarizedEvidence(row: SealedNotarizedActRow): boolean {
	return isSealedNotarizedDocumentUrl(row.documentUrl)
}

/**
 * Fields to write when cancel/unfinished-end encounters a sealed-but-incomplete act.
 * Returns null when the act should not be promoted this way.
 */
export function sealedActCompletionPromotion(
	row: SealedNotarizedActRow
): {
	completionStatus: "completed"
	incompleteReason: null
	incompleteCircumstances: null
} | null {
	if (row.completionStatus === "void") return null
	if (row.completionStatus === "completed") return null
	if (!hasSealedNotarizedEvidence(row)) return null
	return {
		completionStatus: "completed",
		incompleteReason: null,
		incompleteCircumstances: null,
	}
}
