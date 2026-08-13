import { Controller, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { TicketsService } from "./tickets.service"

@Controller()
export class TicketsController {
	constructor(private readonly ticketsService: TicketsService) {}

	@Implement(v1.ticket.list)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("admin", "super_admin")
	async listTickets() {
		return implement(v1.ticket.list).handler(async () => {
			return this.ticketsService.findAll()
		})
	}

	@Implement(v1.ticket.get)
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("admin", "super_admin")
	async getTicket() {
		return implement(v1.ticket.get).handler(async ({ input }) => {
			return this.ticketsService.findOne({ id: input.id })
		})
	}

	@Implement(v1.ticket.submit)
	@AllowAnonymous()
	async submitTicket() {
		return implement(v1.ticket.submit).handler(async ({ input }) => {
			return this.ticketsService.submit({ payload: input })
		})
	}
}
