import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import { v1 } from "@/config/api-versions.config"
import { env } from "@/config/env.config"

import { getLocationClientIp } from "../sessions/lib/get-client-ip"
import { trustedProxyConfigFromEnv } from "../sessions/lib/trusted-proxy-config"
import { PublicProfileService } from "./public-profile.service"

@Controller()
export class PublicProfileController {
	constructor(
		private readonly service: PublicProfileService,
		private readonly rateLimit: SlidingWindowRateLimitService
	) {}

	/**
	 * Per visitor, before any database work, so probing ids is bounded. The address walks the
	 * trusted proxy chain from the right (the web server forwards the whole X-Forwarded-For chain),
	 * so visitors behind the same load balancer or nginx get separate buckets.
	 */
	private async limit(req: Request, bucket: string, limit: number): Promise<void> {
		const visitor = getLocationClientIp(req, trustedProxyConfigFromEnv()) ?? "unknown"
		await this.rateLimit.check(`${bucket}:${visitor}`, {
			limit,
			windowMs: 60_000,
			message: "Too many requests from this address. Try again in a minute.",
		})
	}

	@AllowAnonymous()
	@Implement(v1.publicProfile.get)
	async get(@Req() req: Request) {
		return implement(v1.publicProfile.get).handler(async ({ input }) => {
			await this.limit(req, "public-profile", env.PUBLIC_PROFILE_RATE_LIMIT_PER_IP)
			return this.service.get(input.id)
		})
	}

	/** Its own bucket (`public-profile-online`) and its own, higher limit: polling is cheap and frequent. */
	@AllowAnonymous()
	@Implement(v1.publicProfile.online)
	async online(@Req() req: Request) {
		return implement(v1.publicProfile.online).handler(async ({ input }) => {
			await this.limit(req, "public-profile-online", env.PUBLIC_PROFILE_ONLINE_RATE_LIMIT_PER_IP)
			return this.service.online(input.id)
		})
	}
}
