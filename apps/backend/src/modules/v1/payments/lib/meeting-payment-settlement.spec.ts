import {
	canEnpCancelAppointment,
	enpCancelBlockedReason,
} from "@/modules/v1/appointments/lib/can-enp-cancel-appointment"
import {
	meetingSessionSettlementOnPaid,
	settlementFieldsForApi,
} from "@/modules/v1/payments/lib/meeting-payment-settlement"

describe("canEnpCancelAppointment", () => {
	it("allows pending, quote_sent, and confirmed", () => {
		expect(canEnpCancelAppointment("pending")).toBe(true)
		expect(canEnpCancelAppointment("quote_sent")).toBe(true)
		expect(canEnpCancelAppointment("confirmed")).toBe(true)
	})

	it("blocks in_session and ended", () => {
		expect(canEnpCancelAppointment("in_session")).toBe(false)
		expect(canEnpCancelAppointment("ended")).toBe(false)
	})
})

describe("enpCancelBlockedReason", () => {
	it("blocks cancel after settlement release", () => {
		expect(enpCancelBlockedReason("confirmed", "settled")).toMatch(/released/)
	})

	it("allows cancel while settlement pending", () => {
		expect(enpCancelBlockedReason("confirmed", "pending")).toBeNull()
	})
})

describe("meetingSessionSettlementOnPaid", () => {
	it("sets pending settlement for TLPE meeting_session payments", () => {
		const paidAt = new Date("2026-07-01T08:00:00+08:00")
		const result = meetingSessionSettlementOnPaid("meeting_session", "tlpe", paidAt)
		expect(result.settlementStatus).toBe("pending")
		expect(result.settlementDueAt).not.toBeNull()
		expect(result.settledAt).toBeNull()
	})

	it("marks non-meeting payments not_applicable", () => {
		const paidAt = new Date()
		expect(meetingSessionSettlementOnPaid("ctc_request", "tlpe", paidAt).settlementStatus).toBe(
			"not_applicable"
		)
	})
})

describe("settlementFieldsForApi", () => {
	it("returns not_applicable for cash settlement", () => {
		expect(settlementFieldsForApi(null, { isCashSettlement: true }).settlementStatus).toBe(
			"not_applicable"
		)
	})
})
