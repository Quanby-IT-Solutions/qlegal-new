import { forwardRef, Module } from "@nestjs/common"

import { EventsModule } from "../events/events.module"
import { GoogleCalendarModule } from "../google-calendar/google-calendar.module"
import { PaymentsModule } from "../payments/payments.module"
import { QuoteEinvoiceModule } from "../quote-einvoice/quote-einvoice.module"
import { WalletController } from "./wallet.controller"
import { WalletService } from "./wallet.service"

@Module({
	imports: [
		EventsModule,
		GoogleCalendarModule,
		QuoteEinvoiceModule,
		forwardRef(() => PaymentsModule),
		forwardRef(
			() =>
				require("../document-review-requests/document-review-requests.module")
					.DocumentReviewRequestsModule
		),
	],
	controllers: [WalletController],
	providers: [WalletService],
	exports: [WalletService],
})
export class WalletModule {}
