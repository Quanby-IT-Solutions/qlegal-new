import { Module, forwardRef } from "@nestjs/common"

import { LiveKitTokenService } from "@/services/livekit/livekit-token.service"

import { AppointmentsModule } from "../appointments/appointments.module"
import { EventsModule } from "../events/events.module"
import { FilesModule } from "../files/files.module"

import { MeetingNotarizedPdfController } from "./meeting-notarized-pdf.controller"
import { SessionsController } from "./sessions.controller"
import { SessionsService } from "./sessions.service"

@Module({
	imports: [EventsModule, FilesModule, forwardRef(() => AppointmentsModule)],
	controllers: [SessionsController, MeetingNotarizedPdfController],
	providers: [SessionsService, LiveKitTokenService],
	exports: [SessionsService],
})
export class SessionsModule {}
