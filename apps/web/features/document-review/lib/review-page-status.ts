import type { Appointment, DocumentReviewRequest } from "@repo/contracts"

import { COMPLETED_STATUS_LABEL } from "@/features/appointments/lib/completed-status"
import { isClientEndedAppointmentComplete } from "@/features/notary-directory/lib/client-transaction-rows"

import { reviewStatusLabel } from "./constants"

export const SESSION_ENDED_STATUS_LABEL = "Session ended"

/**
 * The status badge on a transaction (upload) page.
 *
 * Once the approved session has ended the page reads "Completed" when the work is finished
 * (notarization complete, signed notarial book, or a consultation) — never "Scheduled" or
 * "Approved". An ended session still waiting on the notarized document reads "Session
 * ended", the same word the Transactions list uses. Every other state keeps its label.
 */
export function reviewPageStatusLabel(
	request: Pick<DocumentReviewRequest, "status" | "approvedPath" | "notarizationComplete">,
	approvedMeeting:
		| Pick<Appointment, "status" | "appointmentPurpose" | "enbSigningStatus">
		| null
		| undefined
): string {
	if (request.status === "approved" && approvedMeeting?.status === "ended") {
		return isClientEndedAppointmentComplete(approvedMeeting, {
			notarizationComplete: request.notarizationComplete,
		})
			? COMPLETED_STATUS_LABEL
			: SESSION_ENDED_STATUS_LABEL
	}
	return reviewStatusLabel(request.status, request.approvedPath, request.notarizationComplete)
}
