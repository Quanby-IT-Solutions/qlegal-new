import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"

import { v1 } from "@/config/api-versions.config"

import { applyCommonScenario, getMockScenario } from "../mock-data/mock-scenario.util"

import { SessionsService } from "./sessions.service"

@Controller()
export class SessionsController {
	constructor(private readonly service: SessionsService) {}

	@Implement(v1.session.list)
	async list(@Req() req: any) {
		return implement(v1.session.list).handler(async () => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Sessions")
			return this.service.findAll()
		})
	}

	@Implement(v1.session.get)
	async get(@Req() req: any) {
		return implement(v1.session.get).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Session")
			return this.service.findOne(input.id)
		})
	}

	@Implement(v1.session.updateStatus)
	async updateStatus(@Req() req: any) {
		return implement(v1.session.updateStatus).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Session Status")
			return this.service.updateStatus(input.id, input.status, input.notes)
		})
	}
}
