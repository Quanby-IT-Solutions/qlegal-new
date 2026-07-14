import { Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"
import { HitpayModule } from "@/services/hitpay/hitpay.module"
import { LiveKitEgressService } from "@/services/livekit/livekit-egress.service"
import { LiveKitTokenService } from "@/services/livekit/livekit-token.service"

import { EventsModule } from "../events/events.module"
import { MessagesModule } from "../messages/messages.module"
import { CommissionHearingsController } from "./commission-hearings.controller"
import { CommissionHearingsService } from "./commission-hearings.service"

@Module({
	imports: [EventsModule, HitpayModule, MessagesModule],
	controllers: [CommissionHearingsController],
	providers: [
		CommissionHearingsService,
		LiveKitTokenService,
		LiveKitEgressService,
		emailAdapterProvider,
	],
	exports: [CommissionHearingsService],
})
export class CommissionHearingsModule {}
