import {
	BillerooVoucherGenerateWebhookSchema,
	BillerooVoucherRedeemWebhookSchema,
} from "@repo/contracts"

describe("Billeroo voucher webhook schemas", () => {
	it("parses a generate notification", () => {
		const parsed = BillerooVoucherGenerateWebhookSchema.parse({
			timestamp: "2025-04-28 05:13:23 +0000",
			invoiceReference: "INV0001",
			invoiceAmount: 8040,
			voucherCount: 100,
			companyCode: "090",
		})
		expect(parsed.voucherCount).toBe(100)
	})

	it("parses a redeem notification", () => {
		const parsed = BillerooVoucherRedeemWebhookSchema.parse({
			timestamp: "2025-04-28 06:21:10 +0000",
			transactionReference: "TRX000119",
			companyCode: "ABC",
			voucherAmount: 80,
			voucherReference: "ABC20250425000016",
			statusCode: "OK.00.00",
			statusDescription: "Redeemed Successfully",
		})
		expect(parsed.statusCode).toBe("OK.00.00")
	})

	it("rejects generate payloads missing invoiceReference", () => {
		expect(() =>
			BillerooVoucherGenerateWebhookSchema.parse({
				timestamp: "2025-04-28 05:13:23 +0000",
				invoiceAmount: 8040,
				voucherCount: 100,
				companyCode: "090",
			})
		).toThrow()
	})
})
