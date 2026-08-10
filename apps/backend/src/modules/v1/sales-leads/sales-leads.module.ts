import { Module } from "@nestjs/common"

import { SalesLeadsController } from "./sales-leads.controller"
import { SalesLeadsService } from "./sales-leads.service"

@Module({
	controllers: [SalesLeadsController],
	providers: [SalesLeadsService],
})
export class SalesLeadsModule {}
