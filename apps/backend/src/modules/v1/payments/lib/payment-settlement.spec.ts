import {
	buildPaymentCaptureUpdate,
	computeSettlementDueAt,
	isPaymentAccessGranted,
	preferredTlpeUndoAction,
	requiresSettlementTracking,
	settlementFieldsForApi,
} from "./payment-settlement"

jest.mock("@/config/env.config", () => ({
	env: {
		PAYMENT_SETTLEMENT_DAYS: 3,
		PAYMENT_SETTLEMENT_USE_BUSINESS_DAYS: "false",
	},
}))

describe("payment-settlement", () => {
	const paidAt = new Date("2026-06-01T12:00:00.000Z")

	it("tracks TLPE, HitPay, Visa SRC, and PayMongo captures as pending settlement", () => {
		expect(requiresSettlementTracking("tlpe")).toBe(true)
		expect(requiresSettlementTracking("hitpay")).toBe(true)
		expect(requiresSettlementTracking("visa_src")).toBe(true)
		expect(requiresSettlementTracking("paymongo")).toBe(true)
		expect(requiresSettlementTracking("stub")).toBe(false)
		expect(requiresSettlementTracking("tlpe", true)).toBe(false)
	})

	it("computes settlement due date using calendar days by default", () => {
		const due = computeSettlementDueAt(paidAt, 3)
		expect(due.toISOString().slice(0, 10)).toBe("2026-06-04")
	})

	it("prefers reversal while settlement is pending", () => {
		expect(preferredTlpeUndoAction({ settlementStatus: "pending" })).toBe("reversal")
		expect(preferredTlpeUndoAction({ settlementStatus: "settled" })).toBe("refund")
		expect(preferredTlpeUndoAction({ settlementStatus: "not_applicable" })).toBe("refund")
	})

	it("prefers reversal for recent TLPE payments missing settlement tracking", () => {
		const paidAt = new Date()
		expect(
			preferredTlpeUndoAction({
				settlementStatus: "not_applicable",
				paidAt,
			})
		).toBe("reversal")
	})

	it("prefers refund after the settlement window elapses", () => {
		const paidAt = new Date("2020-01-01T12:00:00.000Z")
		expect(
			preferredTlpeUndoAction({
				settlementStatus: "not_applicable",
				paidAt,
			})
		).toBe("refund")
	})

	it("builds pending capture fields for online providers", () => {
		const capture = buildPaymentCaptureUpdate({ provider: "tlpe", now: paidAt })
		expect(capture).toMatchObject({
			status: "succeeded",
			paidAt,
			settlementStatus: "pending",
			settledAt: null,
		})
		expect(capture.settlementDueAt?.toISOString().slice(0, 10)).toBe("2026-06-04")
	})

	it("marks admin and stub captures as not applicable", () => {
		const capture = buildPaymentCaptureUpdate({
			provider: "stub",
			paidViaAdminOverride: true,
			now: paidAt,
		})
		expect(capture.settlementStatus).toBe("not_applicable")
		expect(capture.settlementDueAt).toBeNull()
		expect(capture.settledAt).toEqual(paidAt)
	})

	it("grants access on succeeded status regardless of settlement", () => {
		expect(isPaymentAccessGranted({ status: "succeeded" })).toBe(true)
		expect(isPaymentAccessGranted({ status: "pending" })).toBe(false)
	})

	it("shapes API settlement fields for succeeded intents", () => {
		const due = new Date("2026-06-04T12:00:00.000Z")
		expect(
			settlementFieldsForApi({
				status: "succeeded",
				settlementStatus: "pending",
				settlementDueAt: due,
				settledAt: null,
			})
		).toEqual({
			settlementStatus: "pending",
			settlementDueAt: due.toISOString(),
			settledAt: null,
		})
	})

	it("returns null settlement fields when unpaid", () => {
		expect(settlementFieldsForApi({ status: "pending" })).toEqual({
			settlementStatus: null,
			settlementDueAt: null,
			settledAt: null,
		})
	})

	describe("T+3 settlement window", () => {
		const paidAt = new Date("2026-06-01T12:00:00.000Z")

		it("places TLPE payments on hold until 3 calendar days after capture", () => {
			const capture = buildPaymentCaptureUpdate({ provider: "tlpe", now: paidAt })
			const dueAt = capture.settlementDueAt!

			expect(capture.settlementStatus).toBe("pending")
			expect(capture.settledAt).toBeNull()
			expect(dueAt.toISOString().slice(0, 10)).toBe("2026-06-04")

			const dayBeforeDue = new Date("2026-06-03T23:59:59.000Z")
			expect(dueAt.getTime()).toBeGreaterThan(dayBeforeDue.getTime())
		})

		it("is eligible for settlement once the due date is reached", () => {
			const capture = buildPaymentCaptureUpdate({ provider: "tlpe", now: paidAt })
			const dueAt = capture.settlementDueAt!

			const onDueDay = new Date("2026-06-04T12:00:00.000Z")
			const afterDue = new Date("2026-06-05T12:00:00.000Z")

			expect(dueAt.getTime()).toBeLessThanOrEqual(onDueDay.getTime())
			expect(dueAt.getTime()).toBeLessThanOrEqual(afterDue.getTime())

			const settled = {
				status: "succeeded",
				settlementStatus: "settled" as const,
				settlementDueAt: dueAt,
				settledAt: onDueDay,
			}
			expect(settlementFieldsForApi(settled)).toEqual({
				settlementStatus: "settled",
				settlementDueAt: dueAt.toISOString(),
				settledAt: onDueDay.toISOString(),
			})
		})
	})

	describe("webhook capture fields", () => {
		it("TLPE webhook capture marks pending settlement with due date", () => {
			const capture = buildPaymentCaptureUpdate({ provider: "tlpe", now: paidAt })
			expect(capture.status).toBe("succeeded")
			expect(capture.settlementStatus).toBe("pending")
			expect(capture.settledAt).toBeNull()
			expect(capture.settlementDueAt).not.toBeNull()
		})

		it("historical HitPay captures still mark pending settlement with due date", () => {
			const capture = buildPaymentCaptureUpdate({ provider: "hitpay", now: paidAt })
			expect(capture.settlementStatus).toBe("pending")
			expect(capture.settlementDueAt?.toISOString().slice(0, 10)).toBe("2026-06-04")
		})
	})
})
