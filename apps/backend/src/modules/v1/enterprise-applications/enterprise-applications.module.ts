import { Module } from "@nestjs/common"

import { RateLimitModule } from "@/common/rate-limit/rate-limit.module"

import {
	EnterpriseApplicationsController,
	EnterpriseApplicationsDocumentDownloadController,
	EnterpriseApplicationsUploadController,
} from "./enterprise-applications.controller"
import { EnterpriseApplicationsService } from "./enterprise-applications.service"

@Module({
	imports: [RateLimitModule],
	controllers: [
		EnterpriseApplicationsController,
		EnterpriseApplicationsUploadController,
		EnterpriseApplicationsDocumentDownloadController,
	],
	providers: [EnterpriseApplicationsService],
	exports: [EnterpriseApplicationsService],
})
export class EnterpriseApplicationsModule {}
