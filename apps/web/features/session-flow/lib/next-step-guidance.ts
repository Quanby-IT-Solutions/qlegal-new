import type { Appointment, DocumentReviewRequest } from "@repo/contracts"

import { isClientEndedAppointmentComplete } from "@/features/notary-directory/lib/client-transaction-rows"
import { isConsultationOnlyPurpose } from "@/features/profile/lib/account-role-badge"

/**
 * SE-3/SE-4: the single status → guidance map owned by `session-flow` (DOMAIN-MODEL
 * §5). Every ENP- and client-facing screen renders its next action through this map
 * so users never guess what to click. SE-6 and DP-2 reuse entries.
 *
 * Keyed by the lifecycle status plus gates (SE-1's `detailsReviewedAt` is the first).
 * The maps are `Record`s over the full status unions on purpose: a new lifecycle
 * status fails the exhaustiveness unit test (and the compiler) until a guidance
 * entry is written for it.
 */
export type NextStep = {
	/** The one primary action, when the viewer has one. Null while they wait. */
	action: string | null
	/** Short instruction shown in the banner. */
	instruction: string
	/** True when progress waits on the other party or the platform, not the viewer. */
	waitingOnOthers: boolean
}

/** SE-3's original name; the shape is shared with the client column. */
export type EnpNextStep = NextStep

export type EnpGuidanceGates = {
	/**
	 * SE-1: stamped eDST documents exist and View Details was not saved yet
	 * (or a receipt is still incomplete), so the session may not start.
	 */
	detailsReviewBlocked: boolean
	/** Needed so ended/complete consultation copy does not talk about notarized documents. */
	appointmentPurpose?: Appointment["appointmentPurpose"] | null
	/**
	 * Confirmed in-person IEN (quicksign) appointments open the IEN session, not
	 * the meeting lobby. After eDST is saved the next step is "Open IEN session".
	 */
	ienInPersonQuicksign?: boolean
	/** The linked upload finished notarization: the notarized document is published. */
	notarizationComplete?: boolean
}

const CLOSED: EnpNextStep = {
	action: null,
	instruction: "This request is closed. No further action is needed.",
	waitingOnOthers: false,
}

/** ENP action on a paid Certified True Copy (RON-125); screens bind it to Approve / Deny. */
export const CTC_DECISION_ACTION = "Approve or deny"

/** RON-154: ENP action on a paid Certified True Copy; the ENP certifies alone (no signers). */
export const CERTIFY_CTC_ACTION = "Certify the copy"

type ReviewGuidanceInput = Pick<
	DocumentReviewRequest,
	"status" | "approvedPath" | "notarizationComplete" | "appointmentPurpose"
