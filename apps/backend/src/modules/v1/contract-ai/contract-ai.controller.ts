import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"

import { v1 } from "@/config/api-versions.config"

import { applyCommonScenario, applyDelay, getMockScenario } from "../mock-data/mock-scenario.util"

import { ContractAiService } from "./contract-ai.service"

@Controller()
export class ContractAiController {
	constructor(private readonly service: ContractAiService) {}

	@Implement(v1.contractAi.generate)
	async generate(@Req() req: any) {
		return implement(v1.contractAi.generate).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "AI Generation")
			await applyDelay(scenario, 2000)
			return this.service.generate(input)
		})
	}

	@Implement(v1.contractAi.analyze)
	async analyze(@Req() req: any) {
		return implement(v1.contractAi.analyze).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "AI Analysis")
			await applyDelay(scenario, 2000)
			return this.service.analyze(input)
		})
	}

	@Implement(v1.contractAi.chat)
	async chat(@Req() req: any) {
		return implement(v1.contractAi.chat).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "AI Chat")
			await applyDelay(scenario, 1000)
			return this.service.chat(input)
		})
	}
}
