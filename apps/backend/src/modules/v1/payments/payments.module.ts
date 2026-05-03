import { Module } from "@nestjs/common"

import { PaymentIntentReaperCron } from "./payment-intent-reaper.cron"
import { PaymentWebhookController } from "./payment-webhook.controller"
import { PaymentWebhookService } from "./payment-webhook.service"
import { PaymentsController } from "./payments.controller"
import { PaymentsService } from "./payments.service"

@Module({
	controllers: [PaymentsController, PaymentWebhookController],
	providers: [PaymentsService, PaymentWebhookService, PaymentIntentReaperCron],
	exports: [PaymentsService],
})
export class PaymentsModule {}
