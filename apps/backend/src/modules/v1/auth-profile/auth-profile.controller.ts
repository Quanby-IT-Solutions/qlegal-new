import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"

import { v1 } from "@/config/api-versions.config"

import { applyCommonScenario, applyDelay, getMockScenario } from "../mock-data/mock-scenario.util"

import { AuthProfileService } from "./auth-profile.service"

@Controller()
export class AuthProfileController {
	constructor(private readonly service: AuthProfileService) {}

	@Implement(v1.authProfile.me)
	async getMe(@Req() req: any) {
		return implement(v1.authProfile.me).handler(async () => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Profile")
			await applyDelay(scenario)
			return this.service.getProfile(this.service.getDefaultUserId())
		})
	}

	@Implement(v1.authProfile.update)
	async updateProfile(@Req() req: any) {
		return implement(v1.authProfile.update).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Profile")
			return this.service.updateProfile(this.service.getDefaultUserId(), input)
		})
	}

	@Implement(v1.authProfile.identityHistory)
	async identityHistory(@Req() req: any) {
		return implement(v1.authProfile.identityHistory).handler(async () => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Identity History")
			return this.service.getIdentityHistory(this.service.getDefaultUserId())
		})
	}
}
