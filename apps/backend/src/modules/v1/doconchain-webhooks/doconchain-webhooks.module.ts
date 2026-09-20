import { Module } from "@nestjs/common"

import { DoconchainWebhookController } from "./doconchain-webhook.controller"
import { DoconchainWebhookService } from "./doconchain-webhook.service"

@Module({
	controllers: [DoconchainWebhookController],
	providers: [DoconchainWebhookService],
	exports: [DoconchainWebhookService],
})
export class DoconchainWebhooksModule {}
