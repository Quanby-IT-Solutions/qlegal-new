import { Module } from "@nestjs/common"

import { AppointmentsModule } from "../appointments/appointments.module"
import { DocumentReviewRequestsModule } from "../document-review-requests/document-review-requests.module"
import { EventsModule } from "../events/events.module"
import { SecretaryController } from "./secretary.controller"
import { SecretaryService } from "./secretary.service"

@Module({
	imports: [EventsModule, AppointmentsModule, DocumentReviewRequestsModule],
	controllers: [SecretaryController],
	providers: [SecretaryService],
})
export class SecretaryModule {}
