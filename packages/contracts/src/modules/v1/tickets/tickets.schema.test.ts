import { describe, expect, it } from "vitest"

import {
	CreateTicketSchema,
	ListMyTicketsInputSchema,
	TicketSchema,
	TicketTimelineItemSchema,
} from "./tickets.schema.js"

describe("CreateTicketSchema", () => {
	it("accepts a ticket concern up to 5000 characters", () => {
		const result = CreateTicketSchema.safeParse({
			name: "Ada Lovelace",
			email: "ada@example.test",
			subject: "Document question",
			priority: "medium",
			concern: "x".repeat(5000),
		})

		expect(result.success).toBe(true)
	})

	it("rejects a ticket concern over 5000 characters", () => {
		const result = CreateTicketSchema.safeParse({
			name: "Ada Lovelace",
			email: "ada@example.test",
			subject: "Document question",
			priority: "medium",
			concern: "x".repeat(5001),
		})

		expect(result.success).toBe(false)
	})
})

it("parses read state on a ticket", () => {
	const result = TicketSchema.safeParse({
		id: 12,
		name: "Ada Lovelace",
		email: "ada@example.test",
		subject: "Document question",
		priority: "medium",
		concern: "Please check my document.",
		status: "received",
		authorId: "user_123",
		firstViewedAt: null,
		firstViewedByUserId: null,
		isUnread: true,
		timeline: [
			{
				type: "submitted",
				label: "Ticket submitted",
				occurredAt: "2026-09-03T01:00:00.000Z",
			},
			{
				type: "status",
				label: "Status: Received",
				occurredAt: "2026-09-03T01:00:00.000Z",
				from: null,
				to: "received",
			},
		],
		createdAt: "2026-09-03T01:00:00.000Z",
		updatedAt: "2026-09-03T01:00:00.000Z",
	})

	expect(result.success).toBe(true)
	if (result.success) {
		expect(result.data.timeline).toHaveLength(2)
	}
})

it("defaults my ticket pagination", () => {
	const result = ListMyTicketsInputSchema.parse({})

	expect(result).toEqual({ limit: 20, offset: 0 })
})

it("parses submitted, viewed, and status timeline items", () => {
	const result = TicketTimelineItemSchema.array().safeParse([
		{
			type: "submitted",
			label: "Ticket submitted",
			occurredAt: "2026-09-03T01:00:00.000Z",
		},
		{
			type: "viewed",
			label: "Viewed by support",
			occurredAt: "2026-09-03T02:00:00.000Z",
			actorUserId: "admin_1",
		},
		{
			type: "status",
			label: "Status set to In progress",
			occurredAt: "2026-09-03T03:00:00.000Z",
			from: "received",
			to: "in_progress",
		},
	])

	expect(result.success).toBe(true)
})
