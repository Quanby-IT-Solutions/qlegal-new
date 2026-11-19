import { Controller, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"

import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import { v1 } from "@/config/api-versions.config"

import { ExternalApiService } from "./external-api.service"
import { IntegrationApiKeyGuard, RequireIntegrationScope } from "./integration-api-key.guard"
import { INTEGRATION_BILLING_READ_SCOPE } from "./lib/integration-api-key"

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

	@Implement(v1.externalApi.listEnterpriseClients)
	@RequireIntegrationScope(INTEGRATION_BILLING_READ_SCOPE)
	async listEnterpriseClients() {
		return implement(v1.externalApi.listEnterpriseClients).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.listEnterpriseClients(input))
		})
	}

	@Implement(v1.externalApi.getEnterpriseClient)
	@RequireIntegrationScope(INTEGRATION_BILLING_READ_SCOPE)
	async getEnterpriseClient() {
		return implement(v1.externalApi.getEnterpriseClient).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.getEnterpriseClient(input))
		})
	}

	@Implement(v1.externalApi.listQreditUsage)
	@RequireIntegrationScope(INTEGRATION_BILLING_READ_SCOPE)
	async listQreditUsage() {
		return implement(v1.externalApi.listQreditUsage).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.listQreditUsage(input))
		})
	}

	@Implement(v1.externalApi.getQreditUsageSummary)
	@RequireIntegrationScope(INTEGRATION_BILLING_READ_SCOPE)
	async getQreditUsageSummary() {
		return implement(v1.externalApi.getQreditUsageSummary).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.getQreditUsageSummary(input))
		})
	}

	@Implement(v1.externalApi.listEnpTaxStatus)
	@RequireIntegrationScope(INTEGRATION_BILLING_READ_SCOPE)
	async listEnpTaxStatus() {
		return implement(v1.externalApi.listEnpTaxStatus).handler(async ({ input }) => {
			return runOrpcHandler(() => this.service.listEnpTaxStatus(input))
		})
	}
}
