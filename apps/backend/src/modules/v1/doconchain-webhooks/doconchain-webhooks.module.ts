import { Module } from "@nestjs/common"

import { DoconchainWebhooksController } from "./doconchain-webhooks.controller"
import { DoconchainWebhooksService } from "./doconchain-webhooks.service"

@Module({
	controllers: [DoconchainWebhooksController],
	providers: [DoconchainWebhooksService],
	exports: [DoconchainWebhooksService],
})
export class DoconchainWebhooksModule {}
