import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"

import { v1 } from "@/config/api-versions.config"

import { applyCommonScenario, applyDelay, getMockScenario } from "../mock-data/mock-scenario.util"

import { RegistryService } from "./registry.service"

@Controller()
export class RegistryController {
	constructor(private readonly service: RegistryService) {}

	@Implement(v1.registry.list)
	async list(@Req() req: any) {
		return implement(v1.registry.list).handler(async () => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Registry Acts")
			return this.service.findAll()
		})
	}

	@Implement(v1.registry.get)
	async get(@Req() req: any) {
		return implement(v1.registry.get).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Registry Act")
			return this.service.findOne(input.id)
		})
	}

	@Implement(v1.registry.create)
	async create(@Req() req: any) {
		return implement(v1.registry.create).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Registry Act")
			return this.service.create(input)
		})
	}

	@Implement(v1.registry.bulkScSync)
	async bulkScSync(@Req() req: any) {
		return implement(v1.registry.bulkScSync).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "SC Sync")
			if (scenario === "sc_sync_fail") {
				return {
					submitted: 0,
					failed: input.actIds.length,
					results: input.actIds.map(id => ({ actId: id, success: false, error: "SC API unavailable (mock scenario)" })),
				}
			}
			await applyDelay(scenario)
			return this.service.bulkScSync(input.actIds)
		})
	}
}
