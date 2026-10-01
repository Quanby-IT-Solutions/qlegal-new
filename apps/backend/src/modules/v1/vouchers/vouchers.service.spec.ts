import { UnauthorizedException } from "@nestjs/common"

import { env } from "@/config/env.config"

import { VouchersService } from "./vouchers.service"

jest.mock("@/config/env.config", () => ({
	env: {
		BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION: undefined as string | undefined,
	},
}))

jest.mock("@/modules/v1/tokens/tokens.service", () => ({
	TokensService: class TokensService {},
}))

jest.mock("@/modules/v1/sub-org-tokens/sub-org-tokens.service", () => ({
	SubOrgTokensService: class SubOrgTokensService {},
}))

describe("VouchersService webhook auth", () => {
	const tokens = {
		settleTokenPurchaseFromBillerooGenerate: jest.fn().mockResolvedValue({
			matched: false,
			credited: false,
		}),
		confirmSessionRedeemFromWebhook: jest
			.fn()
			.mockResolvedValue({ matched: false, confirmed: false }),
	}
	const subOrgTokens = {
		settleRestockFromBillerooGenerate: jest.fn().mockResolvedValue({
			matched: false,
			credited: false,
		}),
	}
	const service = new VouchersService(tokens as never, subOrgTokens as never)

	beforeEach(() => {
		;(
			env as { BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION?: string }
		).BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION = undefined
		tokens.settleTokenPurchaseFromBillerooGenerate.mockClear()
		subOrgTokens.settleRestockFromBillerooGenerate.mockClear()
		tokens.confirmSessionRedeemFromWebhook.mockClear()
	})

	it("allows requests when webhook authorization is unset", () => {
		expect(() => service.assertWebhookAuthorization(undefined)).not.toThrow()
	})

	it("rejects mismatched authorization when configured", () => {
		;(
			env as { BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION?: string }
		).BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION = "secret-token"
		expect(() => service.assertWebhookAuthorization("wrong")).toThrow(UnauthorizedException)
	})

	it("accepts matching authorization when configured", () => {
		;(
			env as { BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION?: string }
		).BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION = "secret-token"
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
		expect(subOrgTokens.settleRestockFromBillerooGenerate).not.toHaveBeenCalled()
	})

	it("falls back to firm restock settlement when personal buy is unmatched", async () => {
		tokens.settleTokenPurchaseFromBillerooGenerate.mockResolvedValueOnce({
			matched: false,
			credited: false,
		})
		subOrgTokens.settleRestockFromBillerooGenerate.mockResolvedValueOnce({
			matched: true,
			credited: true,
		})
		const ack = await service.handleGenerateWebhook({
			timestamp: "2025-04-28 05:13:23 +0000",
			invoiceReference: "INV-000099",
			invoiceAmount: 500,
			voucherCount: 10,
			companyCode: "IYD",
		})
		expect(ack).toEqual({ ok: true })
		expect(subOrgTokens.settleRestockFromBillerooGenerate).toHaveBeenCalledWith({
			invoiceReference: "INV-000099",
			invoiceAmount: 500,
			voucherCount: 10,
			companyCode: "IYD",
		})
	})

	const redeemPayload = {
		timestamp: "2026-09-28 05:13:23 +0000",
		transactionReference: "ABC-0123456789ABCDEF",
		companyCode: "ABC",
		voucherAmount: 1250,
		statusCode: "OK.00.00",
		statusDescription: "Success",
	}

	it("forwards redeem webhook to session Qredit redeem confirmation", async () => {
		tokens.confirmSessionRedeemFromWebhook.mockResolvedValueOnce({ matched: true, confirmed: true })
		const ack = await service.handleRedeemWebhook(redeemPayload)
		expect(ack).toEqual({ ok: true })
		expect(tokens.confirmSessionRedeemFromWebhook).toHaveBeenCalledWith(redeemPayload)
	})

	it("accepts Inquire-style string amounts and reference arrays", async () => {
		const payload = { ...redeemPayload, voucherAmount: "60.00", voucherReference: ["V1", "V2"] }
		await expect(service.handleRedeemWebhook(payload)).resolves.toEqual({ ok: true })
		expect(tokens.confirmSessionRedeemFromWebhook).toHaveBeenCalledWith(payload)
	})

	it("acknowledges redeem webhook even when confirmation throws", async () => {
		tokens.confirmSessionRedeemFromWebhook.mockRejectedValueOnce(new Error("db down"))
		await expect(service.handleRedeemWebhook(redeemPayload)).resolves.toEqual({ ok: true })
	})
})
