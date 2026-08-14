import { Module } from "@nestjs/common"

import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"

import {
	TicketingFilesController,
	TicketingUploadCleanupInterceptor,
} from "./ticketing-files.controller"
import { TicketingController } from "./ticketing.controller"
import { TicketingService } from "./ticketing.service"

@Module({
	controllers: [TicketingController, TicketingFilesController],
	providers: [TicketingService, TicketingUploadCleanupInterceptor, QlegalSessionGuard],
})
export class TicketingModule {}
