import { Module } from "@nestjs/common"

import { DoconchainModule } from "@/services/doconchain/doconchain.module"

import { VerifyEnpCommissionHttpController } from "./verify-enp-commission.http.controller"
import { VerifyHttpController } from "./verify.http.controller"
import { VerifyService } from "./verify.service"

@Module({
	imports: [DoconchainModule],
	controllers: [VerifyHttpController, VerifyEnpCommissionHttpController],
	providers: [VerifyService],
})
export class VerifyModule {}
