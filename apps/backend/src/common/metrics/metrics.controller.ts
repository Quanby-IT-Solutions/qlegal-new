import { Controller, Get, Header, Res } from "@nestjs/common"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Response } from "express"

import { MetricsService } from "./metrics.service"

@Controller({ path: "metrics", version: "1" })
export class MetricsController {
	constructor(private readonly metrics: MetricsService) {}

	@Get()
	@AllowAnonymous()
	@Header("Cache-Control", "no-store")
	async scrape(@Res() response: Response): Promise<void> {
		const body = await this.metrics.renderPrometheus()
		response.status(200).type(this.metrics.contentType()).send(body)
	}
}
