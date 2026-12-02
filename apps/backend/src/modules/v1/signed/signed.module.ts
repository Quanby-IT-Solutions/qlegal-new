import { Module } from "@nestjs/common"

import { NotarizedPdfDeliveryModule } from "@/services/email/notarized-pdf-delivery.module"
import { NotarizedPdfArchiveModule } from "@/services/notarized-pdf/notarized-pdf-archive.module"
import { TlpeModule } from "@/services/tlpe/tlpe.module"

import { DocumentReviewRequestsModule } from "../document-review-requests/document-review-requests.module"
import { EventsModule } from "../events/events.module"
import { FilesModule } from "../files/files.module"
import { QuoteEinvoiceModule } from "../quote-einvoice/quote-einvoice.module"
import { RegistryModule } from "../registry/registry.module"
import { CtcPaymentService } from "./ctc-payment.service"
import { SignedController } from "./signed.controller"
import { SignedService } from "./signed.service"

@Module({
	imports: [
		RegistryModule,
		TlpeModule,
		EventsModule,
		QuoteEinvoiceModule,
		NotarizedPdfDeliveryModule,
		NotarizedPdfArchiveModule,
		FilesModule,
		DocumentReviewRequestsModule,
	],
	controllers: [SignedController],
	providers: [SignedService, CtcPaymentService],
	exports: [CtcPaymentService],
})
export class SignedModule {}
