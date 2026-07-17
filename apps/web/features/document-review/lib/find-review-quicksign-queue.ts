import type { DocumentReviewQuicksignQueue, DocumentReviewRequest } from "@repo/contracts"

/** Resolve multi-document review queue for an active QuickSign project (IEN from document review). */
export function findReviewQuicksignQueueForProject(
	reviews: DocumentReviewRequest[],
	quicksignProjectId: string
): DocumentReviewQuicksignQueue | null {
	for (const review of reviews) {
		if (review.status !== "approved" || review.approvedPath !== "quicksign") continue

		const linkedToProject =
			review.activeQuicksignProjectId === quicksignProjectId ||
			review.files.some(file => file.quicksignProjectId === quicksignProjectId)

		if (linkedToProject && review.quicksignQueue) {
			return review.quicksignQueue
		}
	}
	return null
}
