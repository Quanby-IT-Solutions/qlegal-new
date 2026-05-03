import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"

import { v1 } from "@/config/api-versions.config"

import { applyCommonScenario, getMockScenario } from "../mock-data/mock-scenario.util"

import { OnboardingService } from "./onboarding.service"

@Controller()
export class OnboardingController {
	constructor(private readonly service: OnboardingService) {}

	@Implement(v1.onboarding.progress)
	async getProgress(@Req() req: any) {
		return implement(v1.onboarding.progress).handler(async () => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Onboarding")
			return this.service.getProgress()
		})
	}

	@Implement(v1.onboarding.submitStep)
	async submitStep(@Req() req: any) {
		return implement(v1.onboarding.submitStep).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Onboarding Step")
			return this.service.submitStep(input.step, input.data as Record<string, unknown>)
		})
	}
}
