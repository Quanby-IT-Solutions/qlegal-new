import { describe, expect, it } from "vitest"

import { AppointmentStatusEnum, DocumentReviewRequestStatusEnum } from "@repo/contracts"

import {
	CERTIFY_CTC_ACTION,
	clientAppointmentNextStep,
	clientReviewNextStep,
	CONFIRM_NOTARIAL_BOOK_ACTION,
	ctcClientPaymentStep,
	enpAppointmentNextStep,
	enpReviewNextStep,
	PAY_CTC_FEE_ACTION,
	VERIFY_PRESENCE_AND_SIGN_ACTION,
} from "./next-step-guidance"

const openGates = { detailsReviewBlocked: false }

describe("CTC fee quote guidance (RON-141)", () => {
	it("asks the principal to pay with CTC wording, not session wording", () => {
		const step = ctcClientPaymentStep(false)
		expect(step.action).toBe(PAY_CTC_FEE_ACTION)
		expect(step.instruction).toMatch(/Certified True Copy/)
		expect(step.instruction).not.toMatch(/session/i)
		expect(step.waitingOnOthers).toBe(false)
	})

	it("waits on the notary once a payment proof is submitted", () => {
		const step = ctcClientPaymentStep(true)
		expect(step.action).toBeNull()
		expect(step.waitingOnOthers).toBe(true)
		expect(step.instruction).toBe("Waiting for the ENP's confirmation of your payment")
		expect(step.instruction).not.toMatch(/Review quote|confirm the session|approval/i)
	})
})

describe("ENP next-step guidance map", () => {
	it("has an ENP entry for every review lifecycle status", () => {
		for (const status of DocumentReviewRequestStatusEnum.options) {
			const step = enpReviewNextStep(
				{
					status,
					approvedPath: null,
					notarizationComplete: false,
					appointmentPurpose: "notarization",
				},
				openGates
			)
			expect(step.instruction.length, `status "${status}" has no ENP guidance`).toBeGreaterThan(0)
		}
	})

	it("has an ENP entry for every appointment lifecycle status", () => {
		for (const status of AppointmentStatusEnum.options) {
			const step = enpAppointmentNextStep(status, openGates)
			expect(step.instruction.length, `status "${status}" has no ENP guidance`).toBeGreaterThan(0)
		}
	})

	it("points the ENP to View Details while SE-1 blocks the IEN start", () => {
		const step = enpReviewNextStep(
			{
				status: "approved",
				approvedPath: "quicksign",
				notarizationComplete: false,
				appointmentPurpose: "notarization",
			},
			{ detailsReviewBlocked: true }
		)
		expect(step.action).toBe("Review View Details")
		expect(step.instruction).toMatch(/View Details/)
		expect(step.waitingOnOthers).toBe(false)
	})

	it("offers Open IEN session once details are reviewed", () => {
		const step = enpReviewNextStep(
			{
				status: "approved",
				approvedPath: "quicksign",
				notarizationComplete: false,
				appointmentPurpose: "notarization",
			},
			openGates
		)
		expect(step.action).toBe("Open IEN session")
	})

	it("says what the client must do while a quote is out", () => {
		const review = enpReviewNextStep(
			{
				status: "quote_sent",
				approvedPath: null,
				notarizationComplete: false,
				appointmentPurpose: "notarization",
			},
			openGates
		)
		expect(review.waitingOnOthers).toBe(true)
		expect(review.instruction).toMatch(/client/i)

		const appointment = enpAppointmentNextStep("quote_sent", openGates)
		expect(appointment.waitingOnOthers).toBe(true)
		expect(appointment.instruction).toMatch(/client/i)
	})

	it("asks for eDST details before a confirmed appointment session when blocked", () => {
		expect(enpAppointmentNextStep("confirmed", { detailsReviewBlocked: true }).action).toBe(
			"Save eDST details"
		)
		expect(enpAppointmentNextStep("confirmed", openGates).action).toBe("Start session")
	})

	it("offers Open IEN session on a live in-person IEN appointment, Rejoin session otherwise", () => {
		expect(
			enpAppointmentNextStep("in_session", { ...openGates, ienInPersonQuicksign: true }).action
		).toBe("Open IEN session")
		expect(enpAppointmentNextStep("in_session", openGates).action).toBe("Rejoin session")
	})

	it("offers Open IEN session on a confirmed in-person IEN appointment once details are reviewed", () => {
		const step = enpAppointmentNextStep("confirmed", {
			...openGates,
			ienInPersonQuicksign: true,
		})
		expect(step.action).toBe("Open IEN session")
		expect(step.instruction).toMatch(/once the signers are with you/i)
		expect(step.instruction).not.toMatch(/scheduled window/i)
	})

	it("asks for eDST details before opening a confirmed in-person IEN appointment session", () => {
		const step = enpAppointmentNextStep("confirmed", {
			detailsReviewBlocked: true,
			ienInPersonQuicksign: true,
		})
		expect(step.action).toBe("Save eDST details")
		expect(step.instruction).toMatch(/IEN session unlocks/i)
	})

	it("marks an ended consultation complete without waiting for a notarized document", () => {
		const step = enpAppointmentNextStep("ended", {
			...openGates,
			appointmentPurpose: "consultation",
		})
		expect(step.waitingOnOthers).toBe(false)
		expect(step.instruction).toMatch(/consultation is complete/i)
		expect(step.instruction).not.toMatch(/notarized document/i)
	})

	it("keeps WAITING when an ended notarization appointment still needs publishing", () => {
		const step = enpAppointmentNextStep("ended", openGates)
		expect(step.waitingOnOthers).toBe(true)
		expect(step.instruction).toMatch(/notarized document publishes shortly/i)
	})

	it("says the notarized document is published once the notarization is complete", () => {
		const step = enpAppointmentNextStep("ended", { ...openGates, notarizationComplete: true })
		expect(step.waitingOnOthers).toBe(false)
		expect(step.instruction).toMatch(/notarized document has been published/i)
		expect(step.instruction).not.toMatch(/publishes shortly/i)
	})

	it("describes a complete consultation upload without notarization delivery copy", () => {
		const step = enpReviewNextStep(
			{
				status: "approved",
				approvedPath: "meeting",
				notarizationComplete: true,
				appointmentPurpose: "consultation",
			},
			openGates
		)
		expect(step.waitingOnOthers).toBe(false)
		expect(step.instruction).toMatch(/consultation is complete/i)
		expect(step.instruction).not.toMatch(/notarized document/i)
	})
})

