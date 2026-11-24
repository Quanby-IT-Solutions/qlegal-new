import { ORPCError } from "@orpc/server"

import {
	applyCashExtensionRejection,
	cashExtensionIntentWasRejected,
	cashExtensionRejectionIsAwaitingNewMethod,
	isPendingCashExtensionIntent,
	REN_EXTENSION_CASH_REJECTED_REASON,
} from "./ren-extension-cash-payment"

const pendingCash = {
	provider: "cash",
	status: "pending" as const,
	metadata: { renMeetingExtension: true, paymentBrandLabel: "Cash" },
}

describe("isPendingCashExtensionIntent", () => {
	it("accepts a pending cash extension intent", () => {
		expect(isPendingCashExtensionIntent(pendingCash)).toBe(true)
		expect(isPendingCashExtensionIntent({ ...pendingCash, status: "processing" })).toBe(true)
	})

	it("rejects succeeded, non-cash, or non-extension intents", () => {
		expect(isPendingCashExtensionIntent({ ...pendingCash, status: "succeeded" })).toBe(false)
		expect(isPendingCashExtensionIntent({ ...pendingCash, provider: "external" })).toBe(false)
		expect(
			isPendingCashExtensionIntent({
				...pendingCash,
				metadata: { paymentBrandLabel: "Cash" },
			})
		).toBe(false)
		expect(isPendingCashExtensionIntent(null)).toBe(false)
	})
})

describe("applyCashExtensionRejection", () => {
	it("cancels the pending cash intent and records who rejected it", () => {
		const now = new Date("2026-11-16T12:00:00.000Z")
		const result = applyCashExtensionRejection(pendingCash, now, "enp_123")
		expect(result.status).toBe("cancelled")
		expect(result.metadata.renMeetingExtension).toBe(true)
		expect(result.metadata.paymentBrandLabel).toBe("Cash")
		expect(result.metadata.rejectedAt).toBe(now.toISOString())
		expect(result.metadata.rejectedByUserId).toBe("enp_123")
		expect(result.metadata.rejectionReason).toBe(REN_EXTENSION_CASH_REJECTED_REASON)
	})

	it("throws when there is no pending cash extension to reject", () => {
		expect(() =>
			applyCashExtensionRejection({ ...pendingCash, status: "succeeded" }, new Date(), "enp_123")
		).toThrow(ORPCError)
		expect(() => applyCashExtensionRejection(null, new Date(), "enp_123")).toThrow(ORPCError)
	})
})

describe("cashExtensionRejectionIsAwaitingNewMethod", () => {
	const rejectedMeta = {
		renMeetingExtension: true,
		rejectedAt: "2026-11-16T12:00:00.000Z",
	}

	it("surfaces the rejection until the client chooses a new method", () => {
		expect(cashExtensionIntentWasRejected(rejectedMeta)).toBe(true)
		expect(
			cashExtensionRejectionIsAwaitingNewMethod({
				latestCancelledCashMetadata: rejectedMeta,
				hasOpenExtensionIntent: false,
			})
		).toBe(true)
	})

	it("hides the notice once a new Pay cash or Pay externally intent is open", () => {
		expect(
			cashExtensionRejectionIsAwaitingNewMethod({
				latestCancelledCashMetadata: rejectedMeta,
				hasOpenExtensionIntent: true,
			})
		).toBe(false)
	})

	it("ignores cash intents cancelled because the client switched methods", () => {
		expect(
			cashExtensionRejectionIsAwaitingNewMethod({
				latestCancelledCashMetadata: { renMeetingExtension: true, paymentBrandLabel: "Cash" },
				hasOpenExtensionIntent: false,
			})
		).toBe(false)
	})
})
