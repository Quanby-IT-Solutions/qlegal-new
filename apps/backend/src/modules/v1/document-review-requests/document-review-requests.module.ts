import { forwardRef, Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"
import { NotarizedPdfArchiveModule } from "@/services/notarized-pdf/notarized-pdf-archive.module"

import { ClientBillingModule } from "../client-billing/client-billing.module"
import { EnpDocumentTypesModule } from "../enp-document-types/enp-document-types.module"
import { EventsModule } from "../events/events.module"
import { FilesModule } from "../files/files.module"
import { GoogleCalendarModule } from "../google-calendar/google-calendar.module"
import { IenAttestationModule } from "../ien-attestation/ien-attestation.module"
import { MessagesModule } from "../messages/messages.module"
import { QuicksignModule } from "../quicksign/quicksign.module"
import { QuoteEinvoiceModule } from "../quote-einvoice/quote-einvoice.module"
import { QuoteExternalPaymentModule } from "../quote-external-payment/quote-external-payment.module"
import { QuotePaymongoModule } from "../quote-paymongo/quote-paymongo.module"
import { TokensModule } from "../tokens/tokens.module"
import { WalletModule } from "../wallet/wallet.module"
import { DocumentReviewOpenPoolRetentionCron } from "./document-review-open-pool-retention.cron"
import { DocumentReviewQuoteSendExpiryCron } from "./document-review-quote-send-expiry.cron"
import {
	DmsNotarizedResultsController,
	DocumentReviewRequestsController,
} from "./document-review-requests.controller"
import { DocumentReviewRequestsService } from "./document-review-requests.service"
import { SignerAccountSearchController } from "./signer-account-search.controller"
import { SignerAccountSearchService } from "./signer-account-search.service"

@Module({
	imports: [
		EventsModule,
		ClientBillingModule,
		GoogleCalendarModule,
		EnpDocumentTypesModule,
		FilesModule,
		forwardRef(() => IenAttestationModule),
		MessagesModule,
		NotarizedPdfArchiveModule,
		QuicksignModule,
		QuoteEinvoiceModule,
		QuoteExternalPaymentModule,
		QuotePaymongoModule,
		forwardRef(() => require("../sessions/sessions.module").SessionsModule),
		TokensModule,
		WalletModule,
	],
	controllers: [
		DocumentReviewRequestsController,
		DmsNotarizedResultsController,
		SignerAccountSearchController,
	],
	providers: [
		DocumentReviewRequestsService,
		SignerAccountSearchService,
		DocumentReviewQuoteSendExpiryCron,
		DocumentReviewOpenPoolRetentionCron,
		emailAdapterProvider,
	],
	exports: [DocumentReviewRequestsService],
})
export class DocumentReviewRequestsModule {}
