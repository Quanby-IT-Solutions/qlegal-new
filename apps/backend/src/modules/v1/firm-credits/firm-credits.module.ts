import { Module } from "@nestjs/common"

import { FirmCreditsController } from "./firm-credits.controller"
import { FirmCreditsService } from "./firm-credits.service"

@Module({
	controllers: [FirmCreditsController],
	providers: [FirmCreditsService],
	exports: [FirmCreditsService],
})
export class FirmCreditsModule {}
