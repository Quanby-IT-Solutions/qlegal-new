import { oc } from "@orpc/contract"

import {
	CreateTicketingCommentInputSchema,
	CreateTicketingCommentResultSchema,
	CreateTicketingTicketInputSchema,
	CreateTicketingTicketResultSchema,
	DeleteTicketingResourceResultSchema,
	GetTicketingTicketResultSchema,
	ListTicketingAttachmentsResultSchema,
	ListTicketingCommentsResultSchema,
	ListTicketingTicketsInputSchema,
	ListTicketingTicketsResultSchema,
	TicketingCommentAttachmentsInputSchema,
	TicketingCommentIdSchema,
	TicketingCommentListInputSchema,
	TicketingTicketAttachmentsInputSchema,
	TicketingTicketIdSchema,
	UpdateTicketingCommentInputSchema,
	UpdateTicketingCommentResultSchema,
	UpdateTicketingTicketInputSchema,
	UpdateTicketingTicketResultSchema,
} from "./ticketing.schema.js"

const tags = ["Ticketing"]

export const ticketingContract = {
	listTickets: oc
		.route({ method: "GET", path: "/ticketing/tickets", summary: "List QLEGAL tickets", tags })
		.input(ListTicketingTicketsInputSchema)
		.output(ListTicketingTicketsResultSchema),

	getTicket: oc
		.route({
			method: "GET",
			path: "/ticketing/tickets/{ticketId}",
			summary: "Get a QLEGAL ticket",
			tags,
		})
		.input(TicketingTicketIdSchema)
		.output(GetTicketingTicketResultSchema),

	createTicket: oc
		.route({
			method: "POST",
			path: "/ticketing/tickets",
			summary: "Create a QLEGAL ticket",
			tags,
		})
		.input(CreateTicketingTicketInputSchema)
		.output(CreateTicketingTicketResultSchema),

	updateTicket: oc
		.route({
			method: "PATCH",
			path: "/ticketing/tickets/{ticketId}",
			summary: "Update a QLEGAL ticket",
			tags,
		})
		.input(UpdateTicketingTicketInputSchema)
		.output(UpdateTicketingTicketResultSchema),

	deleteTicket: oc
		.route({
			method: "DELETE",
			path: "/ticketing/tickets/{ticketId}",
			summary: "Delete a QLEGAL ticket",
			tags,
		})
		.input(TicketingTicketIdSchema)
		.output(DeleteTicketingResourceResultSchema),

	listComments: oc
		.route({
			method: "GET",
			path: "/ticketing/tickets/{ticketId}/comments",
			summary: "List ticket comments and replies",
			tags,
		})
		.input(TicketingCommentListInputSchema)
		.output(ListTicketingCommentsResultSchema),

	createComment: oc
		.route({
			method: "POST",
			path: "/ticketing/tickets/{ticketId}/comments",
			summary: "Create a ticket comment or reply",
			tags,
		})
		.input(CreateTicketingCommentInputSchema)
		.output(CreateTicketingCommentResultSchema),

	updateComment: oc
		.route({
			method: "PATCH",
			path: "/ticketing/tickets/{ticketId}/comments/{commentId}",
			summary: "Update a ticket comment",
			tags,
		})
		.input(UpdateTicketingCommentInputSchema)
		.output(UpdateTicketingCommentResultSchema),

	deleteComment: oc
		.route({
			method: "DELETE",
			path: "/ticketing/tickets/{ticketId}/comments/{commentId}",
			summary: "Delete a ticket comment and its replies",
			tags,
		})
		.input(TicketingCommentIdSchema)
		.output(DeleteTicketingResourceResultSchema),

	listTicketAttachments: oc
		.route({
			method: "GET",
			path: "/ticketing/tickets/{ticketId}/attachments",
			summary: "List ticket attachments",
			tags,
		})
		.input(TicketingTicketAttachmentsInputSchema)
		.output(ListTicketingAttachmentsResultSchema),

	listCommentAttachments: oc
		.route({
			method: "GET",
			path: "/ticketing/tickets/{ticketId}/comments/{commentId}/attachments",
			summary: "List comment attachments",
			tags,
		})
		.input(TicketingCommentAttachmentsInputSchema)
		.output(ListTicketingAttachmentsResultSchema),
}
