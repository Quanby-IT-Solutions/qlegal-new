import { mergeEmailDeliveryNotice } from "./notarial-request-email-delivery"

describe("mergeEmailDeliveryNotice", () => {
	it("records per-recipient success and failure without dropping issued letter notices", () => {
		const merged = mergeEmailDeliveryNotice(
			{
				approval: { title: "Notice of Approval" },
			},
			"submitted",
			[
				{ template: "notarial_ctc_received_enp", to: "enp@example.com", ok: true },
				{
					template: "notarial_ctc_received_client",
					to: "client@example.com",
					ok: false,
					error: "Resend transactional email failed with status 422",
				},
			]
		)
		expect(merged.approval).toEqual({ title: "Notice of Approval" })
		const delivery = merged.emailDelivery as {
			submitted: { ok: boolean; error: string; items: Array<{ to: string; ok: boolean }> }
		}
		expect(delivery.submitted.ok).toBe(false)
		expect(delivery.submitted.items).toEqual([
			expect.objectContaining({ to: "enp@example.com", ok: true, error: "" }),
			expect.objectContaining({
				to: "client@example.com",
				ok: false,
				error: "Resend transactional email failed with status 422",
			}),
		])
	})

	it("records a top-level failure when the send path throws before any message", () => {
		const merged = mergeEmailDeliveryNotice({}, "submitted", [], "TypeError: boom")
		const delivery = merged.emailDelivery as { submitted: { ok: boolean; error: string } }
		expect(delivery.submitted.ok).toBe(false)
		expect(delivery.submitted.error).toBe("TypeError: boom")
	})
})
