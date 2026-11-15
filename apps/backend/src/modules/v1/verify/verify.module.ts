import { Module } from "@nestjs/common"

import { DoconchainModule } from "@/services/doconchain/doconchain.module"
import { QsignDocumentAccessModule } from "@/modules/v1/qsign-document-access/qsign-document-access.module"

import { VerifyDocumentRateLimitGuard } from "./verify-document-rate-limit.guard"
import { VerifyEnpCommissionHttpController } from "./verify-enp-commission.http.controller"
import { VerifyEnpProfileHttpController } from "./verify-enp-profile.http.controller"
import { VerifyHttpController } from "./verify.http.controller"
import { VerifyService } from "./verify.service"

@Module({
	imports: [DoconchainModule, QsignDocumentAccessModule],
	controllers: [
		VerifyHttpController,
		VerifyEnpCommissionHttpController,
		VerifyEnpProfileHttpController,
	],
	providers: [VerifyService, VerifyDocumentRateLimitGuard],
})
export class VerifyModule {}
