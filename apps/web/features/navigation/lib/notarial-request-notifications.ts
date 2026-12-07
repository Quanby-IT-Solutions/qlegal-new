import type { NotarialRequestStatus, NotarialRequestSummary } from "@repo/contracts"

/** Statuses where the chosen ENP still needs to agree or disagree. */
const ENP_REVIEW_STATUSES: ReadonlySet<NotarialRequestStatus> = new Set(["submitted"])

/** Statuses where the client still needs to settle the fee. */
const CLIENT_PAY_STATUSES: ReadonlySet<NotarialRequestStatus> = new Set([
	"enp_agreed_awaiting_payment",
])

export type NotarialRequestNotificationDraft = {
	id: string
	kind: "request"
	title: string
	body: string
	href: string
	urgency: "critical" | "accent" | "info"
	sortAt: number
}

/**
 * Bell items for Notarial Request (CTC). The header bell is a derived list (same pattern
 * as document-review uploads): it reads the existing request lists, it does not use a
 * separate notifications table.
 */
export function buildNotarialRequestNotifications(
	requests: readonly NotarialRequestSummary[],
	viewer: "enp" | "client"
): NotarialRequestNotificationDraft[] {
	const items: NotarialRequestNotificationDraft[] = []
	for (const request of requests) {
		const item =
			viewer === "enp" ? enpReviewNotification(request) : clientPaymentNotification(request)
		if (item) items.push(item)
	}
	return items
}

function enpReviewNotification(
	request: NotarialRequestSummary
): NotarialRequestNotificationDraft | null {
	if (!ENP_REVIEW_STATUSES.has(request.status)) return null
	const requester = request.requesterName.trim() || "A client"
	return {
		id: `notarial-enp-${request.id}`,
		kind: "request",
		title: "New Certified True Copy request",
		body: `${requester} · ${request.referenceNo}`,
		href: `/notarial-request/${request.id}`,
		urgency: "critical",
		sortAt: toTimestamp(request.createdAt),
	}
}

function clientPaymentNotification(
	request: NotarialRequestSummary
): NotarialRequestNotificationDraft | null {
	if (!CLIENT_PAY_STATUSES.has(request.status)) return null
	return {
		id: `notarial-client-${request.id}`,
		kind: "request",
		title: "Settle your Certified True Copy fee",
		body: `${request.enpName.trim() || "Your ENP"} agreed · ${request.referenceNo}`,
		href: `/notarial-request/${request.id}`,
		urgency: "critical",
		sortAt: toTimestamp(request.updatedAt || request.createdAt),
	}
}

function toTimestamp(iso: string | null | undefined): number {
	if (!iso) return 0
	const date = new Date(iso)
	return Number.isNaN(date.getTime()) ? 0 : date.getTime()
}
