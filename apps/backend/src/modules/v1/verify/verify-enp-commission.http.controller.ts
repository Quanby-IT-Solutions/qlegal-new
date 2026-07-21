import { BadRequestException, Controller, Get, Query, Req } from "@nestjs/common"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { getClientIp } from "@/common/http/client-ip"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import { env } from "@/config/env.config"

import { VerifyService } from "./verify.service"

/**
 * Public HTTP endpoint for ENP commission status (DocOnChain seal QR via `quanby_url`).
 */
@Controller({ path: "verify/enp-commission", version: "1" })
@AllowAnonymous()
export class VerifyEnpCommissionHttpController {
	constructor(
		private readonly service: VerifyService,
		private readonly rateLimit: SlidingWindowRateLimitService
	) {}

	@Get()
	async lookup(
		@Req() req: Request,
		@Query("commission") commission?: string,
		@Query("roll") roll?: string
	) {
		await this.checkRateLimit(req)
		const commissionNo = commission?.trim()
		const rollNo = roll?.trim()
		if (!commissionNo || !rollNo) {
			throw new BadRequestException("commission and roll query parameters are required.")
		}
		return this.service.lookupEnpCommissionStatus({ commissionNo, rollNo })
	}

	private async checkRateLimit(req: Request) {
		await this.rateLimit.check(`verify-enp-commission:${getClientIp(req)}`, {
			limit: env.VERIFY_DOCUMENT_RATE_LIMIT_PER_IP,
			windowMs: 60_000,
			message: "Too many verification requests from this address. Try again in a minute.",
		})
	}
}
