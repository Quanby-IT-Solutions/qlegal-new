import { Controller, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { AllowAnonymous, Session, type UserSession } from "@thallesp/nestjs-better-auth"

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

	@Implement(v1.ticket.listMine)
	@UseGuards(QlegalSessionGuard)
	async listMyTickets(@Session() session: UserSession) {
		return implement(v1.ticket.listMine).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.ticketsService.listMine({ authorId: actorId, input })
		})
	}

	@Implement(v1.ticket.analyticsMine)
	@UseGuards(QlegalSessionGuard)
	async analyticsMine(@Session() session: UserSession) {
		return implement(v1.ticket.analyticsMine).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.ticketsService.analyticsMine({ authorId: actorId, input })
		})
	}

	@Implement(v1.ticket.getMine)
	@UseGuards(QlegalSessionGuard)
	async getMyTicket(@Session() session: UserSession) {
		return implement(v1.ticket.getMine).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.ticketsService.getMine({ authorId: actorId, id: input.id })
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

	@Implement(v1.ticket.submitMine)
	@UseGuards(QlegalSessionGuard)
	async submitMyTicket(@Session() session: UserSession) {
		return implement(v1.ticket.submitMine).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.ticketsService.submitMine({ authorId: actorId, payload: input })
		})
	}
}
