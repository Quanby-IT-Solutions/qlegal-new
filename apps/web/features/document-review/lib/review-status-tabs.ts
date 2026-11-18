import type { DocumentReviewRequest } from "@repo/contracts"

export type ReviewStatusTab = DocumentReviewRequest["status"] | "all" | "for_approval"

export const REVIEW_STATUS_TABS: { key: ReviewStatusTab; label: string; enpOnly?: boolean }[] = [
	{ key: "all", label: "All" },
	{ key: "for_approval", label: "For approval", enpOnly: true },
	{ key: "open", label: "Available", enpOnly: true },
	{ key: "pending", label: "Pending", enpOnly: true },
	/**
	 * Quoted (`quote_sent`) is already past ENP approval, so it shares the Approved tab.
	 */
	{ key: "approved", label: "Approved" },
	/**
	 * ENP declined a direct upload (`rejected`) or the client declined a closed-in-place
	 * quote (`declined`). Distinct from Cancelled (client withdraw / other cancellations).
	 */
	{ key: "rejected", label: "Declined" },
	{ key: "cancelled", label: "Cancelled" },
]

function tabBucketForStatus(status: DocumentReviewRequest["status"]): ReviewStatusTab {
	if (status === "declined") return "rejected"
	if (status === "quote_sent") return "approved"
	return status
}

export function matchesReviewStatusTab(
	request: Pick<DocumentReviewRequest, "status">,
	tab: ReviewStatusTab
): boolean {
	if (tab === "all") return true
	if (tab === "for_approval") {
		return request.status === "open" || request.status === "pending"
	}
	if (tab === "approved") {
		return request.status === "approved" || request.status === "quote_sent"
	}
	if (tab === "rejected") {
		return request.status === "rejected" || request.status === "declined"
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
		// Fold `quote_sent` into Approved and client `declined` into Declined so the badge
		// beside each visible tab matches the list beneath it.
		counts[tabBucketForStatus(r.status)]++
	}
	return counts
}
