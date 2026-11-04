import { describe, expect, it } from "vitest"

import { clientPaysRenExtension, enpReviewsDirectExtensionPayment } from "./meeting-payment-tab"

const direct = {
	required: true,
	extensionPaymentPending: true,
	extensionFeeOwedPhp: 50,
	paymentProvider: "external",
	externalPayment: { proofStatus: "submitted" },
} as never

describe("enpReviewsDirectExtensionPayment", () => {
	it("gives the notary the tab while a direct extension payment is open", () => {
		expect(enpReviewsDirectExtensionPayment(true, direct)).toBe(true)
	})

	it("gives the notary the tab for an open cash extension payment", () => {
		expect(
			enpReviewsDirectExtensionPayment(
				true,
				{
					...direct,
					paymentProvider: "cash",
					externalPayment: null,
				} as never
			)
		).toBe(true)
	})

	it("never for the client, whose tab has its own rule", () => {
		expect(enpReviewsDirectExtensionPayment(false, direct)).toBe(false)
	})

	it("not before the client chooses direct, and not for other channels", () => {
		const pick = (over: object) => ({ ...(direct as object), ...over }) as never
		expect(enpReviewsDirectExtensionPayment(true, pick({ externalPayment: null }))).toBe(false)
		expect(enpReviewsDirectExtensionPayment(true, pick({ paymentProvider: "tlpe" }))).toBe(false)
		expect(enpReviewsDirectExtensionPayment(true, pick({ extensionPaymentPending: false, extensionFeeOwedPhp: 0 }))).toBe(
			false
		)
	})

	it("not while the status is loading", () => {
		expect(enpReviewsDirectExtensionPayment(true, undefined)).toBe(false)
	})
})

describe("clientPaysRenExtension", () => {
	it("shows the Payment tab when the base fee is paid but extension is owed", () => {
		expect(
			clientPaysRenExtension(true, {
				required: true,
				paid: true,
				extensionFeeOwedPhp: 50,
				extensionPaymentPending: true,
			} as never)
		).toBe(true)
	})

	it("hides when nothing is owed", () => {
		expect(
			clientPaysRenExtension(true, {
				required: true,
				paid: true,
				extensionFeeOwedPhp: 0,
				extensionPaymentPending: false,
			} as never)
		).toBe(false)
	})

	it("never for the notary", () => {
		expect(clientPaysRenExtension(false, direct)).toBe(false)
	})
})
