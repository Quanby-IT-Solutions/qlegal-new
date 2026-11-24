import { Module } from "@nestjs/common"

import { AppointmentsModule } from "../appointments/appointments.module"
import { EventsModule } from "../events/events.module"
import { TokensModule } from "../tokens/tokens.module"
import { StaffConsultationsController } from "./staff-consultations.controller"
import { StaffConsultationsService } from "./staff-consultations.service"

@Module({
	imports: [AppointmentsModule, TokensModule, EventsModule],
	controllers: [StaffConsultationsController],
	providers: [StaffConsultationsService],
	exports: [StaffConsultationsService],
})
export class StaffConsultationsModule {}