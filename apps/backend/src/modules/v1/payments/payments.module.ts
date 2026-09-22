import { forwardRef, Module } from "@nestjs/common"

import { TlpeModule } from "@/services/tlpe/tlpe.module"
import { VisaSrcModule } from "@/services/visa-src/visa-src.module"

import { EventsModule } from "../events/events.module"
import { GoogleCalendarModule } from "../google-calendar/google-calendar.module"
import { SubOrgTokensModule } from "../sub-org-tokens/sub-org-tokens.module"
import { TokensModule } from "../tokens/tokens.module"
import { WalletModule } from "../wallet/wallet.module"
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
		TlpeModule,
		VisaSrcModule,
		EventsModule,
		GoogleCalendarModule,
		forwardRef(() => WalletModule),
		forwardRef(() => TokensModule),
		forwardRef(() => SubOrgTokensModule),
		forwardRef(
			() =>
				require("../document-review-requests/document-review-requests.module")
					.DocumentReviewRequestsModule
		),
	],
	controllers: [PaymentsController, PaymentWebhookController, PaymentTlpeWebhookController],
	providers: [
		PaymentsService,
		PaymentRefundService,
		PaymentWebhookService,
		PaymentTlpeWebhookService,
		PaymentIntentReaperCron,
		PaymentIntentSettlementCron,
		PaymentRefundSyncCron,
	],
	exports: [PaymentsService, PaymentRefundService],
})
export class PaymentsModule {}
