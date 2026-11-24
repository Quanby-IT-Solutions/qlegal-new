import { Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"

import { EventsModule } from "../events/events.module"
import { NotarioBillingWebhookController } from "./notario-billing-webhook.controller"
import { NotarioBillingController } from "./notario-billing.controller"
import { NotarioBillingService } from "./notario-billing.service"

@Module({
	imports: [EventsModule],
	controllers: [NotarioBillingWebhookController, NotarioBillingController],
	providers: [NotarioBillingService, emailAdapterProvider],
	exports: [NotarioBillingService],
})
export class NotarioBillingModule {}
