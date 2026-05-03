import { Module } from "@nestjs/common"

import { PaymentWebhookController } from "./payment-webhook.controller"
import { PaymentWebhookService } from "./payment-webhook.service"
import { PaymentsController } from "./payments.controller"
import { PaymentsService } from "./payments.service"

@Module({
	controllers: [PaymentsController, PaymentWebhookController],
	providers: [PaymentsService, PaymentWebhookService],
	exports: [PaymentsService],
})
export class PaymentsModule {}
