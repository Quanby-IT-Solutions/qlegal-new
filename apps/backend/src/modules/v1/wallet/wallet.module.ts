import { forwardRef, Module } from "@nestjs/common"

import { EventsModule } from "../events/events.module"
import { GoogleCalendarModule } from "../google-calendar/google-calendar.module"
import { PaymentsModule } from "../payments/payments.module"
import { TlpeModule } from "@/services/tlpe/tlpe.module"
import { WalletController } from "./wallet.controller"
import { WalletService } from "./wallet.service"
import { WalletTopUpService } from "./wallet-topup.service"

@Module({
	imports: [
		EventsModule,
		GoogleCalendarModule,
		TlpeModule,
		forwardRef(() => PaymentsModule),
		forwardRef(
			() =>
				require("../document-review-requests/document-review-requests.module")
					.DocumentReviewRequestsModule
		),
	],
	controllers: [WalletController],
	providers: [WalletService, WalletTopUpService],
	exports: [WalletService, WalletTopUpService],
})
export class WalletModule {}
