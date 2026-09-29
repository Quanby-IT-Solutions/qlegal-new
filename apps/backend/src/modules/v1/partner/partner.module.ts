import { Module } from "@nestjs/common"

import { IntegrationApiKeyGuard } from "@/modules/v1/external-api/integration-api-key.guard"
import { PartnerWebhooksModule } from "@/modules/v1/partner-webhooks/partner-webhooks.module"

import { PartnerIdentitySyncCron } from "./partner-identity-sync.cron"
import { PartnerConnectController, PartnerController } from "./partner.controller"
import { PartnerService } from "./partner.service"

@Module({
	imports: [PartnerWebhooksModule],
	controllers: [PartnerController, PartnerConnectController],
	providers: [PartnerService, PartnerIdentitySyncCron, IntegrationApiKeyGuard],
})
export class PartnerModule {}
