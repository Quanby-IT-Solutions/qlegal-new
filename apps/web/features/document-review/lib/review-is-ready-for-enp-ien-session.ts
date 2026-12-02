import type { DocumentReviewRequest }
from "@repo/contracts"

type IenSessionReview = Pick<
	DocumentReviewRequest,
	"status" | "approvedPath" | "activeQuicksignProjectId" | "notarizationComplete"
>

/**
 * Shared ENP gate for the Open IEN session button on the review list, the review
 * detail page, and the appointment detail page.
 *
 * Document-review IEN quote appointments are created as `kind: "standard"` with
 * `sessionMode: "in_person"` (see ensureQuoteAppointmentForRow). Do not gate this
 * on `appointment.kind === "quicksign"`.
 *
 * `notarizationComplete` stays false until the linked appointment is published/ended
 * (Done or seal→auto-publish), so Open IEN remains available as the path back to Done.
 */
export function reviewIsReadyForEnpIenSession(
	request: IenSessionReview | null | undefined
): boolean {
	if (!request || request.notarizationComplete) return false
	return (
		request.status === "approved" &&
		request.approvedPath === "quicksign" &&
		Boolean(request.activeQuicksignProjectId)
	)
}
