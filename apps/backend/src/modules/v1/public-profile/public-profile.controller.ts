import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { getClientIp } from "@/common/http/client-ip"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import { v1 } from "@/config/api-versions.config"
import { env } from "@/config/env.config"

import { PublicProfileService } from "./public-profile.service"

@Controller()
export class PublicProfileController {
	constructor(
		private readonly service: PublicProfileService,
		private readonly rateLimit: SlidingWindowRateLimitService
	) {}

	@AllowAnonymous()
	@Implement(v1.publicProfile.get)
	async get(@Req() req: Request) {
		return implement(v1.publicProfile.get).handler(async ({ input }) => {
			// Per address, before any database work, so probing ids is bounded.
			await this.rateLimit.check(`public-profile:${getClientIp(req)}`, {
				limit: env.PUBLIC_PROFILE_RATE_LIMIT_PER_IP,
				windowMs: 60_000,
				message: "Too many requests from this address. Try again in a minute.",
			})
			return this.service.get(input.id)
		})
	}
}
