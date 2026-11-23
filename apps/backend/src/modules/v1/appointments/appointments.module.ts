import { forwardRef, Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"
import { NotarizedPdfDeliveryModule } from "@/services/email/notarized-pdf-delivery.module"
import { TlpeModule } from "@/services/tlpe/tlpe.module"
import { VisaSrcModule } from "@/services/visa-src/visa-src.module"

import { ClientBillingModule } from "../client-billing/client-billing.module"
import { EnpDocumentTypesModule } from "../enp-document-types/enp-document-types.module"
import { EventsModule } from "../events/events.module"
import { FilesModule } from "../files/files.module"
import { GoogleCalendarModule } from "../google-calendar/google-calendar.module"
import { MessagesModule } from "../messages/messages.module"
import { PaymentsModule } from "../payments/payments.module"
import { QuoteEinvoiceModule } from "../quote-einvoice/quote-einvoice.module"
import { QuoteExternalPaymentModule } from "../quote-external-payment/quote-external-payment.module"
import { QuotePaymongoModule } from "../quote-paymongo/quote-paymongo.module"
import { RegistryModule } from "../registry/registry.module"
import { TokensModule } from "../tokens/tokens.module"
import { WalletModule } from "../wallet/wallet.module"
import { AppointmentsCanStartCron } from "./appointments-can-start.cron"
import { AppointmentsSessionLimitsCron } from "./appointments-session-limits.cron"
import { AppointmentsController } from "./appointments.controller"
import { AppointmentsService } from "./appointments.service"
import { MeetingDocumentsController } from "./meeting-documents.controller"
import { QuoteExpiryCron } from "./quote-expiry.cron"
import { RecordingAccessExtensionService } from "./recording-access-extension.service"

@Module({
	imports: [
		EventsModule,
		ClientBillingModule,
		forwardRef(() => require("../ien-attestation/ien-attestation.module").IenAttestationModule),
		EnpDocumentTypesModule,
		FilesModule,
		GoogleCalendarModule,
		MessagesModule,
		TlpeModule,
		VisaSrcModule,
		PaymentsModule,
		QuoteEinvoiceModule,
		QuoteExternalPaymentModule,
		QuotePaymongoModule,
		forwardRef(() => RegistryModule),
		WalletModule,
		TokensModule,
		NotarizedPdfDeliveryModule,
		forwardRef(() => require("../sessions/sessions.module").SessionsModule),
		forwardRef(
			() =>
				require("../document-review-requests/document-review-requests.module")
					.DocumentReviewRequestsModule
		),
	],
	controllers: [AppointmentsController, MeetingDocumentsController],
	providers: [
		AppointmentsService,
		RecordingAccessExtensionService,
		AppointmentsCanStartCron,
		AppointmentsSessionLimitsCron,
		QuoteExpiryCron,
		emailAdapterProvider,
	],
	exports: [AppointmentsService, RecordingAccessExtensionService],
})
export class AppointmentsModule {}
