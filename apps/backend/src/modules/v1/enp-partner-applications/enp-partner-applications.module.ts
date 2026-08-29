import { Module } from "@nestjs/common"

import { EnpPartnerApplicationsController } from "./enp-partner-applications.controller"
import { EnpPartnerApplicationsService } from "./enp-partner-applications.service"

@Module({
	controllers: [EnpPartnerApplicationsController],
	providers: [EnpPartnerApplicationsService],
})
export class EnpPartnerApplicationsModule {}
