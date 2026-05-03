import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"
import type { Request } from "express"

import { getClientIp } from "@/common/http/client-ip"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import { v1 } from "@/config/api-versions.config"
import { env } from "@/config/env.config"

import { applyCommonScenario, getMockScenario } from "../mock-data/mock-scenario.util"

import { VerifyService } from "./verify.service"

@Controller()
export class VerifyController {
	constructor(
		private readonly service: VerifyService,
		private readonly rateLimit: SlidingWindowRateLimitService
	) {}

	@Implement(v1.verify.document)
	async verifyDocument(@Req() req: Request) {
		return implement(v1.verify.document).handler(async ({ input }) => {
			this.rateLimit.check(`verify-document:${getClientIp(req)}`, {
				limit: env.VERIFY_DOCUMENT_RATE_LIMIT_PER_IP,
				windowMs: 60_000,
				message: "Too many verification requests from this address. Try again in a minute.",
			})
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Document Verification")
			return this.service.verifyDocument(input)
		})
	}
}
