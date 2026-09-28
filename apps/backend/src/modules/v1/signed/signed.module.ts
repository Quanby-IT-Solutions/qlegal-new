import { Module } from "@nestjs/common"

import { NotarizedPdfDeliveryModule } from "@/services/email/notarized-pdf-delivery.module"
import { TlpeModule } from "@/services/tlpe/tlpe.module"

import { EventsModule } from "../events/events.module"
import { QuoteEinvoiceModule } from "../quote-einvoice/quote-einvoice.module"
import { RegistryModule } from "../registry/registry.module"
import { WalletModule } from "../wallet/wallet.module"
import { CtcPaymentService } from "./ctc-payment.service"
import { SignedController } from "./signed.controller"
import { SignedService } from "./signed.service"

@Module({
	imports: [
		RegistryModule,
		TlpeModule,
		EventsModule,
		WalletModule,
		QuoteEinvoiceModule,
		NotarizedPdfDeliveryModule,
	],
	controllers: [SignedController],
	providers: [SignedService, CtcPaymentService],
	exports: [CtcPaymentService],
})
export class SignedModule {}
