import { describe, expect, it } from "vitest"

import { clientPaysRenExtension, enpReviewsDirectExtensionPayment } from "./meeting-payment-tab"

const pending = {
	required: true,
	extensionPaymentPending: true,
	extensionFeeOwedPhp: 50,
	paymentProvider: "tlpe",
	externalPayment: null,
} as never

describe("enpReviewsDirectExtensionPayment", () => {
	it("shows the Payment tab while an extension is pending, before the client picks a channel", () => {
		expect(enpReviewsDirectExtensionPayment(true, pending)).toBe(true)
	})

	it("shows the tab for an open cash or external extension payment", () => {
		expect(
			enpReviewsDirectExtensionPayment(true, {
				...pending,
				paymentProvider: "cash",
			} as never)
		).toBe(true)
		expect(
			enpReviewsDirectExtensionPayment(true, {
				...pending,
				paymentProvider: "external",
				externalPayment: { proofStatus: "submitted" },
			} as never)
		).toBe(true)
	})

	it("never for the client, whose tab has its own rule", () => {
		expect(enpReviewsDirectExtensionPayment(false, pending)).toBe(false)
	})

	it("hides when nothing is owed or pending", () => {
		expect(
			enpReviewsDirectExtensionPayment(true, {
				extensionPaymentPending: false,
				extensionFeeOwedPhp: 0,
			} as never)
		).toBe(false)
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
		expect(clientPaysRenExtension(false, pending)).toBe(false)
	})
})
