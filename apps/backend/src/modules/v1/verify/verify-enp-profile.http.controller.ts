import { BadRequestException, Controller, Get, Param, Req } from "@nestjs/common"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { getClientIp } from "@/common/http/client-ip"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import { env } from "@/config/env.config"

import { VerifyService } from "./verify.service"

const ENP_USER_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/

/**
 * Public page behind the ENP letterhead QR (`/verify/enp/:userId`).
 */
@Controller({ path: "verify/enp", version: "1" })
@AllowAnonymous()
export class VerifyEnpProfileHttpController {
	constructor(
		private readonly service: VerifyService,
		private readonly rateLimit: SlidingWindowRateLimitService
	) {}

	@Get(":userId")
	async lookup(@Req() req: Request, @Param("userId") userId?: string) {
		await this.rateLimit.check(`verify-enp-profile:${getClientIp(req)}`, {
			limit: env.VERIFY_DOCUMENT_RATE_LIMIT_PER_IP,
			windowMs: 60_000,
			message: "Too many verification requests from this address. Try again in a minute.",
		})
		const id = userId?.trim() ?? ""
		if (!ENP_USER_ID_PATTERN.test(id)) {
			throw new BadRequestException("A valid ENP id is required.")
		}
		return this.service.lookupEnpPublicProfile(id)
	}
}
