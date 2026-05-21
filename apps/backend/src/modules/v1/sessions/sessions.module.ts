import { Module, forwardRef } from "@nestjs/common"

import { LiveKitTokenService } from "@/services/livekit/livekit-token.service"

import { AppointmentsModule } from "../appointments/appointments.module"
import { EventsModule } from "../events/events.module"

import { MeetingDocumentNotarizedController } from "./meeting-document-notarized.controller"
import { MeetingSignersService } from "./meeting-signers.service"
import { SessionsController } from "./sessions.controller"
import { SessionsService } from "./sessions.service"

@Module({
	imports: [EventsModule, forwardRef(() => AppointmentsModule)],
	controllers: [SessionsController, MeetingDocumentNotarizedController],
	providers: [SessionsService, MeetingSignersService, LiveKitTokenService],
	exports: [SessionsService, MeetingSignersService],
})
export class SessionsModule {}