describe("client next-step guidance map", () => {
	const baseReview = {
		approvedPath: null,
		notarizationComplete: false,
		appointmentPurpose: "notarization" as const,
		rejectionReason: null,
		declineReason: null,
		activeIenSigning: null,
	} as const

	const baseAppointment = {
		declineReason: null,
		hybridClientLinkSentAt: null,
		appointmentPurpose: "notarization" as const,
		enbSigningStatus: "not_started" as const,
		notarizationComplete: null as boolean | null,
	}

	it("has a client entry for every review lifecycle status", () => {
		for (const status of DocumentReviewRequestStatusEnum.options) {
			const step = clientReviewNextStep({ ...baseReview, status })
			expect(step.instruction.length, `status "${status}" has no client guidance`).toBeGreaterThan(
				0
			)
		}
	})

	it("has a client entry for every appointment lifecycle status", () => {
		for (const status of AppointmentStatusEnum.options) {
			const step = clientAppointmentNextStep(status, baseAppointment)
			expect(step.instruction.length, `status "${status}" has no client guidance`).toBeGreaterThan(
				0
			)
		}
	})

	it("tells the client to review the quote when one is out", () => {
		expect(clientReviewNextStep({ ...baseReview, status: "quote_sent" }).action).toBe(
			"Review quote"
		)
		expect(clientAppointmentNextStep("quote_sent", baseAppointment).action).toBe("Review quote")
	})

	it("offers direct presence verification once the IEN signing link was sent", () => {
		const linkSent = clientReviewNextStep({
			...baseReview,
			status: "approved",
			approvedPath: "quicksign",
			activeIenSigning: {
				appointmentId: "apt_1",
				documentFileId: "file_1",
				linksSentAt: "2026-11-02T01:00:00.000Z",
			},
		})
		expect(linkSent.action).toBe(VERIFY_PRESENCE_AND_SIGN_ACTION)
		expect(linkSent.instruction).toMatch(/signing session is ready/)
		expect(linkSent.waitingOnOthers).toBe(false)

		const beforeLink = clientReviewNextStep({
			...baseReview,
			status: "approved",
			approvedPath: "quicksign",
		})
		expect(beforeLink.action).toBeNull()
		expect(beforeLink.instruction).not.toMatch(/link is in QChat/)
	})

	it("prioritizes Confirm notarial book when ENB confirmation is still pending", () => {
		const step = clientReviewNextStep({
			...baseReview,
			status: "approved",
			approvedPath: "quicksign",
			notarizationComplete: true,
			pendingEnbSignAppointmentId: "apt_enb_1",
		})
		expect(step.action).toBe(CONFIRM_NOTARIAL_BOOK_ACTION)
		expect(step.instruction).toMatch(/notarial book/i)

		const ended = clientAppointmentNextStep("ended", {
			...baseAppointment,
			enbSigningStatus: "active",
		})
		expect(ended.action).toBe(CONFIRM_NOTARIAL_BOOK_ACTION)

		const inSession = clientAppointmentNextStep("in_session", {
			...baseAppointment,
			enbSigningStatus: "active",
			verifiedIenEnpTurn: true,
		})
		expect(inSession.action).toBe(CONFIRM_NOTARIAL_BOOK_ACTION)
	})

	it("waits for the ENP to sign and seal after a verified IEN client turn", () => {
		const step = clientAppointmentNextStep("in_session", {
			...baseAppointment,
			verifiedIenEnpTurn: true,
		})

		expect(step).toEqual({
			action: null,
			instruction: "You have signed. Your ENP is next to sign and seal the document.",
			waitingOnOthers: true,
		})
	})

	it("keeps current in-session guidance when the IEN ENP turn is false or unknown", () => {
		for (const verifiedIenEnpTurn of [false, undefined]) {
			const step = clientAppointmentNextStep("in_session", {
				...baseAppointment,
				verifiedIenEnpTurn,
			})
			expect(step.action).toBe("Join session")
			expect(step.instruction).toBe("Your session is live. Join it from this page.")
		}
	})

	it("says the session link arrives in QChat once a meeting is approved", () => {
		const step = clientReviewNextStep({
			...baseReview,
			status: "approved",
			approvedPath: "meeting",
		})
		expect(step.instruction).toMatch(/QChat/)
		expect(step.waitingOnOthers).toBe(true)
	})

	it("shows the outcome and the recorded reason on a terminal status", () => {
		const step = clientReviewNextStep({
			...baseReview,
			status: "declined",
			declineReason: "Fee too high",
		})
		expect(step.instruction).toMatch(/cancelled/i)
		expect(step.instruction).toMatch(/Fee too high/)

		const booking = clientAppointmentNextStep("cancelled", {
			...baseAppointment,
			declineReason: "Client no-show",
		})
		expect(booking.instruction).toMatch(/Client no-show/)
	})

	it("points a hybrid client at QChat once their signing link went out (SE-6)", () => {
		const linkSent = clientAppointmentNextStep("confirmed", {
			...baseAppointment,
			hybridClientLinkSentAt: "2026-11-02T01:00:00.000Z",
		})
		expect(linkSent.action).toBe("Open QChat")
		expect(linkSent.instruction).toMatch(/session link is in QChat/)

		const beforeLink = clientAppointmentNextStep("confirmed", baseAppointment)
		expect(beforeLink.action).toBe("Join session")
	})

	it("marks waiting states as waiting on others", () => {
		expect(clientReviewNextStep({ ...baseReview, status: "pending" }).waitingOnOthers).toBe(true)
		expect(clientAppointmentNextStep("pending", baseAppointment).waitingOnOthers).toBe(true)
	})

	it("keeps WAITING when an ended notarization is not finished yet", () => {
		const step = clientAppointmentNextStep("ended", baseAppointment)
		expect(step.waitingOnOthers).toBe(true)
		expect(step.instruction).toMatch(/being prepared/)
	})

	it("stops WAITING once ENB signing completes on an ended booking", () => {
		const step = clientAppointmentNextStep("ended", {
			...baseAppointment,
			enbSigningStatus: "completed",
		})
		expect(step.waitingOnOthers).toBe(false)
		expect(step.instruction).toMatch(/session is complete/i)
		expect(step.instruction).toMatch(/documents are available/i)
	})

	it("stops WAITING when the linked upload is notarization-complete", () => {
		const step = clientAppointmentNextStep("ended", {
			...baseAppointment,
			notarizationComplete: true,
		})
		expect(step.waitingOnOthers).toBe(false)
		expect(step.instruction).toMatch(/session is complete/i)
	})

	it("marks an ended consultation complete without waiting", () => {
		const step = clientAppointmentNextStep("ended", {
			...baseAppointment,
			appointmentPurpose: "consultation",
		})
		expect(step.waitingOnOthers).toBe(false)
		expect(step.instruction).toMatch(/consultation is complete/i)
	})
})

describe("CTC ENP next step (RON-154)", () => {
	it("at Paid / Ready the ENP certifies alone, with no signers or session wording", () => {
		const step = enpReviewNextStep(
			{
				status: "approved",
				approvedPath: "quicksign",
				notarizationComplete: false,
				appointmentPurpose: "notarization",
				ctc: { stage: "paid_ready" } as never,
			},
			openGates
		)
		expect(step.action).toBe(CERTIFY_CTC_ACTION)
		expect(step.instruction).not.toMatch(/signers are with you|IEN session/)
		expect(step.instruction).toMatch(/no signers/)
	})

	it("keeps the IEN session wording for ordinary QuickSign requests", () => {
		const step = enpReviewNextStep(
			{
				status: "approved",
				approvedPath: "quicksign",
				notarizationComplete: false,
				appointmentPurpose: "notarization",
			},
			openGates
		)
		expect(step.action).toBe("Open IEN session")
	})
})
