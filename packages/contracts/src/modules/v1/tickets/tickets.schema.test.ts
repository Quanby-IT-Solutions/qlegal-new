import { describe, expect, it } from "vitest"

import {
	CreateMyTicketSchema,
	CreateTicketSchema,
	ListMyTicketsInputSchema,
	MyTicketDetailSchema,
	TicketAnalyticsInputSchema,
	TicketAnalyticsMineResultSchema,
	TicketCategoryMetadata,
	TicketCategorySchema,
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

	it("defaults omitted legacy public ticket categories to other", () => {
		const result = CreateTicketSchema.parse({
			name: "Ada Lovelace",
			email: "ada@example.test",
			subject: "Document question",
			priority: "medium",
			concern: "Please check my document.",
		})

		expect(result.category).toBe("other")
	})
})

describe("CreateMyTicketSchema", () => {
	it("requires a category for authenticated submissions", () => {
		const result = CreateMyTicketSchema.safeParse({
			name: "Ada Lovelace",
			email: "ada@example.test",
			subject: "Document question",
			priority: "medium",
			concern: "Please check my document.",
		})

		expect(result.success).toBe(false)
	})

	it("accepts each supported ticket category", () => {
		expect(TicketCategorySchema.options).toEqual([
			"auth",
			"appointment",
			"document",
			"payment",
			"kyc",
			"technical",
			"account",
			"messaging",
			"legal",
			"other",
		])
		expect(TicketCategoryMetadata).toMatchObject({
			auth: { code: "AUTH" },
			appointment: { code: "APPT" },
			document: { code: "DOC" },
			payment: { code: "PAY" },
			kyc: { code: "KYC" },
			technical: { code: "TECH" },
			account: { code: "ACCT" },
			messaging: { code: "MSG" },
			legal: { code: "LEGAL" },
			other: { code: "OTHER" },
		})
	})
})

it("parses read state on a ticket", () => {
	const result = TicketSchema.safeParse({
		id: 12,
		ticketCode: "DOC-12-TICKET",
		category: "document",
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

it("parses authenticated ticket support conversation metadata", () => {
	const result = MyTicketDetailSchema.safeParse({
		id: 12,
		ticketCode: "DOC-12-TICKET",
		category: "document",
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
		timeline: [],
		supportConversationId: "conversation-1",
		hasSupportMessage: true,
		lastSupportMessageAt: "2026-09-03T02:00:00.000Z",
		createdAt: "2026-09-03T01:00:00.000Z",
		updatedAt: "2026-09-03T01:00:00.000Z",
	})

	expect(result.success).toBe(true)
})

it("defaults my ticket pagination", () => {
	const result = ListMyTicketsInputSchema.parse({})

	expect(result).toEqual({ limit: 20, offset: 0 })
})

it("parses my ticket status group filter", () => {
	expect(ListMyTicketsInputSchema.parse({ statusGroup: "active" }).statusGroup).toBe("active")
	expect(ListMyTicketsInputSchema.parse({ statusGroup: "history" }).statusGroup).toBe("history")
})

describe("TicketAnalyticsInputSchema", () => {
	it("defaults to a bounded rolling UTC date range", () => {
		const result = TicketAnalyticsInputSchema.parse({})

		expect(result.from).toMatch(/^\d{4}-\d{2}-\d{2}$/)
		expect(result.to).toMatch(/^\d{4}-\d{2}-\d{2}$/)
		expect(new Date(`${result.to}T00:00:00.000Z`).getTime()).toBeGreaterThanOrEqual(
			new Date(`${result.from}T00:00:00.000Z`).getTime()
		)
	})

	it("rejects inverted and overlong analytics ranges", () => {
		expect(
			TicketAnalyticsInputSchema.safeParse({ from: "2026-09-14", to: "2026-09-13" }).success
		).toBe(false)
		expect(
			TicketAnalyticsInputSchema.safeParse({ from: "2026-06-01", to: "2026-09-14" }).success
		).toBe(false)
	})
})

it("parses client-owned analytics totals, breakdowns, and submission trend", () => {
	const result = TicketAnalyticsMineResultSchema.safeParse({
		range: { from: "2026-09-01", to: "2026-09-03" },
		totals: { submitted: 3, open: 1, inProgress: 1, resolved: 1, closed: 0 },
		categoryBreakdown: [
			{ key: "document", count: 2 },
			{ key: "payment", count: 1 },
		],
		statusBreakdown: [
			{ key: "received", count: 1 },
			{ key: "in_progress", count: 1 },
		],
		submissionTrend: [
			{ date: "2026-09-01", submitted: 1 },
			{ date: "2026-09-02", submitted: 0 },
			{ date: "2026-09-03", submitted: 2 },
		],
	})

	expect(result.success).toBe(true)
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
