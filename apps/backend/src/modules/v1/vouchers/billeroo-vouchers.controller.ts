import { Controller, Headers } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"

import { BillerooVouchersService } from "./billeroo-vouchers.service"

@Controller()
export class BillerooVouchersController {
	constructor(private readonly vouchers: BillerooVouchersService) {}

	@Implement(v1.vouchers.billerooGenerateWebhook)
	@AllowAnonymous()
	async billerooGenerateWebhook(
		@Headers("authorization") authorization?: string,
		@Headers("x-api-secret") apiSecret?: string
	) {
		return implement(v1.vouchers.billerooGenerateWebhook).handler(async ({ input }) => {
			this.vouchers.assertWebhookAuthorization(authorization, apiSecret)
			return this.vouchers.handleGenerateWebhook(input)
		})
	}

	@Implement(v1.vouchers.billerooRedeemWebhook)
	@AllowAnonymous()
	async billerooRedeemWebhook(
		@Headers("authorization") authorization?: string,
		@Headers("x-api-secret") apiSecret?: string
	) {
		return implement(v1.vouchers.billerooRedeemWebhook).handler(async ({ input }) => {
			this.vouchers.assertWebhookAuthorization(authorization, apiSecret)
			return this.vouchers.handleRedeemWebhook(input)
		})
	}
}
