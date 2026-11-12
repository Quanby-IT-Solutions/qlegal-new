import { describe, expect, it } from "vitest"

import {
	CLIENT_CANCELLATION_POLICY,
	CLIENT_RESCHEDULE_AFTER_PAYMENT_POLICY,
	CLIENT_RESCHEDULE_CHECKOUT_MESSAGE,
	clientRescheduleRequiresFee,
	ENP_FULL_CANCELLATION_POLICY,
	ENP_FULL_CANCELLATION_TOKENS,
	enpRescheduleDebitsQredit,
	shouldChargeEnpFullCancellation,
} from "./cancellation-policy.js"

describe("cancellation policy", () => {
	it("charges 1 Qredit only when the ENP cancels the transaction", () => {
		expect(ENP_FULL_CANCELLATION_TOKENS).toBe(1)
		expect(shouldChargeEnpFullCancellation({ cancelledBy: "enp", kind: "cancel" })).toBe(true)
		expect(shouldChargeEnpFullCancellation({ cancelledBy: "client", kind: "cancel" })).toBe(false)
		expect(shouldChargeEnpFullCancellation({ cancelledBy: "enp", kind: "reschedule" })).toBe(false)
	})

	it("charges a reschedule fee only after the client has paid", () => {
		expect(clientRescheduleRequiresFee(false)).toBe(false)
		expect(clientRescheduleRequiresFee(true)).toBe(true)
		expect(enpRescheduleDebitsQredit({ changed: true })).toBe(true)
		expect(enpRescheduleDebitsQredit({ changed: false })).toBe(false)
	})

	it("charges only the person who starts a reschedule, as 1 Qredit (PHP 50)", () => {
		expect(CLIENT_RESCHEDULE_AFTER_PAYMENT_POLICY).toContain("1 Qredit (PHP 50)")
		expect(CLIENT_RESCHEDULE_AFTER_PAYMENT_POLICY).toContain("not charged")
		expect(CLIENT_RESCHEDULE_AFTER_PAYMENT_POLICY).not.toContain("debited from your ENP")
		expect(CLIENT_RESCHEDULE_CHECKOUT_MESSAGE).toContain("1 Qredit (PHP 50)")
		expect(CLIENT_RESCHEDULE_CHECKOUT_MESSAGE).toContain("not charged")
	})

	it("keeps the platform fee and the notarial act fee apart", () => {
		expect(CLIENT_CANCELLATION_POLICY).toContain("non-refundable")
		expect(CLIENT_CANCELLATION_POLICY).toContain(
			"platform fee and Electronic Documentary Stamp Tax (EDST)"
		)
		expect(CLIENT_CANCELLATION_POLICY).toContain("does not decide or issue that refund")
		expect(ENP_FULL_CANCELLATION_POLICY).toContain("1 Qredit (PHP 50)")
		expect(ENP_FULL_CANCELLATION_POLICY).toContain("non-refundable")
		expect(CLIENT_CANCELLATION_POLICY).toContain("outage")
	})
})
