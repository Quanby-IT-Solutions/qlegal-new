import { NotFoundException } from "@nestjs/common"
import { PgDialect } from "drizzle-orm/pg-core"

import { db } from "@/common/database/database.client"

import { TicketsService } from "./tickets.service"

jest.mock("@/common/database/database.client", () => ({
	db: {
		execute: jest.fn(),
		insert: jest.fn(),
		select: jest.fn(),
	},
}))

jest.mock("@repo/db/schema", () => ({
	tickets: {
		id: "tickets.id",
		name: "tickets.name",
		email: "tickets.email",
		subject: "tickets.subject",
		priority: "tickets.priority",
		concern: "tickets.concern",
		status: "tickets.status",
		authorId: "tickets.authorId",
		firstViewedAt: "tickets.firstViewedAt",
		firstViewedByUserId: "tickets.firstViewedByUserId",
		createdAt: "tickets.createdAt",
		updatedAt: "tickets.updatedAt",
	},
	dmMessages: {
		conversationId: "dmMessages.conversationId",
		senderUserId: "dmMessages.senderUserId",
		ticketId: "dmMessages.ticketId",
		createdAt: "dmMessages.createdAt",
	},
	dmConversations: {
		id: "dmConversations.id",
		lowUserId: "dmConversations.lowUserId",
		highUserId: "dmConversations.highUserId",
	},
	users: {
		id: "users.id",
		platformRole: "users.platformRole",
		deletedAt: "users.deletedAt",
	},
	auditEvents: {
		id: "auditEvents.id",
		actorUserId: "auditEvents.actorUserId",
		eventType: "auditEvents.eventType",
		targetTable: "auditEvents.targetTable",
		targetId: "auditEvents.targetId",
		payload: "auditEvents.payload",
		occurredAt: "auditEvents.occurredAt",
	},
}))

const eqMock = jest.fn((column: unknown, value: unknown) => ({ type: "eq", column, value }))
const andMock = jest.fn((...conditions: unknown[]) => ({ type: "and", conditions }))
const countMock = jest.fn(() => "count(*)")
const descMock = jest.fn((column: unknown) => ({ type: "desc", column }))
const inArrayMock = jest.fn((column: unknown, values: unknown[]) => ({
	type: "inArray",
	column,
	values,
}))
const orMock = jest.fn((...conditions: unknown[]) => ({ type: "or", conditions }))
const isNullMock = jest.fn((column: unknown) => ({ type: "isNull", column }))

jest.mock("drizzle-orm", () => ({
	...jest.requireActual("drizzle-orm"),
	and: (...args: unknown[]) => andMock(...args),
	count: () => countMock(),
	desc: (column: unknown) => descMock(column),
	eq: (column: unknown, value: unknown) => eqMock(column, value),
	inArray: (column: unknown, values: unknown[]) => inArrayMock(column, values),
	isNull: (column: unknown) => isNullMock(column),
	or: (...args: unknown[]) => orMock(...args),
}))

function supportReplyQuery(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const orderBy = jest.fn().mockReturnValue({ limit })
	const where = jest.fn().mockReturnValue({ orderBy })
	const joinSender = jest.fn().mockReturnValue({ where })
	const joinConversation = jest.fn().mockReturnValue({ innerJoin: joinSender })
	const from = jest.fn().mockReturnValue({ innerJoin: joinConversation })
	return { from }
}

const mockTicketRow = {
	id: 1,
	name: "Ada Lovelace",
	email: "ada@example.test",
	subject: "Document question",
	priority: "medium" as const,
	concern: "Please review this.",
	status: "received" as const,
	category: "document" as const,
	authorId: "user_1",
	firstViewedAt: null,
	firstViewedByUserId: null,
	createdAt: new Date("2026-09-03T01:00:00.000Z"),
	updatedAt: new Date("2026-09-03T01:00:00.000Z"),
}

