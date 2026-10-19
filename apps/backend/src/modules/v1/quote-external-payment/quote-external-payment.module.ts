import { Module } from "@nestjs/common"

import { QuoteEinvoiceModule } from "../quote-einvoice/quote-einvoice.module"
import { QuoteExternalPaymentService } from "./quote-external-payment.service"

/** Direct-to-ENP quote payments (GCash, Maya, bank transfer) with client proof + ENP confirm. */
@Module({
	imports: [QuoteEinvoiceModule],
	providers: [QuoteExternalPaymentService],
	exports: [QuoteExternalPaymentService],
})
export class QuoteExternalPaymentModule {}
