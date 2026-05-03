import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"

import { v1 } from "@/config/api-versions.config"

import { applyCommonScenario, getMockScenario } from "../mock-data/mock-scenario.util"

import { PaymentsService } from "./payments.service"

@Controller()
export class PaymentsController {
	constructor(private readonly service: PaymentsService) {}

	@Implement(v1.payment.list)
	async list(@Req() req: any) {
		return implement(v1.payment.list).handler(async () => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Payments")
			return this.service.findAll()
		})
	}

	@Implement(v1.payment.get)
	async get(@Req() req: any) {
		return implement(v1.payment.get).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Payment")
			if (scenario === "payment_failed") {
				return {
					...this.service.findOne(input.id),
					status: "failed" as const,
				}
			}
			return this.service.findOne(input.id)
		})
	}

	@Implement(v1.payment.create)
	async create(@Req() req: any) {
		return implement(v1.payment.create).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Payment")
			return this.service.create(input)
		})
	}
}
