import { Module } from "@nestjs/common"

import { AppointmentsModule } from "../appointments/appointments.module"
import { EventsModule } from "../events/events.module"
import { SecretaryController } from "./secretary.controller"
import { SecretaryService } from "./secretary.service"

@Module({
	imports: [EventsModule, AppointmentsModule],
	controllers: [SecretaryController],
	providers: [SecretaryService],
})
export class SecretaryModule {}
