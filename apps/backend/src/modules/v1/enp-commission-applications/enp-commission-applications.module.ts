import { Module } from "@nestjs/common"

import { EnpCommissionApplicationsController } from "./enp-commission-applications.controller"
import { EnpCommissionApplicationsService } from "./enp-commission-applications.service"

@Module({
	controllers: [EnpCommissionApplicationsController],
	providers: [EnpCommissionApplicationsService],
	exports: [EnpCommissionApplicationsService],
})
export class EnpCommissionApplicationsModule {}
