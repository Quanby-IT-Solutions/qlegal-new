import { Module } from "@nestjs/common"

import { ContractCopilotRateLimitService } from "./contract-copilot-rate-limit.service"
import { ContractCopilotController } from "./contract-copilot.controller"
import { ContractCopilotStreamController } from "./contract-copilot-stream.controller"
import { ContractCopilotService } from "./contract-copilot.service"
import { ContractCopilotOpenAiClient } from "./openai.client"

@Module({
	controllers: [ContractCopilotController, ContractCopilotStreamController],
	providers: [ContractCopilotService, ContractCopilotOpenAiClient, ContractCopilotRateLimitService],
})
export class ContractCopilotModule {}
