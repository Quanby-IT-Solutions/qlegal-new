import { Module, forwardRef } from "@nestjs/common"

import { LiveKitTokenService } from "@/services/livekit/livekit-token.service"

import { AppointmentsModule } from "../appointments/appointments.module"
import { EventsModule } from "../events/events.module"

import { SessionsController } from "./sessions.controller"
import { SessionsService } from "./sessions.service"

@Module({
	imports: [EventsModule, forwardRef(() => AppointmentsModule)],
	controllers: [SessionsController],
	providers: [SessionsService, LiveKitTokenService],
	exports: [SessionsService],
})
export class SessionsModule {}
