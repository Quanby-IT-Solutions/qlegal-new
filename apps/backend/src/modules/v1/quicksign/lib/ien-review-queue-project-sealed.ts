/** Whether a review-queue QuickSign project counts as finished for IEN session end. */
export function isReviewQueueQuicksignProjectSealed(row: {
	status: string
	completedAt: Date | null
	notarizedFileObjectId: string | null
}): boolean {
	if (row.status === "completed" || row.status === "cancelled") return true
	if (row.completedAt) return true
	if (row.notarizedFileObjectId?.trim()) return true
	return false
}