> &
	Partial<Pick<DocumentReviewRequest, "ctc">>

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
	awaiting_enp_approval: () => ({
		action: CTC_DECISION_ACTION,
		instruction:
			"The client paid for this Certified True Copy request. Approve it to start certification, or deny it with reasons.",
		waitingOnOthers: false,
	}),
	approved: (request, gates) => {
		const isConsultation = (request.appointmentPurpose ?? "notarization") === "consultation"
		if (request.notarizationComplete) {
			return {
				action: null,
				instruction: isConsultation
					? "This consultation is complete. No further action is needed."
					: "This request is complete. The notarized document has been delivered.",
				waitingOnOthers: false,
			}
		}
		if (request.approvedPath === "quicksign") {
			if (gates.detailsReviewBlocked) {
				return {
					action: "Review View Details",
					instruction:
						"Open View Details and save the eDST details — the IEN session unlocks after that.",
					waitingOnOthers: false,
				}
			}
			if (request.ctc) {
				return {
					action: CERTIFY_CTC_ACTION,
					instruction:
						"Payment is confirmed. Certify the fresh ENB copy yourself — no signers are needed. It is released to the principal once sealed.",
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
					: "Available on this page once the scheduled window opens.",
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
	confirmed: gates => {
		if (gates.ienInPersonQuicksign) {
			if (gates.detailsReviewBlocked) {
				return {
					action: "Save eDST details",
					instruction:
						"Review and save the eDST details on this page — the IEN session unlocks after that.",
					waitingOnOthers: false,
				}
			}
			return {
				action: "Open IEN session",
				instruction: "Details are reviewed. Open the IEN session once the signers are with you.",
				waitingOnOthers: false,
			}
		}
		return gates.detailsReviewBlocked
			? {
					action: "Save eDST details",
					instruction:
						"Review and save the eDST details on this page — the session unlocks after that.",
					waitingOnOthers: false,
				}
			: {
					action: "Start session",
					instruction: "Available once the scheduled window opens.",
					waitingOnOthers: false,
				}
	},
	in_session: gates =>
		gates.ienInPersonQuicksign
			? {
					action: "Open IEN session",
					instruction: "The IEN session is live. Open it to continue with the signers.",
					waitingOnOthers: false,
				}
			: {
					action: "Rejoin session",
					instruction: "The session is live. Rejoin it if you stepped out.",
					waitingOnOthers: false,
				},
	ended: gates =>
		isConsultationOnlyPurpose(gates.appointmentPurpose)
			? {
					action: null,
					instruction: "This consultation is complete. No further action is needed.",
					waitingOnOthers: false,
				}
			: gates.notarizationComplete
				? {
						action: null,
						instruction:
							"This notarization is complete. The notarized document has been published.",
						waitingOnOthers: false,
					}
				: {
						action: null,
						instruction: "The session has ended. The notarized document publishes shortly.",
						waitingOnOthers: true,
					},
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

/** A terminal status shows the outcome and, where one was recorded, the reason (SE-4). */
function closedWithReason(outcome: string, reason: string | null | undefined): NextStep {
	const trimmed = reason?.trim()
	return {
		action: null,
		instruction: trimmed ? `${outcome}. Reason: ${trimmed}` : `${outcome}.`,
		waitingOnOthers: false,
	}
}

/** RON-141: principal action on an approved Certified True Copy with a sent fee quote. */
export const PAY_CTC_FEE_ACTION = "Pay fee quote"

/** RON-141 / RON-189: CTC wording for the principal while the fee quote is open (no booking session). */
export function ctcClientPaymentStep(proofSubmitted: boolean): NextStep {
	return proofSubmitted
		? {
				action: null,
				instruction: "Waiting for the ENP's confirmation of your payment",
				waitingOnOthers: true,
			}
		: {
				action: PAY_CTC_FEE_ACTION,
				instruction:
					"Your Certified True Copy fee quote is ready. Choose a payment method and pay it so your notary can certify the copy.",
				waitingOnOthers: false,
			}
}

/** SE-6: the action label screens bind to their QChat control. */
export const OPEN_QCHAT_ACTION = "Open QChat"

/** Client action when an in-person QuickSign document is ready for presence verification. */
export const VERIFY_PRESENCE_AND_SIGN_ACTION = "Verify presence and sign"

/** Principal still owes an electronic notarial book confirmation (IEN). */
export const CONFIRM_NOTARIAL_BOOK_ACTION = "Confirm notarial book"

type ClientReviewGuidanceInput = Pick<
	DocumentReviewRequest,
	| "status"
	| "approvedPath"
	| "notarizationComplete"
	| "appointmentPurpose"
	| "rejectionReason"
	| "declineReason"
	| "activeIenSigning"
	| "pendingEnbSignAppointmentId"
>

const CLIENT_REVIEW_GUIDANCE: Record<
	DocumentReviewRequest["status"],
	(request: ClientReviewGuidanceInput) => NextStep
> = {
	open: () => ({
		action: null,
		instruction: "Your request is in the shared pool. Waiting for an ENP to pick it up.",
		waitingOnOthers: true,
	}),
	pending: () => ({
		action: null,
		instruction: "Waiting for the ENP to review and send your quote.",
		waitingOnOthers: true,
	}),
	quote_sent: () => ({
		action: "Review quote",
		instruction: "Your quote is ready. Review and pay it to confirm the session.",
		waitingOnOthers: false,
	}),
	awaiting_enp_approval: () => ({
		action: null,
		instruction:
			"Payment received. Waiting for the ENP to approve your Certified True Copy request. You will get an email with the decision.",
		waitingOnOthers: true,
	}),
	approved: request => {
		if (request.pendingEnbSignAppointmentId) {
			return {
				action: CONFIRM_NOTARIAL_BOOK_ACTION,
				instruction:
					"Confirm the electronic notarial book entry for this notarization. You can also open the link from QChat.",
				waitingOnOthers: false,
			}
		}
		if (request.notarizationComplete) {
			return {
				action: "Download document",
				instruction: "Your notarized document is ready. Download it from this page.",
				waitingOnOthers: false,
			}
		}
		if (request.approvedPath === "quicksign") {
			// SE-6: the signing link lands in QChat the moment the ENP sends it
			// (activeIenSigning.linksSentAt). Link directly to the signing flow so the client can
			// complete presence verification and signing without first opening QChat. Once the
			// client signs, the project completes and activeIenSigning drops back to null.
			if (request.activeIenSigning) {
				return {
					action: VERIFY_PRESENCE_AND_SIGN_ACTION,
					instruction:
						"Your signing session is ready. Verify your presence, then sign the document.",
					waitingOnOthers: false,
				}
			}
			return {
				action: null,
				instruction:
					"Approved. Your ENP runs the in-person signing session and will guide you from here.",
				waitingOnOthers: true,
			}
		}
		const isConsultation = (request.appointmentPurpose ?? "notarization") === "consultation"
		return {
			action: null,
			instruction: isConsultation
				? "Approved. Your consultation link will arrive in QChat before the scheduled time."
				: "Approved. Your session link will arrive in QChat before the scheduled time.",
			waitingOnOthers: true,
		}
	},
	rejected: request => closedWithReason("This request was cancelled", request.rejectionReason),
	declined: request => closedWithReason("This request was cancelled", request.declineReason),
	cancelled: request =>
		closedWithReason(
			"This request was cancelled",
			request.declineReason ?? request.rejectionReason
		),
}

const CLIENT_APPOINTMENT_GUIDANCE: Record<
	Appointment["status"],
	(appointment: ClientAppointmentGuidanceInput) => NextStep
> = {
	pending: () => ({
		action: null,
		instruction: "Waiting for the ENP to review your booking.",
		waitingOnOthers: true,
	}),
	quote_sent: () => ({
		action: "Review quote",
		instruction: "Your quote is ready. Review and pay it to confirm the session.",
		waitingOnOthers: false,
	}),
	confirmed: appointment => {
		// SE-6: hybrid bookings deliver the client's IEN signing link into QChat.
		if (appointment.hybridClientLinkSentAt) {
			return {
				action: OPEN_QCHAT_ACTION,
				instruction: "Your session link is in QChat. Open it to verify presence and sign.",
				waitingOnOthers: false,
			}
		}
		return {
			action: "Join session",
			instruction:
				"You're booked. Join the session from this page when the scheduled window opens.",
			waitingOnOthers: false,
		}
	},
	in_session: appointment => {
		if (appointment.enbSigningStatus === "active") {
			return {
				action: CONFIRM_NOTARIAL_BOOK_ACTION,
				instruction:
					"Confirm the electronic notarial book entry for this notarization from this page or QChat.",
				waitingOnOthers: false,
			}
		}
		if (appointment.verifiedIenEnpTurn === true) {
			return {
				action: null,
				instruction: "You have signed. Your ENP is next to sign and seal the document.",
				waitingOnOthers: true,
			}
		}
		return {
			action: "Join session",
			instruction: "Your session is live. Join it from this page.",
			waitingOnOthers: false,
		}
	},
	ended: appointment => {
		if (appointment.enbSigningStatus === "active") {
			return {
				action: CONFIRM_NOTARIAL_BOOK_ACTION,
				instruction:
					"Confirm the electronic notarial book entry to finish this notarization. You can also open the link from QChat.",
				waitingOnOthers: false,
			}
		}
		if (
			isClientEndedAppointmentComplete(appointment, {
				notarizationComplete: appointment.notarizationComplete,
			})
		) {
			return {
				action: null,
				instruction: isConsultationOnlyPurpose(appointment.appointmentPurpose)
					? "Your consultation is complete. No further action is needed."
					: "Your session is complete. Your documents are available below.",
				waitingOnOthers: false,
			}
		}
		return {
			action: null,
			instruction:
				"The session has ended. Your notarized document is being prepared and will appear here.",
			waitingOnOthers: true,
		}
	},
	declined: appointment => closedWithReason("This booking was declined", appointment.declineReason),
	cancelled: appointment =>
		closedWithReason("This booking was cancelled", appointment.declineReason),
}

export function clientReviewNextStep(request: ClientReviewGuidanceInput): NextStep {
	return CLIENT_REVIEW_GUIDANCE[request.status](request)
}

type ClientAppointmentGuidanceInput = Pick<
	Appointment,
	"declineReason" | "hybridClientLinkSentAt" | "appointmentPurpose" | "enbSigningStatus"
> & {
	/** Linked document-review upload finished notarization (same signal as the transactions list). */
	notarizationComplete?: boolean | null
	/** True only when live IEN signer statuses verify the ENP's seal is next. */
	verifiedIenEnpTurn?: boolean | null
}

export function clientAppointmentNextStep(
	status: Appointment["status"],
	appointment: ClientAppointmentGuidanceInput
): NextStep {
	return CLIENT_APPOINTMENT_GUIDANCE[status](appointment)
}
