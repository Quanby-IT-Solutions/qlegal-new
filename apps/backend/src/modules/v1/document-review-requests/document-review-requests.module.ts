import { forwardRef, Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"
import { TlpeModule } from "@/services/tlpe/tlpe.module"

import { EnpDocumentTypesModule } from "../enp-document-types/enp-document-types.module"
import { EventsModule } from "../events/events.module"
import { FilesModule } from "../files/files.module"
import { GoogleCalendarModule } from "../google-calendar/google-calendar.module"
import { IenAttestationModule } from "../ien-attestation/ien-attestation.module"
import { QuicksignModule } from "../quicksign/quicksign.module"
import { QuoteEinvoiceModule } from "../quote-einvoice/quote-einvoice.module"
import { TokensModule } from "../tokens/tokens.module"
import { WalletModule } from "../wallet/wallet.module"
import { DocumentReviewRequestsController } from "./document-review-requests.controller"
import { DocumentReviewRequestsService } from "./document-review-requests.service"
import { DocumentUploadLimitPaymentService } from "./document-upload-limit-payment.service"

@Module({
	imports: [
		EventsModule,
		GoogleCalendarModule,
		EnpDocumentTypesModule,
		FilesModule,
		forwardRef(() => IenAttestationModule),
		QuicksignModule,
		QuoteEinvoiceModule,
		TokensModule,
		WalletModule,
	],
	controllers: [DocumentReviewRequestsController],
	providers: [
		DocumentReviewRequestsService,
		DocumentUploadLimitPaymentService,
		emailAdapterProvider,
	],
	exports: [DocumentReviewRequestsService, DocumentUploadLimitPaymentService],
})
export class DocumentReviewRequestsModule {}
