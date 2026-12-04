import {
	CTC_START_NO_QUOTE_MESSAGE,
	CTC_START_NOT_CTC_MESSAGE,
	CTC_START_NOT_PAID_MESSAGE,
	decideCtcStartCertification,
	type CtcStartCertificationRow,
} from "./ctc-start-certification"

const stalled: CtcStartCertificationRow = {
	ctcStage: "paid_ready",
	status: "quote_sent",
	quoteAppointmentId: "apt-1",
	activeQuicksignProjectId: null,
}

describe("decideCtcStartCertification (RON-209)", () => {
	it("starts a stalled paid CTC whose quote appointment is confirmed", () => {
		expect(decideCtcStartCertification(stalled, "confirmed")).toEqual({
			kind: "start",
			confirmAppointment: false,
		})
	})

	it("confirms a quote shell still waiting on confirmation before starting", () => {
		expect(decideCtcStartCertification(stalled, "quote_sent")).toEqual({
			kind: "start",
			confirmAppointment: true,
		})
	})

	it("is a no-op once the copy is already handed to QuickSign", () => {
		expect(
			decideCtcStartCertification(
				{ ...stalled, status: "approved", activeQuicksignProjectId: "qs-1" },
				"confirmed"
			)
		).toEqual({ kind: "already_started" })
	})

	it.each([
		"received",
		"under_review",
		"approved_awaiting_payment",
		"certified_released",
		"denied",
	])("refuses at %s", stage => {
		expect(decideCtcStartCertification({ ...stalled, ctcStage: stage }, "confirmed")).toEqual({
			kind: "blocked",
			message: CTC_START_NOT_PAID_MESSAGE,
		})
	})

	it("refuses a non-CTC request", () => {
		expect(decideCtcStartCertification({ ...stalled, ctcStage: null }, "confirmed")).toEqual({
			kind: "blocked",
			message: CTC_START_NOT_CTC_MESSAGE,
		})
	})

	it("refuses without a quote appointment", () => {
		expect(decideCtcStartCertification({ ...stalled, quoteAppointmentId: null }, null)).toEqual({
			kind: "blocked",
			message: CTC_START_NO_QUOTE_MESSAGE,
		})
	})

	it("names the appointment status when it is no longer active", () => {
		const decision = decideCtcStartCertification(stalled, "cancelled")
		expect(decision.kind).toBe("blocked")
		expect(decision.kind === "blocked" && decision.message).toContain("cancelled")
	})
})
