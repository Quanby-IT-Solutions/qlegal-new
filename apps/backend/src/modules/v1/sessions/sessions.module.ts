import { forwardRef, Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"
import { FilesModule } from "../files/files.module"
import { NotarizedPdfDeliveryModule } from "@/services/email/notarized-pdf-delivery.module"
import { NotarizedPdfArchiveModule } from "@/services/notarized-pdf/notarized-pdf-archive.module"
import { HypervergeKycLogsService } from "@/services/hyperverge/hyperverge-kyc-logs.service"
import { HypervergeLivenessService } from "@/services/hyperverge/hyperverge-liveness.service"
import { LiveKitTokenService } from "@/services/livekit/livekit-token.service"

import { AppointmentsModule } from "../appointments/appointments.module"
import { EventsModule } from "../events/events.module"
import { LocationVerificationController } from "./location-verification.controller"
import { LocationVerificationService } from "./location-verification.service"
import { MeetingDocumentNotarizedController } from "./meeting-document-notarized.controller"
import { MeetingSignersService } from "./meeting-signers.service"
import { SessionLivenessService } from "./session-liveness.service"
import { SessionsController } from "./sessions.controller"
import { SessionsService } from "./sessions.service"

@Module({
	imports: [
		EventsModule,
		FilesModule,
		NotarizedPdfDeliveryModule,
		NotarizedPdfArchiveModule,
		forwardRef(() => AppointmentsModule),
	],
	controllers: [
		SessionsController,
		MeetingDocumentNotarizedController,
		LocationVerificationController,
	],
	providers: [
		SessionsService,
		SessionLivenessService,
		HypervergeLivenessService,
		HypervergeKycLogsService,
		MeetingSignersService,
		LiveKitTokenService,
		LocationVerificationService,
		emailAdapterProvider,
	],
	exports: [SessionsService, MeetingSignersService],
})
export class SessionsModule {}
