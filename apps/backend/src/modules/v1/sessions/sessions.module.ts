import { forwardRef, Module } from "@nestjs/common"

import { AdobeSignWebhookController } from "@/services/adobe-sign/adobe-sign-webhook.controller"
import { emailAdapterProvider } from "@/services/email/email-adapter.provider"
import { NotarizedPdfDeliveryModule } from "@/services/email/notarized-pdf-delivery.module"
import { HypervergeKycLogsService } from "@/services/hyperverge/hyperverge-kyc-logs.service"
import { HypervergeLivenessService } from "@/services/hyperverge/hyperverge-liveness.service"
import { LiveKitEgressService } from "@/services/livekit/livekit-egress.service"
import { LiveKitTokenService } from "@/services/livekit/livekit-token.service"
import { NotarizedPdfArchiveModule } from "@/services/notarized-pdf/notarized-pdf-archive.module"
import { ContentFilterModule } from "@/common/content-filter/content-filter.module"

import { EventsModule } from "../events/events.module"
import { FilesModule } from "../files/files.module"
import { LivekitUsageModule } from "../livekit-usage/livekit-usage.module"
import { RegistryModule } from "../registry/registry.module"
import { TokensModule } from "../tokens/tokens.module"
import { HybridSignerSetupService } from "./hybrid-signer-setup.service"
import { LocationVerificationController } from "./location-verification.controller"
import { LocationVerificationService } from "./location-verification.service"
import { MeetingDocumentNotarizedController } from "./meeting-document-notarized.controller"
import { MeetingEnbSigningService } from "./meeting-enb-signing.service"
import { MeetingSignersService } from "./meeting-signers.service"
import { SessionLivenessService } from "./session-liveness.service"
import { SessionPresenceController } from "./session-presence.controller"
import { SessionPresenceService } from "./session-presence.service"
import { SessionSignerQueueService } from "./session-signer-queue.service"
import { SessionsController } from "./sessions.controller"
import { SessionsService } from "./sessions.service"

@Module({
	imports: [
		EventsModule,
		ContentFilterModule,
		FilesModule,
		forwardRef(() => require("../ien-attestation/ien-attestation.module").IenAttestationModule),
		NotarizedPdfDeliveryModule,
		NotarizedPdfArchiveModule,
		forwardRef(() => require("../appointments/appointments.module").AppointmentsModule),
		forwardRef(() => require("../quicksign/quicksign.module").QuicksignModule),
		forwardRef(() => require("../messages/messages.module").MessagesModule),
		RegistryModule,
		LivekitUsageModule,
		TokensModule,
	],
	controllers: [
		SessionsController,
		MeetingDocumentNotarizedController,
		LocationVerificationController,
		SessionPresenceController,
		AdobeSignWebhookController,
	],
	providers: [
		SessionsService,
		HybridSignerSetupService,
		SessionLivenessService,
		SessionPresenceService,
		SessionSignerQueueService,
		HypervergeLivenessService,
		HypervergeKycLogsService,
		MeetingSignersService,
		MeetingEnbSigningService,
		LiveKitTokenService,
		LiveKitEgressService,
		LocationVerificationService,
		emailAdapterProvider,
	],
	exports: [
		SessionsService,
		HybridSignerSetupService,
		MeetingSignersService,
		MeetingEnbSigningService,
		SessionSignerQueueService,
	],
})
export class SessionsModule {}
