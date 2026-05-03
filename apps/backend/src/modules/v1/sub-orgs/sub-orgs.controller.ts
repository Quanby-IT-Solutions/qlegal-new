import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"

import { v1 } from "@/config/api-versions.config"

import { applyCommonScenario, getMockScenario } from "../mock-data/mock-scenario.util"

import { SubOrgsService } from "./sub-orgs.service"

@Controller()
export class SubOrgsController {
	constructor(private readonly service: SubOrgsService) {}

	@Implement(v1.subOrg.list)
	async list(@Req() req: any) {
		return implement(v1.subOrg.list).handler(async () => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Sub-Organizations")
			return this.service.findAll()
		})
	}

	@Implement(v1.subOrg.get)
	async get(@Req() req: any) {
		return implement(v1.subOrg.get).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Sub-Organization")
			return this.service.findOne(input.id)
		})
	}

	@Implement(v1.subOrg.create)
	async create(@Req() req: any) {
		return implement(v1.subOrg.create).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Sub-Organization")
			return this.service.create(input)
		})
	}

	@Implement(v1.subOrg.members)
	async members(@Req() req: any) {
		return implement(v1.subOrg.members).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Sub-Org Members")
			return this.service.getMembers(input.id)
		})
	}
}
