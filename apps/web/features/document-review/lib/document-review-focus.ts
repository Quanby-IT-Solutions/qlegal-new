/** 1-based page that contains `reviewId`, or null when it is not in the list. */
export function pageForReviewId(
	ids: readonly string[],
	reviewId: string,
	pageSize: number
): number | null {
	if (pageSize <= 0) return null
	const index = ids.indexOf(reviewId)
	if (index < 0) return null
	return Math.floor(index / pageSize) + 1
}
