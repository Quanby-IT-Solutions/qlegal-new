import { NotFoundException } from "@nestjs/common"

import { db } from "@/common/database/database.client"

import { TicketsService } from "./tickets.service"

jest.mock("@/common/database/database.client", () => ({
	db: {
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
}))

const eqMock = jest.fn((column: unknown, value: unknown) => ({ type: "eq", column, value }))
const andMock = jest.fn((...conditions: unknown[]) => ({ type: "and", conditions }))
const countMock = jest.fn(() => "count(*)")
const descMock = jest.fn((column: unknown) => ({ type: "desc", column }))

jest.mock("drizzle-orm", () => ({
	and: (...args: unknown[]) => andMock(...args),
	count: () => countMock(),
	desc: (column: unknown) => descMock(column),
	eq: (column: unknown, value: unknown) => eqMock(column, value),
}))

const mockTicketRow = {
	id: 1,
	name: "Ada Lovelace",
	email: "ada@example.test",
	subject: "Document question",
	priority: "medium" as const,
	concern: "Please review this.",
	status: "received" as const,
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
					firstViewedAt: null,
					isUnread: true,
					createdAt: "2026-09-03T01:00:00.000Z",
					updatedAt: "2026-09-03T01:00:00.000Z",
				},
			],
			total: 1,
		})
	})

	it("throws NotFoundException when the authenticated user requests another user's ticket", async () => {
		const limit = jest.fn().mockResolvedValue([])
		const where = jest.fn().mockReturnValue({ limit })
		const from = jest.fn().mockReturnValue({ where })
		mockDb.select.mockReturnValue({ from } as never)

		await expect(service.getMine({ authorId: "user_1", id: 99 })).rejects.toThrow(NotFoundException)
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
			},
		})

		expect(values).toHaveBeenCalledWith(
			expect.objectContaining({
				authorId: "user_1",
			})
		)
	})
})
