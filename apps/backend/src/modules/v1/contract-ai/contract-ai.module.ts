import { Module } from "@nestjs/common"

import { ContractAiController } from "./contract-ai.controller"
import { ContractAiService } from "./contract-ai.service"

@Module({
	controllers: [ContractAiController],
	providers: [ContractAiService],
})
export class ContractAiModule {}
