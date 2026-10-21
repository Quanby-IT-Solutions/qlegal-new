import { Module } from "@nestjs/common"

import { DoconchainCreditUsageController } from "./doconchain-credit-usage.controller"
import { DoconchainCreditUsageService } from "./doconchain-credit-usage.service"

@Module({
	controllers: [DoconchainCreditUsageController],
	providers: [DoconchainCreditUsageService],
})
export class DoconchainCreditUsageModule {}
