import { describe, expect, it } from "vitest"

import { AppointmentStatusEnum, DocumentReviewRequestStatusEnum } from "@repo/contracts"

import {
	clientAppointmentNextStep,
	clientReviewNextStep,
	enpAppointmentNextStep,
	enpReviewNextStep,
} from "./next-step-guidance"

const openGates = { detailsReviewBlocked: false }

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
})

describe("client next-step guidance map", () => {
	const baseReview = {
		approvedPath: null,
		notarizationComplete: false,
		appointmentPurpose: "notarization",
		rejectionReason: null,
		declineReason: null,
		activeIenSigning: null,
	} as const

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
			const step = clientAppointmentNextStep(status, {
				declineReason: null,
				hybridClientLinkSentAt: null,
			})
			expect(step.instruction.length, `status "${status}" has no client guidance`).toBeGreaterThan(
				0
			)
		}
	})

	it("tells the client to review the quote when one is out", () => {
		expect(clientReviewNextStep({ ...baseReview, status: "quote_sent" }).action).toBe(
			"Review quote"
		)
		expect(
			clientAppointmentNextStep("quote_sent", { declineReason: null, hybridClientLinkSentAt: null })
				.action
		).toBe("Review quote")
	})

	it("points at QChat once the IEN signing link was sent, until signing completes (SE-6)", () => {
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
		expect(linkSent.action).toBe("Open QChat")
		expect(linkSent.instruction).toMatch(/session link is in QChat/)
		expect(linkSent.waitingOnOthers).toBe(false)

		const beforeLink = clientReviewNextStep({
			...baseReview,
			status: "approved",
			approvedPath: "quicksign",
		})
		expect(beforeLink.action).toBeNull()
		expect(beforeLink.instruction).not.toMatch(/link is in QChat/)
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
			declineReason: "Client no-show",
			hybridClientLinkSentAt: null,
		})
		expect(booking.instruction).toMatch(/Client no-show/)
	})

	it("points a hybrid client at QChat once their signing link went out (SE-6)", () => {
		const linkSent = clientAppointmentNextStep("confirmed", {
			declineReason: null,
			hybridClientLinkSentAt: "2026-11-02T01:00:00.000Z",
		})
		expect(linkSent.action).toBe("Open QChat")
		expect(linkSent.instruction).toMatch(/session link is in QChat/)

		const beforeLink = clientAppointmentNextStep("confirmed", {
			declineReason: null,
			hybridClientLinkSentAt: null,
		})
		expect(beforeLink.action).toBe("Join session")
	})

	it("marks waiting states as waiting on others", () => {
		expect(clientReviewNextStep({ ...baseReview, status: "pending" }).waitingOnOthers).toBe(true)
		expect(
			clientAppointmentNextStep("pending", { declineReason: null, hybridClientLinkSentAt: null })
				.waitingOnOthers
		).toBe(true)
	})
})
