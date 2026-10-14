import type { DocumentReviewRequest } from "@repo/contracts"

import { isConsultationOnlyPurpose } from "@/features/profile/lib/account-role-badge"

/**
 * The two services a request can be for.
 *
 * A consultation is the same object as a notarization — same card, same statuses, same
 * detail page — differing in `appointmentPurpose`, in being remote-only, and in its
 * documents being optional. That is why this is a filter over one list rather than a second
 * page: the only thing a client could not do was tell the two apart.
 */
export type PurposeTab = "all" | "notarization" | "consultation"

export const PURPOSE_TABS: { key: PurposeTab; label: string }[] = [
	{ key: "all", label: "All" },
	{ key: "notarization", label: "Notarizations" },
	{ key: "consultation", label: "Consultations" },
]

export function matchesPurposeTab(
	request: Pick<DocumentReviewRequest, "appointmentPurpose">,
	tab: PurposeTab
): boolean {
	if (tab === "all") return true
	return isConsultationOnlyPurpose(request.appointmentPurpose) === (tab === "consultation")
}

/**
 * Whether the filter earns its place on screen.
 *
 * A lawyer's list is consultations and nothing else, and a client who has only ever asked
 * for one of the two services gains nothing from a control whose other option is always
 * empty.
 */
export function shouldShowPurposeTabs(
	requests: Pick<DocumentReviewRequest, "appointmentPurpose">[],
	opts: { consultationsOnly: boolean }
): boolean {
	if (opts.consultationsOnly) return false
	const kinds = new Set(
		requests.map(r => (isConsultationOnlyPurpose(r.appointmentPurpose) ? "c" : "n"))
	)
	return kinds.size > 1
}
