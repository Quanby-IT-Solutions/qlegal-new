import { describe, expect, it } from "vitest"

import { enpReviewsDirectExtensionPayment } from "./meeting-payment-tab"

const direct = {
	extensionPaymentPending: true,
	paymentProvider: "external",
	externalPayment: { proofStatus: "submitted" },
} as never

describe("enpReviewsDirectExtensionPayment", () => {
	it("gives the notary the tab while a direct extension payment is open", () => {
		expect(enpReviewsDirectExtensionPayment(true, direct)).toBe(true)
	})

	it("never for the client, whose tab has its own rule", () => {
		expect(enpReviewsDirectExtensionPayment(false, direct)).toBe(false)
	})

	it("not before the client chooses direct, and not for other channels", () => {
		const pick = (over: object) => ({ ...(direct as object), ...over }) as never
		expect(enpReviewsDirectExtensionPayment(true, pick({ externalPayment: null }))).toBe(false)
		expect(enpReviewsDirectExtensionPayment(true, pick({ paymentProvider: "cash" }))).toBe(false)
		expect(enpReviewsDirectExtensionPayment(true, pick({ extensionPaymentPending: false }))).toBe(
			false
		)
	})

	it("not while the status is loading", () => {
		expect(enpReviewsDirectExtensionPayment(true, undefined)).toBe(false)
	})
})
