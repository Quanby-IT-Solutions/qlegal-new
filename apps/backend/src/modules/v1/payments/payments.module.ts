import { forwardRef, Module } from "@nestjs/common"

import { HitpayModule } from "@/services/hitpay/hitpay.module"
import { TlpeModule } from "@/services/tlpe/tlpe.module"
import { VisaSrcModule } from "@/services/visa-src/visa-src.module"

import { EventsModule } from "../events/events.module"
import { TokensModule } from "../tokens/tokens.module"
import { WalletModule } from "../wallet/wallet.module"
import { PaymentHitpayWebhookController } from "./payment-hitpay-webhook.controller"
import { PaymentHitpayWebhookService } from "./payment-hitpay-webhook.service"
import { PaymentIntentReaperCron } from "./payment-intent-reaper.cron"
import { PaymentIntentSettlementCron } from "./payment-intent-settlement.cron"
import { PaymentRefundSyncCron } from "./payment-refund-sync.cron"
import { PaymentRefundService } from "./payment-refund.service"
import { PaymentTlpeWebhookController } from "./payment-tlpe-webhook.controller"
import { PaymentTlpeWebhookService } from "./payment-tlpe-webhook.service"
import { PaymentWebhookController } from "./payment-webhook.controller"
import { PaymentWebhookService } from "./payment-webhook.service"
import { PaymentsController } from "./payments.controller"
import { PaymentsService } from "./payments.service"

@Module({
	imports: [
		HitpayModule,
		TlpeModule,
		VisaSrcModule,
		EventsModule,
		forwardRef(() => WalletModule),
		forwardRef(() => TokensModule),
	],
	controllers: [
		PaymentsController,
		PaymentWebhookController,
		PaymentHitpayWebhookController,
		PaymentTlpeWebhookController,
	],
	providers: [
		PaymentsService,
		PaymentRefundService,
		PaymentWebhookService,
		PaymentHitpayWebhookService,
		PaymentTlpeWebhookService,
		PaymentIntentReaperCron,
		PaymentIntentSettlementCron,
		PaymentRefundSyncCron,
	],
	exports: [PaymentsService, PaymentRefundService],
})
export class PaymentsModule {}
