import { Module } from "@nestjs/common"

import { HitpayModule } from "@/services/hitpay/hitpay.module"

import { EventsModule } from "../events/events.module"
import { PaymentHitpayWebhookController } from "./payment-hitpay-webhook.controller"
import { PaymentHitpayWebhookService } from "./payment-hitpay-webhook.service"
import { PaymentIntentReaperCron } from "./payment-intent-reaper.cron"
import { PaymentWebhookController } from "./payment-webhook.controller"
import { PaymentWebhookService } from "./payment-webhook.service"
import { PaymentsController } from "./payments.controller"
import { PaymentsService } from "./payments.service"

@Module({
	imports: [HitpayModule, EventsModule],
	controllers: [PaymentsController, PaymentWebhookController, PaymentHitpayWebhookController],
	providers: [
		PaymentsService,
		PaymentWebhookService,
		PaymentHitpayWebhookService,
		PaymentIntentReaperCron,
	],
	exports: [PaymentsService],
})
export class PaymentsModule {}
