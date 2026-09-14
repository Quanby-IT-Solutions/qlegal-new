import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	CreateMyTicketSchema,
	CreateTicketSchema,
	ListMyTicketsInputSchema,
	ListMyTicketsResultSchema,
	MyTicketDetailSchema,
	TicketAnalyticsInputSchema,
	TicketAnalyticsMineResultSchema,
	TicketIdSchema,
	TicketSchema,
} from "./tickets.schema.js"

export const ticketContract = {
	/**
	 * List all tickets
	 * GET /tickets
	 */
	list: oc
		.route({
			method: "GET",
			path: "/tickets",
			summary: "List all tickets",
			description: "Retrieve all support tickets",
			tags: ["Tickets"],
		})
		.output(z.array(TicketSchema)),

	listMine: oc
		.route({
			method: "GET",
			path: "/tickets/mine",
			summary: "List my support tickets",
			description: "Retrieve support tickets submitted by the authenticated user",
			tags: ["Tickets"],
		})
		.input(ListMyTicketsInputSchema)
		.output(ListMyTicketsResultSchema),

	analyticsMine: oc
		.route({
			method: "GET",
			path: "/tickets/mine/analytics",
			summary: "Get my support ticket analytics",
			description: "Summarize support tickets submitted by the authenticated user",
			tags: ["Tickets"],
		})
		.input(TicketAnalyticsInputSchema)
		.output(TicketAnalyticsMineResultSchema),

	getMine: oc
		.route({
			method: "GET",
			path: "/tickets/mine/{id}",
			summary: "Get my support ticket",
			description: "Retrieve one authenticated user's support ticket",
			tags: ["Tickets"],
		})
		.input(TicketIdSchema)
		.output(MyTicketDetailSchema),

	submitMine: oc
		.route({
			method: "POST",
			path: "/tickets/mine",
			summary: "Submit my support ticket",
			description: "Submit a support ticket for the authenticated user",
			tags: ["Tickets"],
		})
		.input(CreateMyTicketSchema)
		.output(TicketSchema),

	/**
	 * Get a single ticket by ID
	 * GET /tickets/{id}
	 */
	get: oc
		.route({
			method: "GET",
			path: "/tickets/{id}",
			summary: "Get ticket by ID",
			description: "Retrieve a single support ticket by its ID",
			tags: ["Tickets"],
		})
		.input(TicketIdSchema)
		.output(TicketSchema),

	/**
	 * Submit a new ticket
	 * POST /tickets
	 */
	submit: oc
		.route({
			method: "POST",
			path: "/tickets",
			summary: "Submit ticket",
			description: "Submit a new support ticket",
			tags: ["Tickets"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(CreateTicketSchema)
		.output(TicketSchema),
}
