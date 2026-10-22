import type { DocumentReviewRequest } from "@repo/contracts"

/**
 * How the session will be held, as a filter over the upload list.
 *
 * Replaces the Notarizations / Consultations split on the notary's queue: a consultation is
 * always remote, so it files under REN with the remote notarizations, and what a notary
 * sorts their day by is whether they need to be at a desk, at a table, or both.
 */
export type SessionModeTab = "all" | DocumentReviewRequest["sessionMode"]

export const SESSION_MODE_TABS: { key: SessionModeTab; label: string }[] = [
	{ key: "all", label: "All" },
	{ key: "remote", label: "REN" },
	{ key: "in_person", label: "In-person" },
	{ key: "hybrid", label: "Hybrid" },
]

export function matchesSessionModeTab(
	request: Pick<DocumentReviewRequest, "sessionMode">,
	tab: SessionModeTab
): boolean {
	return tab === "all" || request.sessionMode === tab
}

export function countSessionModeTabs(
	requests: Pick<DocumentReviewRequest, "sessionMode">[]
): Record<SessionModeTab, number> {
	const counts: Record<SessionModeTab, number> = {
		all: requests.length,
		remote: 0,
		in_person: 0,
		hybrid: 0,
	}
	for (const r of requests) counts[r.sessionMode]++
	return counts
}
