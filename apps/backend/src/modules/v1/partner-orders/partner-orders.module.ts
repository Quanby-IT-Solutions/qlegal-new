import { Module } from "@nestjs/common"

import { PartnerOrdersController } from "./partner-orders.controller"
import { PartnerOrdersService } from "./partner-orders.service"

@Module({
	controllers: [PartnerOrdersController],
	providers: [PartnerOrdersService],
})
export class PartnerOrdersModule {}
