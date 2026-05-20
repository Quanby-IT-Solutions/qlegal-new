import { Module, forwardRef } from "@nestjs/common"

import { LiveKitTokenService } from "@/services/livekit/livekit-token.service"

import { AppointmentsModule } from "../appointments/appointments.module"
import { EventsModule } from "../events/events.module"
import { FilesModule } from "../files/files.module"

import { MeetingNotarizedPdfController } from "./meeting-notarized-pdf.controller"
import { HypervergeKycLogsService } from "@/services/hyperverge/hyperverge-kyc-logs.service"
import { HypervergeLivenessService } from "@/services/hyperverge/hyperverge-liveness.service"

import { SessionLivenessService } from "./session-liveness.service"
import { SessionsController } from "./sessions.controller"
import { SessionsService } from "./sessions.service"

@Module({
	imports: [EventsModule, FilesModule, forwardRef(() => AppointmentsModule)],
	controllers: [SessionsController, MeetingNotarizedPdfController],
	providers: [
		SessionsService,
		SessionLivenessService,
		HypervergeLivenessService,
		HypervergeKycLogsService,
		LiveKitTokenService,
	],
	exports: [SessionsService],
})
export class SessionsModule {}
