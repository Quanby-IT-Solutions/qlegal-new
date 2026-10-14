import { Module } from "@nestjs/common"

import { SessionsModule } from "../sessions/sessions.module"
import { DoconchainWebhookController } from "./doconchain-webhook.controller"
import { DoconchainWebhookService } from "./doconchain-webhook.service"

@Module({
	imports: [SessionsModule],
	controllers: [DoconchainWebhookController],
	providers: [DoconchainWebhookService],
	exports: [DoconchainWebhookService],
})
export class DoconchainWebhooksModule {}
