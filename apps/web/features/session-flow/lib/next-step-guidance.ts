import type { Appointment, DocumentReviewRequest } from "@repo/contracts"

/**
 * SE-3: the single status → guidance map owned by `session-flow` (DOMAIN-MODEL §5).
 * Every ENP-facing screen renders its next action through this map so the ENP never
 * guesses what to click. SE-4 adds the client column; SE-6 and DP-2 reuse entries.
 *
 * Keyed by the lifecycle status plus gates (SE-1's `detailsReviewedAt` is the first).
 * The maps are `Record`s over the full status unions on purpose: a new lifecycle
 * status fails the exhaustiveness unit test (and the compiler) until a guidance
 * entry is written for it.
 */
export type EnpNextStep = {
	/** The one primary action, when the ENP has one. Null while they wait. */
	action: string | null
	/** Short instruction shown in the banner. */
	instruction: string
	/** True when progress waits on the client or the platform, not the ENP. */
	waitingOnOthers: boolean
}

export type EnpGuidanceGates = {
	/**
	 * SE-1: stamped eDST documents exist and View Details was not saved yet
	 * (or a receipt is still incomplete), so the session may not start.
	 */
	detailsReviewBlocked: boolean
}

const CLOSED: EnpNextStep = {
	action: null,
	instruction: "This request is closed. No further action is needed.",
	waitingOnOthers: false,
}

type ReviewGuidanceInput = Pick<
	DocumentReviewRequest,
	"status" | "approvedPath" | "notarizationComplete" | "appointmentPurpose"
>

const ENP_REVIEW_GUIDANCE: Record<
	DocumentReviewRequest["status"],
	(request: ReviewGuidanceInput, gates: EnpGuidanceGates) => EnpNextStep
> = {
	open: () => ({
		action: "Approve",
		instruction: "Review the upload and approve it to claim it into your queue.",
		waitingOnOthers: false,
	}),
	pending: () => ({
		action: "Send quote",
		instruction: "Review the documents and send the client your quote.",
		waitingOnOthers: false,
	}),
	quote_sent: () => ({
		action: null,
		instruction: "Waiting for the client to review and pay your quote.",
		waitingOnOthers: true,
	}),
	approved: (request, gates) => {
		if (request.notarizationComplete) {
			return {
				action: null,
				instruction: "This request is complete. The notarized document has been delivered.",
				waitingOnOthers: false,
			}
		}
		const isConsultation = (request.appointmentPurpose ?? "notarization") === "consultation"
		if (request.approvedPath === "quicksign") {
			if (gates.detailsReviewBlocked) {
				return {
					action: "Review View Details",
					instruction:
						"Open View Details and save the eDST details — the IEN session unlocks after that.",
					waitingOnOthers: false,
				}
			}
			return {
				action: "Open IEN session",
				instruction: "Details are reviewed. Open the IEN session once the signers are with you.",
				waitingOnOthers: false,
			}
		}
		if (request.approvedPath === "meeting") {
			return {
				action: isConsultation ? "Start consultation" : "Start session",
				instruction: gates.detailsReviewBlocked
					? "Save the eDST details on this page, then start the session when the scheduled window opens."
					: "Start the session from this page when the scheduled window opens.",
				waitingOnOthers: false,
			}
		}
		return {
			action: null,
			instruction: "Approved. Waiting for the schedule to be finalized.",
			waitingOnOthers: true,
		}
	},
	rejected: () => CLOSED,
	declined: () => CLOSED,
	cancelled: () => CLOSED,
}

const ENP_APPOINTMENT_GUIDANCE: Record<
	Appointment["status"],
	(gates: EnpGuidanceGates) => EnpNextStep
> = {
	pending: () => ({
		action: "Send quote",
		instruction: "Review the booking and send the client your quote.",
		waitingOnOthers: false,
	}),
	quote_sent: () => ({
		action: null,
		instruction: "Waiting for the client to review and pay your quote.",
		waitingOnOthers: true,
	}),
	confirmed: gates =>
		gates.detailsReviewBlocked
			? {
					action: "Save eDST details",
					instruction:
						"Review and save the eDST details on this page — the session unlocks after that.",
					waitingOnOthers: false,
				}
			: {
					action: "Start session",
					instruction: "Start the session when the scheduled window opens.",
					waitingOnOthers: false,
				},
	in_session: () => ({
		action: "Rejoin session",
		instruction: "The session is live. Rejoin it if you stepped out.",
		waitingOnOthers: false,
	}),
	ended: () => ({
		action: null,
		instruction: "The session has ended. The notarized document publishes shortly.",
		waitingOnOthers: true,
	}),
	declined: () => CLOSED,
	cancelled: () => CLOSED,
}

export function enpReviewNextStep(
	request: ReviewGuidanceInput,
	gates: EnpGuidanceGates
): EnpNextStep {
	return ENP_REVIEW_GUIDANCE[request.status](request, gates)
}

export function enpAppointmentNextStep(
	status: Appointment["status"],
	gates: EnpGuidanceGates
): EnpNextStep {
	return ENP_APPOINTMENT_GUIDANCE[status](gates)
}
