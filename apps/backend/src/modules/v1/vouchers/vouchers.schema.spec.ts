import {
	BillerooPurchaseRequestBodySchema,
	BillerooPurchaseRequestResponseSchema,
	BillerooCompanyUpsertRequestSchema,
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

	it("accepts Inquire-style string amounts and reference arrays on redeem", () => {
		const parsed = BillerooVoucherRedeemWebhookSchema.parse({
			timestamp: "2026-06-01 08:47:42 +0000",
			transactionReference: "QLABC",
			companyCode: "ABC",
			voucherAmount: "60.00",
			voucherReference: ["100000FA0BJ5"],
			statusCode: "OK.00.00",
		})
		expect(parsed.voucherAmount).toBe("60.00")
		expect(parsed.voucherReference).toEqual(["100000FA0BJ5"])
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

describe("Billeroo outbound schemas", () => {
	it("parses company upsert body", () => {
		const parsed = BillerooCompanyUpsertRequestSchema.parse({
			data: [{ code: "100", email: "a@b.com", name: "Test", status: 1 }],
		})
		expect(parsed.data[0]?.code).toBe("100")
	})

	it("maps amount 500 → voucherCount 10 at fee 50", () => {
		const amountPhp = 500
		const voucherFee = 50
		const voucherCount = amountPhp / voucherFee
		const body = BillerooPurchaseRequestBodySchema.parse({
			companyCode: "100",
			companyName: "Testbuff",
			contact: "09999999999",
			email: "sample@example.com",
			firstName: "test",
			lastName: "test",
			reference: "payment-intent-id",
			totalAmount: amountPhp,
			voucherCount,
			voucherFee,
		})
		expect(body.voucherCount).toBe(10)
		expect(body.totalAmount).toBe(body.voucherCount * body.voucherFee)
	})

	it("parses purchase-request response invoice reference", () => {
		const parsed = BillerooPurchaseRequestResponseSchema.parse({
			timestamp: "2026-01-06 09:48:22 +0000",
			status: 201,
			message: "Created",
			path: "/voucher/purchase-request",
			data: {
				code: "OK.06.00.011",
				message: "Invoice generated successfully.",
				timestamp: "2026-01-06 09:48:22.650",
				reference: "INV-000658",
				merchantReference: "test2342345435wd12341",
			},
		})
		expect(parsed.data.reference).toBe("INV-000658")
	})
})
