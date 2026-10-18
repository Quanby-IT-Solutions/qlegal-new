import type { DocumentReviewRequest } from "@repo/contracts"

export type ReviewStatusTab = DocumentReviewRequest["status"] | "all" | "for_approval"

export const REVIEW_STATUS_TABS: { key: ReviewStatusTab; label: string; enpOnly?: boolean }[] = [
	{ key: "all", label: "All" },
	{ key: "for_approval", label: "For approval", enpOnly: true },
	{ key: "open", label: "Available", enpOnly: true },
	{ key: "pending", label: "Pending", enpOnly: true },
	{ key: "quote_sent", label: "Quoted" },
	{ key: "approved", label: "Approved" },
	/**
	 * One tab for every way an upload stops.
	 *
	 * `rejected` meant the assigned ENP turned the upload down and `declined` meant the
	 * client turned the quote down — different actors, same outcome. Since the exclusive
	 * approval flow (2026-09-23) neither is written: both paths release the upload back to
	 * the open pool. What is left is rows from before that date, and three tabs asking the
	 * reader to know distinctions the product stopped making.
	 */
	{ key: "cancelled", label: "Cancelled" },
]

export function matchesReviewStatusTab(
	request: Pick<DocumentReviewRequest, "status">,
	tab: ReviewStatusTab
): boolean {
	if (tab === "all") return true
	if (tab === "for_approval") {
		return request.status === "open" || request.status === "pending"
	}
	if (tab === "cancelled") {
		return (
			request.status === "cancelled" ||
			request.status === "rejected" ||
			request.status === "declined"
		)
	}
	return request.status === tab
}

export function countReviewStatusTabs(
	requests: Pick<DocumentReviewRequest, "status">[]
): Record<ReviewStatusTab, number> {
	const counts: Record<ReviewStatusTab, number> = {
		all: requests.length,
		for_approval: 0,
		open: 0,
		pending: 0,
		quote_sent: 0,
		approved: 0,
		rejected: 0,
		declined: 0,
		cancelled: 0,
	}
	for (const r of requests) {
		if (r.status === "open" || r.status === "pending") counts.for_approval++
		// Legacy `rejected` / `declined` rows count under the one tab that shows them, or
		// the badge beside "Cancelled" reads lower than the list beneath it.
		counts[r.status === "rejected" || r.status === "declined" ? "cancelled" : r.status]++
	}
	return counts
}
