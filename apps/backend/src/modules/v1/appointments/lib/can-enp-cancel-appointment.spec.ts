import {
	canEnpCancelAppointment,
	enpCancelBlockedReason,
	NOTARIZATION_COMPLETE_CANCEL_BLOCKED_REASON,
	notarizationCompleteBlocksCancel,
} from "./can-enp-cancel-appointment"

describe("canEnpCancelAppointment", () => {
	it("allows pending, quote_sent, confirmed, and in_session", () => {
		expect(canEnpCancelAppointment("pending")).toBe(true)
		expect(canEnpCancelAppointment("quote_sent")).toBe(true)
		expect(canEnpCancelAppointment("confirmed")).toBe(true)
		expect(canEnpCancelAppointment("in_session")).toBe(true)
	})

	it("blocks ended, declined, and cancelled", () => {
		expect(canEnpCancelAppointment("ended")).toBe(false)
		expect(canEnpCancelAppointment("declined")).toBe(false)
		expect(canEnpCancelAppointment("cancelled")).toBe(false)
	})
})

describe("notarizationCompleteBlocksCancel", () => {
	it("is true only for completed notarization ENB signing", () => {
		expect(
			notarizationCompleteBlocksCancel({
				appointmentPurpose: "notarization",
				enbSigningStatus: "completed",
			})
		).toBe(true)
		expect(
			notarizationCompleteBlocksCancel({
				appointmentPurpose: "consultation",
				enbSigningStatus: "completed",
			})
		).toBe(false)
		expect(
			notarizationCompleteBlocksCancel({
				appointmentPurpose: "notarization",
				enbSigningStatus: "active",
			})
		).toBe(false)
	})
})

describe("enpCancelBlockedReason", () => {
	it("returns a message when status is not cancellable", () => {
		expect(enpCancelBlockedReason("ended", null)).toBe(
			"Only pending, quote-sent, confirmed, or in-session appointments can be cancelled"
		)
		expect(enpCancelBlockedReason("cancelled", "settled")).toBe(
			"Only pending, quote-sent, confirmed, or in-session appointments can be cancelled"
		)
	})

	it("returns null for cancellable statuses regardless of settlement", () => {
		expect(enpCancelBlockedReason("pending", "pending")).toBeNull()
		expect(enpCancelBlockedReason("quote_sent", "settled")).toBeNull()
		expect(enpCancelBlockedReason("confirmed", "cancelled")).toBeNull()
		expect(enpCancelBlockedReason("in_session", "not_applicable")).toBeNull()
		expect(enpCancelBlockedReason("confirmed", undefined)).toBeNull()
	})

	it("blocks in-session cancel after notarization is complete", () => {
		expect(
			enpCancelBlockedReason("in_session", null, {
				appointmentPurpose: "notarization",
				enbSigningStatus: "completed",
			})
		).toBe(NOTARIZATION_COMPLETE_CANCEL_BLOCKED_REASON)
		expect(
			enpCancelBlockedReason("in_session", null, {
				appointmentPurpose: "consultation",
				enbSigningStatus: "completed",
			})
		).toBeNull()
	})
})
