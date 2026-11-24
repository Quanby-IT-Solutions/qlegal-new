import type { DocumentReviewRequest } from "@repo/contracts"

export type ReviewStatusTab =
	| DocumentReviewRequest["status"]
	| "all"
	| "ongoing"
	| "notarized"

/** Request fields needed to bucket ENP appointment / review filters. */
export type ReviewStatusTabRequest = Pick<
	DocumentReviewRequest,
	"status" | "notarizationComplete" | "declinedByViewer"
> &
	Partial<Pick<DocumentReviewRequest, "ctc">>

/** RON-125: a Certified True Copy waiting for the originating ENP to approve or deny. */
function awaitsCtcDecision(request: ReviewStatusTabRequest): boolean {
	const stage = request.ctc?.stage
	return (
		stage === "received" ||
		stage === "under_review" ||
		request.status === "awaiting_enp_approval"
	)
}

/**
 * ENP Appointments → Document reviews analytics filters.
 * Lifecycle: Available → Accepted → Quoted → Ongoing → Notarized
 * (plus Declined / Cancelled terminal states).
 */
export const REVIEW_STATUS_TABS: { key: ReviewStatusTab; label: string; enpOnly?: boolean }[] = [
	{ key: "all", label: "All" },
	{ key: "open", label: "Available", enpOnly: true },
	{ key: "pending", label: "Accepted", enpOnly: true },
	{ key: "quote_sent", label: "Quoted" },
	// Certified True Copy: Received / Under Review, waiting for the ENP to approve or deny (RON-125).
	{ key: "awaiting_enp_approval", label: "CTC for decision" },
	{ key: "rejected", label: "Declined" },
	{ key: "ongoing", label: "Ongoing" },
	{ key: "notarized", label: "Notarized" },
	{ key: "cancelled", label: "Cancelled" },
]

function tabBucketForStatus(request: ReviewStatusTabRequest): ReviewStatusTab {
	if (awaitsCtcDecision(request)) return "awaiting_enp_approval"
	if (request.declinedByViewer) return "rejected"
	if (request.status === "declined") return "rejected"
	if (request.status === "approved") {
		return request.notarizationComplete === true ? "notarized" : "ongoing"
	}
	return request.status
}

export function matchesReviewStatusTab(
	request: ReviewStatusTabRequest,
	tab: ReviewStatusTab
): boolean {
	if (tab === "all") return true
	if (tab === "awaiting_enp_approval") return awaitsCtcDecision(request)
	if (awaitsCtcDecision(request)) return false
	if (tab === "ongoing") {
		return (
			!request.declinedByViewer &&
			request.status === "approved" &&
			request.notarizationComplete !== true
		)
	}
	if (tab === "notarized") {
		return (
			!request.declinedByViewer &&
			request.status === "approved" &&
			request.notarizationComplete === true
		)
	}
	if (tab === "rejected") {
		return (
			request.declinedByViewer === true ||
			request.status === "rejected" ||
			request.status === "declined"
		)
	}
	if (tab === "approved") {
		// Legacy: some callers still pass `approved` (tours / deep links).
		return !request.declinedByViewer && request.status === "approved"
	}
	if (tab === "open") {
		return request.status === "open" && !request.declinedByViewer
	}
	return !request.declinedByViewer && request.status === tab
}

export function countReviewStatusTabs(
	requests: ReviewStatusTabRequest[]
): Record<ReviewStatusTab, number> {
	const counts: Record<ReviewStatusTab, number> = {
		all: requests.length,
		open: 0,
		pending: 0,
		quote_sent: 0,
		awaiting_enp_approval: 0,
		approved: 0,
		ongoing: 0,
		notarized: 0,
		rejected: 0,
		declined: 0,
		cancelled: 0,
	}
	for (const r of requests) {
		const bucket = tabBucketForStatus(r)
		counts[bucket]++
		if (r.status === "approved") counts.approved++
	}
	return counts
}
