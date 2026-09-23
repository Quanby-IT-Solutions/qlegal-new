import { UnauthorizedException } from "@nestjs/common"

jest.mock("@/config/env.config", () => ({
	env: {
		BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION: undefined as string | undefined,
	},
}))

import { env } from "@/config/env.config"

import { VouchersService } from "./vouchers.service"

describe("VouchersService webhook auth", () => {
	const service = new VouchersService()

	beforeEach(() => {
		;(env as { BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION?: string }).BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION =
			undefined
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
})
