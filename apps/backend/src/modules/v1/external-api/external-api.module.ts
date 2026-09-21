import { Module } from "@nestjs/common"

import { ExternalApiController } from "./external-api.controller"
import { ExternalApiService } from "./external-api.service"
import { IntegrationApiKeyGuard } from "./integration-api-key.guard"

@Module({
	controllers: [ExternalApiController],
	providers: [ExternalApiService, IntegrationApiKeyGuard],
	exports: [ExternalApiService],
})
export class ExternalApiModule {}
