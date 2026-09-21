import { Controller, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"

import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import { v1 } from "@/config/api-versions.config"

import { ExternalApiService } from "./external-api.service"
import { IntegrationApiKeyGuard } from "./integration-api-key.guard"

@Controller()
@AllowAnonymous()
@UseGuards(IntegrationApiKeyGuard)
export class ExternalApiController {
	constructor(private readonly service: ExternalApiService) {}

	@Implement(v1.externalApi.listEnps)
	async listEnps() {
		return implement(v1.externalApi.listEnps).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.listEnps(input))
		})
	}

	@Implement(v1.externalApi.getEnp)
	async getEnp() {
		return implement(v1.externalApi.getEnp).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.getEnp(input))
		})
	}
}
