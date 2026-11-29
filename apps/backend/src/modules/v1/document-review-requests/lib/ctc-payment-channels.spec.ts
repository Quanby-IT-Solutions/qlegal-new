import { ctcClientPaymentChannels, CTC_NO_PAYMENT_CHANNEL_MESSAGE } from "./ctc-decision"

jest.mock("@/common/database/database.client", () => ({ db: { select: jest.fn() } }))

describe("ctcClientPaymentChannels (RON-141)", () => {
	it("offers direct payment and AltPayNet when both are set up", () => {
		expect(ctcClientPaymentChannels({ hasExternalDetails: true, canInvoice: true })).toEqual([
			"external",
			"altpaynet",
		])
	})

	it("offers only direct payment when the ENP cannot invoice", () => {
		expect(ctcClientPaymentChannels({ hasExternalDetails: true, canInvoice: false })).toEqual([
			"external",
		])
	})

	it("offers only AltPayNet when no direct-payment details are saved", () => {
		expect(ctcClientPaymentChannels({ hasExternalDetails: false, canInvoice: true })).toEqual([
			"altpaynet",
		])
	})

	it("offers nothing when the ENP has no channel, and never cash, billing or waived", () => {
		expect(ctcClientPaymentChannels({ hasExternalDetails: false, canInvoice: false })).toEqual([])
		const all = ctcClientPaymentChannels({ hasExternalDetails: true, canInvoice: true }) as string[]
		for (const forbidden of ["cash", "billing_arrangement", "waived", "paymongo"]) {
			expect(all).not.toContain(forbidden)
		}
	})

	it("tells the ENP what to set up when no channel exists", () => {
		expect(CTC_NO_PAYMENT_CHANNEL_MESSAGE).toMatch(/GCash, Maya or bank transfer/)
	})
})
