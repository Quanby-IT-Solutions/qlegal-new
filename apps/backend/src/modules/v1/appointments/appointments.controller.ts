import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"

import { v1 } from "@/config/api-versions.config"

import { applyCommonScenario, getMockScenario } from "../mock-data/mock-scenario.util"

import { AppointmentsService } from "./appointments.service"

@Controller()
export class AppointmentsController {
	constructor(private readonly service: AppointmentsService) {}

	@Implement(v1.appointment.list)
	async list(@Req() req: any) {
		return implement(v1.appointment.list).handler(async () => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Appointments")
			return this.service.findAll()
		})
	}

	@Implement(v1.appointment.get)
	async get(@Req() req: any) {
		return implement(v1.appointment.get).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Appointment")
			return this.service.findOne(input.id)
		})
	}

	@Implement(v1.appointment.create)
	async create(@Req() req: any) {
		return implement(v1.appointment.create).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Appointment")
			return this.service.create(input)
		})
	}

	@Implement(v1.appointment.updateStatus)
	async updateStatus(@Req() req: any) {
		return implement(v1.appointment.updateStatus).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Appointment Status")
			return this.service.updateStatus(input.id, input.status, input.declineReason)
		})
	}
}
