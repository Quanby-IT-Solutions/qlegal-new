import { Module } from "@nestjs/common"

import { PublicSalesEventsController, SalesEventsController } from "./sales-events.controller"
import { SalesEventsService } from "./sales-events.service"

@Module({
	controllers: [SalesEventsController, PublicSalesEventsController],
	providers: [SalesEventsService],
	exports: [SalesEventsService],
})
export class SalesEventsModule {}
