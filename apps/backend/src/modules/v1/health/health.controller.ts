import { Controller, Get, Res } from "@nestjs/common"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Response } from "express"

import { HealthService } from "./health.service"

/**
 * Health probes use plain Nest routes (not oRPC) so readiness can return HTTP 503
 * with a structured body. Contracts in `@repo/contracts` remain the schema source of truth.
 */
@Controller({ version: "1" })
export class HealthController {
	constructor(private readonly service: HealthService) {}

	@Get("health/live")
	@AllowAnonymous()
	live() {
		return this.service.liveness()
	}

	@Get("health/ready")
	@AllowAnonymous()
	async ready(@Res({ passthrough: true }) response: Response) {
		const result = await this.service.readiness()
		if (result.status !== "ok") {
			response.status(503)
		}
		return result
	}

	@Get("health")
	@AllowAnonymous()
	async check(@Res({ passthrough: true }) response: Response) {
		const result = await this.service.readiness()
		if (result.status !== "ok") {
			response.status(503)
		}
		return result
	}
}
