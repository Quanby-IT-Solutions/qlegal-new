import { Controller, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"

import { v1 } from "@/config/api-versions.config"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"

import { TicketingService } from "./ticketing.service"

@Controller()
@UseGuards(QlegalSessionGuard)
export class TicketingController {
	constructor(private readonly ticketingService: TicketingService) {}

	@Implement(v1.ticketing.listTickets)
	async listTickets() {
		return implement(v1.ticketing.listTickets).handler(({ input }) =>
			this.ticketingService.listTickets(input)
		)
	}

	@Implement(v1.ticketing.getTicket)
	async getTicket() {
		return implement(v1.ticketing.getTicket).handler(({ input }) =>
			this.ticketingService.getTicket(input)
		)
	}

	@Implement(v1.ticketing.createTicket)
	async createTicket() {
		return implement(v1.ticketing.createTicket).handler(({ input }) =>
			this.ticketingService.createTicket(input)
		)
	}

	@Implement(v1.ticketing.updateTicket)
	async updateTicket() {
		return implement(v1.ticketing.updateTicket).handler(({ input }) =>
			this.ticketingService.updateTicket(input)
		)
	}

	@Implement(v1.ticketing.deleteTicket)
	async deleteTicket() {
		return implement(v1.ticketing.deleteTicket).handler(({ input }) =>
			this.ticketingService.deleteTicket(input)
		)
	}

	@Implement(v1.ticketing.listComments)
	async listComments() {
		return implement(v1.ticketing.listComments).handler(({ input }) =>
			this.ticketingService.listComments(input)
		)
	}

	@Implement(v1.ticketing.createComment)
	async createComment() {
		return implement(v1.ticketing.createComment).handler(({ input }) =>
			this.ticketingService.createComment(input)
		)
	}

	@Implement(v1.ticketing.updateComment)
	async updateComment() {
		return implement(v1.ticketing.updateComment).handler(({ input }) =>
			this.ticketingService.updateComment(input)
		)
	}

	@Implement(v1.ticketing.deleteComment)
	async deleteComment() {
		return implement(v1.ticketing.deleteComment).handler(({ input }) =>
			this.ticketingService.deleteComment(input)
		)
	}

	@Implement(v1.ticketing.listTicketAttachments)
	async listTicketAttachments() {
		return implement(v1.ticketing.listTicketAttachments).handler(({ input }) =>
			this.ticketingService.listTicketAttachments(input)
		)
	}

	@Implement(v1.ticketing.listCommentAttachments)
	async listCommentAttachments() {
		return implement(v1.ticketing.listCommentAttachments).handler(({ input }) =>
			this.ticketingService.listCommentAttachments(input)
		)
	}
}
