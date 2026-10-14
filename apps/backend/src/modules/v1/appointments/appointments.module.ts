import { forwardRef, Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"
import { NotarizedPdfDeliveryModule } from "@/services/email/notarized-pdf-delivery.module"
import { LiveKitTokenService } from "@/services/livekit/livekit-token.service"
import { TlpeModule } from "@/services/tlpe/tlpe.module"
import { VisaSrcModule } from "@/services/visa-src/visa-src.module"

import { EnpDocumentTypesModule } from "../enp-document-types/enp-document-types.module"
import { EventsModule } from "../events/events.module"
import { FilesModule } from "../files/files.module"
import { GoogleCalendarModule } from "../google-calendar/google-calendar.module"
import { MessagesModule } from "../messages/messages.module"
import { PaymentsModule } from "../payments/payments.module"
import { QuoteEinvoiceModule } from "../quote-einvoice/quote-einvoice.module"
import { QuoteExternalPaymentModule } from "../quote-external-payment/quote-external-payment.module"
import { RegistryModule } from "../registry/registry.module"
import { TokensModule } from "../tokens/tokens.module"
import { WalletModule } from "../wallet/wallet.module"
import { AppointmentsAbandonedSessionsCron } from "./appointments-abandoned-sessions.cron"
import { AppointmentsCanStartCron } from "./appointments-can-start.cron"
import { AppointmentsController } from "./appointments.controller"
import { AppointmentsService } from "./appointments.service"
import { MeetingDocumentsController } from "./meeting-documents.controller"

@Module({
	imports: [
		EventsModule,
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
		AppointmentsCanStartCron,
		AppointmentsAbandonedSessionsCron,
		LiveKitTokenService,
		emailAdapterProvider,
	],
	exports: [AppointmentsService],
})
export class AppointmentsModule {}
