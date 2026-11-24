import { parseNotarioBillingWebhookPayload } from "./notario-billing-payload"

describe("parseNotarioBillingWebhookPayload", () => {
	it("parses snake_case invoice.issued payloads", () => {
		const parsed = parseNotarioBillingWebhookPayload({
			event_id: "evt_abc",
			event: "invoice.issued",
			data: {
				invoice_number: "NPH-202610-TEST",
				enp_id: "user_1",
				enp_email: "enp@example.com",
				subtotal_php: 1000,
				vat_php: 120,
				total_php: 1120,
				due_at: "2026-11-03T00:00:00.000Z",
				pay_url: "https://billing.example/pay/1",
				qr_code_url: "https://billing.example/qr/1.png",
				public_url: "https://billing.example/i/1",
				lines: [{ description: "Qredits", quantity: 10, unit_price_php: 100, amount_php: 1000 }],
			},
		})

		expect(parsed.eventId).toBe("evt_abc")
		expect(parsed.eventType).toBe("invoice.issued")
		expect(parsed.invoiceNumber).toBe("NPH-202610-TEST")
		expect(parsed.enpId).toBe("user_1")
		expect(parsed.totalPhp).toBe(1120)
		expect(parsed.payUrl).toContain("/pay/")
		expect(parsed.lines).toHaveLength(1)
	})

	it("keeps centavos on money fields instead of truncating to whole pesos", () => {
		const parsed = parseNotarioBillingWebhookPayload({
			event_id: "evt_money",
			event: "invoice.issued",
			data: {
				invoice_number: "NPH-CENTS",
				enp_email: "enp@example.com",
				subtotal_php: 300.5,
				vat_php: 36.06,
				total_php: 336.56,
				lines: [
					{
						description: "Partial",
						quantity: 1,
						unit_price_php: 300.5,
						amount_php: 300.5,
					},
				],
			},
		})
		expect(parsed.subtotalPhp).toBe(300.5)
		expect(parsed.vatPhp).toBe(36.06)
		expect(parsed.totalPhp).toBe(336.56)
		expect(parsed.lines[0]?.unitPricePhp).toBe(300.5)
	})

	it("requires event_id, supported event, invoice number, and ENP identity", () => {
		expect(() => parseNotarioBillingWebhookPayload({})).toThrow(/event_id/)
		expect(() =>
			parseNotarioBillingWebhookPayload({ event_id: "e1", event: "invoice.paid" })
		).toThrow(/Unsupported event/)
		expect(() =>
			parseNotarioBillingWebhookPayload({
				event_id: "e1",
				event: "invoice.reminder",
				data: { enp_email: "a@b.c" },
			})
		).toThrow(/invoice_number/)
		expect(() =>
			parseNotarioBillingWebhookPayload({
				event_id: "e1",
				event: "invoice.reminder",
				data: { invoice_number: "NPH-1" },
			})
		).toThrow(/enp_id or enp_email/)
	})
})
