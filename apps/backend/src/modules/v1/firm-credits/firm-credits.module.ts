import { Module } from "@nestjs/common"

import { TlpeModule } from "@/services/tlpe/tlpe.module"

import { EventsModule } from "../events/events.module"
import { MessagesModule } from "../messages/messages.module"
import { FirmCreditsController } from "./firm-credits.controller"
import { FirmCreditsService } from "./firm-credits.service"

@Module({
	imports: [MessagesModule, TlpeModule, EventsModule],
	controllers: [FirmCreditsController],
	providers: [FirmCreditsService],
	exports: [FirmCreditsService],
})
export class FirmCreditsModule {}
