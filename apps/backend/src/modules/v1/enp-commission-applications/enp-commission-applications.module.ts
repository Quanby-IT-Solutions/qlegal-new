import { forwardRef, Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"

import { CommissionHearingsModule } from "../commission-hearings/commission-hearings.module"
import { EventsModule } from "../events/events.module"
import { IenAttestationModule } from "../ien-attestation/ien-attestation.module"
import { MessagesModule } from "../messages/messages.module"
import { EnpCommissionApplicationsController } from "./enp-commission-applications.controller"
import { EnpCommissionApplicationsService } from "./enp-commission-applications.service"

@Module({
	imports: [
		CommissionHearingsModule,
		EventsModule,
		forwardRef(() => IenAttestationModule),
		MessagesModule,
	],
	controllers: [EnpCommissionApplicationsController],
	providers: [EnpCommissionApplicationsService, emailAdapterProvider],
	exports: [EnpCommissionApplicationsService],
})
export class EnpCommissionApplicationsModule {}
