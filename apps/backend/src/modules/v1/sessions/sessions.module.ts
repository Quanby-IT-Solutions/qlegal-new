import { forwardRef, Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"
import { NotarizedPdfDeliveryModule } from "@/services/email/notarized-pdf-delivery.module"
import { HypervergeKycLogsService } from "@/services/hyperverge/hyperverge-kyc-logs.service"
import { HypervergeLivenessService } from "@/services/hyperverge/hyperverge-liveness.service"
import { LiveKitTokenService } from "@/services/livekit/livekit-token.service"
import { NotarizedPdfArchiveModule } from "@/services/notarized-pdf/notarized-pdf-archive.module"
import { ContentFilterModule } from "@/common/content-filter/content-filter.module"

import { EventsModule } from "../events/events.module"
import { FilesModule } from "../files/files.module"
import { RegistryModule } from "../registry/registry.module"
import { LocationVerificationController } from "./location-verification.controller"
import { LocationVerificationService } from "./location-verification.service"
import { MeetingDocumentNotarizedController } from "./meeting-document-notarized.controller"
import { MeetingEnbSigningService } from "./meeting-enb-signing.service"
import { MeetingSignersService } from "./meeting-signers.service"
import { SessionLivenessService } from "./session-liveness.service"
import { SessionPresenceController } from "./session-presence.controller"
import { SessionPresenceService } from "./session-presence.service"
import { SessionsController } from "./sessions.controller"
import { SessionsService } from "./sessions.service"

@Module({
	imports: [
		EventsModule,
		ContentFilterModule,
		FilesModule,
		forwardRef(
			() =>
				// eslint-disable-next-line @typescript-eslint/no-require-imports
				require("../ien-attestation/ien-attestation.module").IenAttestationModule
		),
		NotarizedPdfDeliveryModule,
		NotarizedPdfArchiveModule,
		forwardRef(
			() =>
				// eslint-disable-next-line @typescript-eslint/no-require-imports
				require("../appointments/appointments.module").AppointmentsModule
		),
		forwardRef(
			() =>
				// eslint-disable-next-line @typescript-eslint/no-require-imports
				require("../quicksign/quicksign.module").QuicksignModule
		),
		RegistryModule,
	],
	controllers: [
		SessionsController,
		MeetingDocumentNotarizedController,
		LocationVerificationController,
		SessionPresenceController,
	],
	providers: [
		SessionsService,
		SessionLivenessService,
		SessionPresenceService,
		HypervergeLivenessService,
		HypervergeKycLogsService,
		MeetingSignersService,
		MeetingEnbSigningService,
		LiveKitTokenService,
		LocationVerificationService,
		emailAdapterProvider,
	],
	exports: [SessionsService, MeetingSignersService],
})
export class SessionsModule {}