describe("TicketsService", () => {
	let service: TicketsService
	const mockDb = db as jest.Mocked<typeof db>

	beforeEach(() => {
		service = new TicketsService()
		jest.clearAllMocks()
	})

	it("lists only tickets owned by the authenticated user", async () => {
		const countWhere = jest.fn().mockResolvedValue([{ n: 1 }])
		const countFrom = jest.fn().mockReturnValue({ where: countWhere })
		const offset = jest.fn().mockResolvedValue([mockTicketRow])
		const limit = jest.fn().mockReturnValue({ offset })
		const orderBy = jest.fn().mockReturnValue({ limit })
		const listWhere = jest.fn().mockReturnValue({ orderBy })
		const listFrom = jest.fn().mockReturnValue({ where: listWhere })
		mockDb.select
			.mockReturnValueOnce({ from: countFrom } as never)
			.mockReturnValueOnce({ from: listFrom } as never)

		const result = await service.listMine({
			authorId: "user_1",
			input: { limit: 20, offset: 0 },
		})

		expect(eqMock).toHaveBeenCalledWith("tickets.authorId", "user_1")
		expect(countWhere).toHaveBeenCalledWith({
			type: "and",
			conditions: [{ type: "eq", column: "tickets.authorId", value: "user_1" }],
		})
		expect(listWhere).toHaveBeenCalledWith({
			type: "and",
			conditions: [{ type: "eq", column: "tickets.authorId", value: "user_1" }],
		})
		expect(result).toEqual({
			items: [
				{
					...mockTicketRow,
					ticketCode: "DOC-1-TICKET",
					firstViewedAt: null,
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
				},
			],
			total: 1,
		})
	})

	it("filters listMine by active status group", async () => {
		const countWhere = jest.fn().mockResolvedValue([{ n: 0 }])
		const countFrom = jest.fn().mockReturnValue({ where: countWhere })
		const offset = jest.fn().mockResolvedValue([])
		const limit = jest.fn().mockReturnValue({ offset })
		const orderBy = jest.fn().mockReturnValue({ limit })
		const listWhere = jest.fn().mockReturnValue({ orderBy })
		const listFrom = jest.fn().mockReturnValue({ where: listWhere })
		mockDb.select
			.mockReturnValueOnce({ from: countFrom } as never)
			.mockReturnValueOnce({ from: listFrom } as never)

		await service.listMine({
			authorId: "user_1",
			input: { limit: 20, offset: 0, statusGroup: "active" },
		})

		expect(inArrayMock).toHaveBeenCalledWith("tickets.status", ["received", "in_progress"])
	})

	it("filters listMine by history status group", async () => {
		const countWhere = jest.fn().mockResolvedValue([{ n: 0 }])
		const countFrom = jest.fn().mockReturnValue({ where: countWhere })
		const offset = jest.fn().mockResolvedValue([])
		const limit = jest.fn().mockReturnValue({ offset })
		const orderBy = jest.fn().mockReturnValue({ limit })
		const listWhere = jest.fn().mockReturnValue({ orderBy })
		const listFrom = jest.fn().mockReturnValue({ where: listWhere })
		mockDb.select
			.mockReturnValueOnce({ from: countFrom } as never)
			.mockReturnValueOnce({ from: listFrom } as never)

		await service.listMine({
			authorId: "user_1",
			input: { limit: 20, offset: 0, statusGroup: "history" },
		})

		expect(inArrayMock).toHaveBeenCalledWith("tickets.status", ["resolved", "closed"])
	})

	it("backfills a missing legacy category as other", async () => {
		const countWhere = jest.fn().mockResolvedValue([{ n: 1 }])
		const countFrom = jest.fn().mockReturnValue({ where: countWhere })
		const offset = jest.fn().mockResolvedValue([{ ...mockTicketRow, category: undefined }])
		const limit = jest.fn().mockReturnValue({ offset })
		const orderBy = jest.fn().mockReturnValue({ limit })
		const listWhere = jest.fn().mockReturnValue({ orderBy })
		const listFrom = jest.fn().mockReturnValue({ where: listWhere })
		mockDb.select
			.mockReturnValueOnce({ from: countFrom } as never)
			.mockReturnValueOnce({ from: listFrom } as never)

		const result = await service.listMine({
			authorId: "user_1",
			input: { limit: 20, offset: 0 },
		})

		expect(result.items[0]).toMatchObject({
			category: "other",
			ticketCode: "OTHER-1-TICKET",
		})
	})

	it("throws NotFoundException when the authenticated user requests another user's ticket", async () => {
		const limit = jest.fn().mockResolvedValue([])
		const where = jest.fn().mockReturnValue({ limit })
		const from = jest.fn().mockReturnValue({ where })
		mockDb.select.mockReturnValue({ from } as never)

		await expect(service.getMine({ authorId: "user_1", id: 99 })).rejects.toThrow(NotFoundException)
	})

	it("returns the full audited timeline for the authenticated user's ticket", async () => {
		const ticketLimit = jest.fn().mockResolvedValue([
			{
				...mockTicketRow,
				status: "resolved",
				firstViewedAt: new Date("2026-09-03T02:00:00.000Z"),
				firstViewedByUserId: "admin_1",
				updatedAt: new Date("2026-09-03T04:00:00.000Z"),
			},
		])
		const ticketWhere = jest.fn().mockReturnValue({ limit: ticketLimit })
		const ticketFrom = jest.fn().mockReturnValue({ where: ticketWhere })
		const auditOrderBy = jest.fn().mockResolvedValue([
			{
				id: "audit_1",
				actorUserId: "admin_1",
				eventType: "admin_ticket_viewed",
				targetTable: "tickets",
				targetId: "1",
				payload: { firstView: true },
				occurredAt: new Date("2026-09-03T02:00:00.000Z"),
			},
			{
				id: "audit_2",
				actorUserId: "admin_1",
				eventType: "admin_ticket_status_updated",
				targetTable: "tickets",
				targetId: "1",
				payload: { from: "received", to: "in_progress" },
				occurredAt: new Date("2026-09-03T03:00:00.000Z"),
			},
			{
				id: "audit_3",
				actorUserId: "admin_2",
				eventType: "admin_ticket_status_updated",
				targetTable: "tickets",
				targetId: "1",
				payload: { from: "in_progress", to: "resolved" },
				occurredAt: new Date("2026-09-03T04:00:00.000Z"),
			},
		])
		const auditWhere = jest.fn().mockReturnValue({ orderBy: auditOrderBy })
		const auditFrom = jest.fn().mockReturnValue({ where: auditWhere })
		mockDb.select
			.mockReturnValueOnce({ from: ticketFrom } as never)
			.mockReturnValueOnce({ from: auditFrom } as never)
			.mockReturnValueOnce({ from: supportReplyQuery([]).from } as never)

		const result = await service.getMine({ authorId: "user_1", id: 1 })

		expect(auditWhere).toHaveBeenCalled()
		expect(result.timeline.map(item => item.label)).toEqual([
			"Ticket submitted",
			"Status: Received",
			"Viewed by support",
			"Status: In progress",
			"Status: Resolved",
		])
	})

	it("returns support conversation metadata only for a linked support reply to the ticket owner", async () => {
		const ticketLimit = jest.fn().mockResolvedValue([mockTicketRow])
		const ticketWhere = jest.fn().mockReturnValue({ limit: ticketLimit })
		const ticketFrom = jest.fn().mockReturnValue({ where: ticketWhere })
		const auditOrderBy = jest.fn().mockResolvedValue([])
		const auditWhere = jest.fn().mockReturnValue({ orderBy: auditOrderBy })
		const auditFrom = jest.fn().mockReturnValue({ where: auditWhere })
		const supportReply = supportReplyQuery([
			{
				conversationId: "support-conversation-1",
				createdAt: new Date("2026-09-03T02:00:00.000Z"),
			},
		])
		mockDb.select
			.mockReturnValueOnce({ from: ticketFrom } as never)
			.mockReturnValueOnce({ from: auditFrom } as never)
			.mockReturnValueOnce({ from: supportReply.from } as never)

		const result = await service.getMine({ authorId: "user_1", id: 1 })

		expect(result).toMatchObject({
			supportConversationId: "support-conversation-1",
			hasSupportMessage: true,
			lastSupportMessageAt: "2026-09-03T02:00:00.000Z",
		})
		expect(inArrayMock).toHaveBeenCalledWith("users.platformRole", ["super_admin"])
	})

	it("does not expose support metadata for an admin-only linked reply", async () => {
		const ticketLimit = jest.fn().mockResolvedValue([mockTicketRow])
		const ticketWhere = jest.fn().mockReturnValue({ limit: ticketLimit })
		const ticketFrom = jest.fn().mockReturnValue({ where: ticketWhere })
		const auditOrderBy = jest.fn().mockResolvedValue([])
		const auditWhere = jest.fn().mockReturnValue({ orderBy: auditOrderBy })
		const auditFrom = jest.fn().mockReturnValue({ where: auditWhere })
		mockDb.select
			.mockReturnValueOnce({ from: ticketFrom } as never)
			.mockReturnValueOnce({ from: auditFrom } as never)
			.mockReturnValueOnce({ from: supportReplyQuery([]).from } as never)

		const result = await service.getMine({ authorId: "user_1", id: 1 })

		expect(result).toMatchObject({
			supportConversationId: null,
			hasSupportMessage: false,
			lastSupportMessageAt: null,
		})
		expect(inArrayMock).toHaveBeenCalledWith("users.platformRole", ["super_admin"])
	})

	it("stores authorId when submitting for the authenticated user", async () => {
		const returning = jest.fn().mockResolvedValue([mockTicketRow])
		const values = jest.fn().mockReturnValue({ returning })
		mockDb.insert.mockReturnValue({ values } as never)

		await service.submitMine({
			authorId: "user_1",
			payload: {
				name: "Ada Lovelace",
				email: "ada@example.test",
				subject: "Document question",
				priority: "medium",
				concern: "Please review this.",
				category: "document",
			},
		})

		expect(values).toHaveBeenCalledWith(
			expect.objectContaining({
				authorId: "user_1",
				category: "document",
			})
		)
	})

	it("returns analytics only for the authenticated ticket owner", async () => {
		mockDb.execute.mockResolvedValue({
			rows: [
				{
					summary: { submitted: 3, open: 1, inProgress: 1, resolved: 1, closed: 0 },
					categoryBreakdown: [{ key: "document", count: 2 }],
					statusBreakdown: [{ key: "received", count: 1 }],
					submissionTrend: [{ date: "2026-09-14", submitted: 3 }],
				},
			],
		} as never)

		const result = await service.analyticsMine({
			authorId: "client-a",
			input: { from: "2026-09-14", to: "2026-09-14" },
		})

		expect(result).toEqual({
			range: { from: "2026-09-14", to: "2026-09-14" },
			totals: { submitted: 3, open: 1, inProgress: 1, resolved: 1, closed: 0 },
			categoryBreakdown: [{ key: "document", count: 2 }],
			statusBreakdown: [{ key: "received", count: 1 }],
			submissionTrend: [{ date: "2026-09-14", submitted: 3 }],
		})
		const query = new PgDialect().sqlToQuery(mockDb.execute.mock.calls[0]?.[0] as never)
		expect(query.params).toContain("client-a")
	})

	it("binds date strings to SQL-side half-open bounds and includes legacy null categories", async () => {
		mockDb.execute.mockResolvedValue({ rows: [] } as never)

		const result = await service.analyticsMine({
			authorId: "client-a",
			input: { from: "2026-09-14", to: "2026-09-14", category: "other" },
		})

		expect(result).toEqual({
			range: { from: "2026-09-14", to: "2026-09-14" },
			totals: { submitted: 0, open: 0, inProgress: 0, resolved: 0, closed: 0 },
			categoryBreakdown: [],
			statusBreakdown: [],
			submissionTrend: [],
		})

		const query = new PgDialect().sqlToQuery(mockDb.execute.mock.calls[0]?.[0] as never)
		expect(query.sql).toContain("t.created_at >= $2::date")
		expect(query.sql).toContain("t.created_at < ($3::date + interval '1 day')")
		expect(query.sql).toContain("t.category = $4 OR t.category IS NULL")
		expect(query.sql).toContain("generate_series($5::date, $6::date, interval '1 day')")
		expect(query.params).toEqual([
			"client-a",
			"2026-09-14",
			"2026-09-14",
			"other",
			"2026-09-14",
			"2026-09-14",
		])
		expect(query.params.every(param => typeof param === "string")).toBe(true)
	})
})
