import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"

import { v1 } from "@/config/api-versions.config"

import { applyCommonScenario, applyQuicksignScenario, getMockScenario } from "../mock-data/mock-scenario.util"

import { QuicksignService } from "./quicksign.service"

@Controller()
export class QuicksignController {
	constructor(private readonly service: QuicksignService) {}

	@Implement(v1.quicksign.list)
	async list(@Req() req: any) {
		return implement(v1.quicksign.list).handler(async () => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "QuickSign Projects")
			return this.service.findAll()
		})
	}

	@Implement(v1.quicksign.get)
	async get(@Req() req: any) {
		return implement(v1.quicksign.get).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "QuickSign Project")
			return this.service.findOne(input.id)
		})
	}

	@Implement(v1.quicksign.create)
	async create(@Req() req: any) {
		return implement(v1.quicksign.create).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "QuickSign Project")
			applyQuicksignScenario(scenario)
			return this.service.create(input)
		})
	}
}
