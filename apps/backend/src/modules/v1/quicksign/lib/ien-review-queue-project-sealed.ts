import { isSealedQsignProject } from "@/modules/v1/registry/lib/registry-act-populate-guard"

/**
 * Whether a review-queue QuickSign project counts as finished for IEN session end.
 * A QSign project counts only once its notarized package is sealed (package file and seal
 * time stored with its qsign_document_access row), so a pre-signed QSign row that was marked
 * completed before any seal existed still keeps the session open.
 */
export function isReviewQueueQuicksignProjectSealed(row: {
	status: string
	completedAt: Date | null
	notarizedFileObjectId: string | null
	signingProvider?: string | null
	sealedAt?: Date | null
}): boolean {
	if (row.signingProvider === "qsign") {
		return row.status === "cancelled" || isSealedQsignProject(row)
	}
	if (row.status === "completed" || row.status === "cancelled") return true
	if (row.completedAt) return true
	if (row.notarizedFileObjectId?.trim()) return true
	return false
}
