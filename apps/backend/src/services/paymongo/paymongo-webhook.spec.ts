import { createHmac } from "node:crypto"

import { parsePaymongoWebhookEvent, verifyPaymongoWebhookSignature } from "./paymongo-webhook"

jest.mock("./paymongo.client", () => ({
	paymongoWebhookSecret: () => "whsec_test_secret",
}))

describe("verifyPaymongoWebhookSignature", () => {
	it("accepts a valid test-mode signature", () => {
		const rawBody = Buffer.from(JSON.stringify({ data: { attributes: { type: "link.payment.paid" } } }))
		const timestamp = "1700000000"
		const signed = createHmac("sha256", "whsec_test_secret")
			.update(`${timestamp}.${rawBody.toString("utf8")}`)
			.digest("hex")
		const headers = {
			"paymongo-signature": `t=${timestamp},te=${signed},li=`,
		}
		expect(verifyPaymongoWebhookSignature(headers, rawBody)).toBe(true)
	})

	it("rejects a tampered body", () => {
		const rawBody = Buffer.from('{"ok":true}')
		const timestamp = "1700000000"
		const signed = createHmac("sha256", "whsec_test_secret")
			.update(`${timestamp}.${rawBody.toString("utf8")}`)
			.digest("hex")
		const headers = {
			"paymongo-signature": `t=${timestamp},te=${signed},li=`,
		}
		expect(verifyPaymongoWebhookSignature(headers, Buffer.from('{"ok":false}'))).toBe(false)
	})
})

describe("parsePaymongoWebhookEvent", () => {
	it("extracts payment_intent_id from link.payment.paid metadata", () => {
		const parsed = parsePaymongoWebhookEvent({
			data: {
				attributes: {
					type: "link.payment.paid",
					livemode: false,
					data: {
						id: "link_abc",
						attributes: {
							amount: 50000,
							metadata: { payment_intent_id: "pi_quote_1" },
							payments: [{ id: "pay_1", attributes: { status: "paid" } }],
						},
					},
				},
			},
		})
		expect(parsed).toEqual({
			type: "link.payment.paid",
			paymentIntentId: "pi_quote_1",
			paymongoLinkId: "link_abc",
			paymongoPaymentId: "pay_1",
			amountCentavos: 50000,
			livemode: false,
		})
	})

	it("extracts checkout session id and reference_number as payment intent", () => {
		const parsed = parsePaymongoWebhookEvent({
			data: {
				attributes: {
					type: "checkout_session.payment.paid",
					livemode: false,
					data: {
						id: "cs_abc",
						attributes: {
							amount: 25000,
							reference_number: "pi_quote_2",
							payments: [{ id: "pay_2", attributes: { status: "paid" } }],
						},
					},
				},
			},
		})
		expect(parsed).toEqual({
			type: "checkout_session.payment.paid",
			paymentIntentId: "pi_quote_2",
			paymongoLinkId: "cs_abc",
			paymongoPaymentId: "pay_2",
			amountCentavos: 25000,
			livemode: false,
		})
	})
})
