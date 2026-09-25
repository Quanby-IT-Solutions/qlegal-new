import { UnauthorizedException } from "@nestjs/common"

jest.mock("@/config/env.config", () => ({
	env: {
		BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION: undefined as string | undefined,
	},
}))

jest.mock("@/modules/v1/tokens/tokens.service", () => ({
	TokensService: class TokensService {},
}))

import { env } from "@/config/env.config"

import { VouchersService } from "./vouchers.service"

describe("VouchersService webhook auth", () => {
	const tokens = {
		settleTokenPurchaseFromBillerooGenerate: jest.fn().mockResolvedValue({
			matched: false,
			credited: false,
		}),
	}
	const service = new VouchersService(tokens as never)

	beforeEach(() => {
		;(env as { BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION?: string }).BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION =
			undefined
		tokens.settleTokenPurchaseFromBillerooGenerate.mockClear()
	})

	it("allows requests when webhook authorization is unset", () => {
		expect(() => service.assertWebhookAuthorization(undefined)).not.toThrow()
	})

	it("rejects mismatched authorization when configured", () => {
		;(env as { BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION?: string }).BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION =
			"secret-token"
		expect(() => service.assertWebhookAuthorization("wrong")).toThrow(UnauthorizedException)
	})

	it("accepts matching authorization when configured", () => {
		;(env as { BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION?: string }).BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION =
			"secret-token"
		expect(() => service.assertWebhookAuthorization("secret-token")).not.toThrow()
	})

	it("forwards generate webhook to token settlement", async () => {
		tokens.settleTokenPurchaseFromBillerooGenerate.mockResolvedValueOnce({
			matched: true,
			credited: true,
		})
		const ack = await service.handleGenerateWebhook({
			timestamp: "2025-04-28 05:13:23 +0000",
			invoiceReference: "INV-000658",
			invoiceAmount: 500,
			voucherCount: 10,
			companyCode: "EABC",
		})
		expect(ack).toEqual({ ok: true })
		expect(tokens.settleTokenPurchaseFromBillerooGenerate).toHaveBeenCalledWith({
			invoiceReference: "INV-000658",
			invoiceAmount: 500,
			voucherCount: 10,
			companyCode: "EABC",
		})
	})
})
