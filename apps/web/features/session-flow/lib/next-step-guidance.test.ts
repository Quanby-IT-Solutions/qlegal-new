import { describe, expect, it } from "vitest"

import { AppointmentStatusEnum, DocumentReviewRequestStatusEnum } from "@repo/contracts"

import { enpAppointmentNextStep, enpReviewNextStep } from "./next-step-guidance"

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
