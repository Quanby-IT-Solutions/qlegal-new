import { Module } from "@nestjs/common"

import { PARTNER_WEBHOOK_SINK } from "./partner-webhook-sink"
import { PartnerWebhooksCron } from "./partner-webhooks.cron"
import { PartnerWebhooksService } from "./partner-webhooks.service"

@Module({
	providers: [
		PartnerWebhooksService,
		PartnerWebhooksCron,
		{ provide: PARTNER_WEBHOOK_SINK, useExisting: PartnerWebhooksService },
	],
	exports: [PartnerWebhooksService, PARTNER_WEBHOOK_SINK],
})
export class PartnerWebhooksModule {}
