import type { ContentFilterService } from "@/common/content-filter/content-filter.service"
import { db } from "@/common/database/database.client"

import { MessagesService } from "./messages.service"
import { assertClientEnaDmAllowed } from "./lib/assert-client-ena-dm-allowed"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		constructor(
			readonly code: string,
			options: { message?: string; data?: unknown } = {}
		) {
			super(options.message)
			this.data = options.data
		}

		readonly data?: unknown
	},
}))

jest.mock("@repo/contracts", () => ({
	DM_MESSAGES_DEFAULT_PAGE_SIZE: 50,
}))

jest.mock("@repo/db/schema", () => {
	const table = new Proxy(
		{},
		{
			get: (_target, property) => String(property),
		}
	)
	return {
		clientProfiles: table,
		dmConversations: table,
		dmMessages: table,
		enpProfiles: table,
		users: table,
	}
})

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		selectDistinct: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
	},
}))

jest.mock("./lib/assert-client-ena-dm-allowed", () => ({
	assertClientEnaDmAllowed: jest.fn(async () => undefined),
	isClientEnaDmPair: jest.fn(() => false),
	resolveDmParticipantKind: jest.fn(async () => "other"),
}))

const mockDb = db as unknown as {
	select: jest.Mock
	selectDistinct: jest.Mock
	insert: jest.Mock
	update: jest.Mock
}

function mockSelectLimitOnce(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
	return { from, where, limit }
}

function mockSelectDistinctLimitOnce(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const orderBy = jest.fn().mockReturnValue({ limit })
	const where = jest.fn().mockReturnValue({ orderBy })
	const leftJoin2 = jest.fn().mockReturnValue({ where })
	const leftJoin1 = jest.fn().mockReturnValue({ leftJoin: leftJoin2 })
	const from = jest.fn().mockReturnValue({ leftJoin: leftJoin1 })
	mockDb.selectDistinct.mockReturnValueOnce({ from })
	return { from, where, orderBy, limit }
}

function mockSelectWhereOnce(rows: unknown[]) {
	const where = jest.fn().mockResolvedValue(rows)
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
	return { from, where }
}

function mockInsertReturningOnce(rows: unknown[]) {
	const returning = jest.fn().mockResolvedValue(rows)
	const values = jest.fn().mockReturnValue({ returning })
	mockDb.insert.mockReturnValueOnce({ values })
	return { values, returning }
}

function mockUpdateOnce() {
	const where = jest.fn().mockResolvedValue(undefined)
	const set = jest.fn().mockReturnValue({ where })
	mockDb.update.mockReturnValueOnce({ set })
	return { set, where }
}

describe("MessagesService content filtering", () => {
	const events = {
		emitToDm: jest.fn(),
		emitToUser: jest.fn(),
	}
	const contentFilter = {
		scan: jest.fn(),
		getActiveTerms: jest.fn(),
	} as unknown as jest.Mocked<ContentFilterService>

	let service: MessagesService

	beforeEach(() => {
		jest.clearAllMocks()
		service = new MessagesService(events as never, contentFilter)
	})

	it("blocks DM sends before inserting", async () => {
		mockSelectLimitOnce([{ id: "conv-1", lowUserId: "user-1", highUserId: "user-2" }])
		contentFilter.scan.mockReturnValue({
			blocked: [{ term: "tiwala", category: "competitor" }],
			masked: false,
			maskedText: "try tiwala",
		})

		await expect(
			service.sendMessage("user-1", {
				conversationId: "conv-1",
				content: "try tiwala",
				type: "text",
			})
		).rejects.toMatchObject({
			code: "FORBIDDEN",
			data: { code: "MESSAGE_BLOCKED", blocked: ["tiwala"] },
		})

		expect(mockDb.insert).not.toHaveBeenCalled()
	})

	it("stores masked DM content and preview", async () => {
		mockSelectLimitOnce([{ id: "conv-1", lowUserId: "user-1", highUserId: "user-2" }])
		contentFilter.scan.mockReturnValue({
			blocked: [],
			masked: true,
			maskedText: "hello *******",
		})
		const insert = mockInsertReturningOnce([
			{
				id: "msg-1",
				type: "text",
				content: "hello *******",
				fileUrl: null,
				createdAt: new Date("2026-06-22T00:00:00.000Z"),
			},
		])
		const update = mockUpdateOnce()
		mockSelectLimitOnce([{ name: "Sender" }])

		const result = await service.sendMessage("user-1", {
			conversationId: "conv-1",
			content: "hello badword",
			type: "text",
		})

		expect(insert.values).toHaveBeenCalledWith(
			expect.objectContaining({ content: "hello *******" })
		)
		expect(update.set).toHaveBeenCalledWith(
			expect.objectContaining({ lastMessagePreview: "hello *******" })
		)
		expect(result.content).toBe("hello *******")
		expect(events.emitToDm).toHaveBeenCalledWith(
			"conv-1",
			"dm:message",
			expect.objectContaining({ content: "hello *******" })
		)
	})

	it("filters peer search results through the DM authorization guard", async () => {
		mockSelectDistinctLimitOnce([
			{
				id: "client-allowed",
				name: "Allowed Client",
				email: "allowed@example.com",
				platformRole: null,
				emailVerified: true,
				clientIdentityStatus: "verified",
				enpIdentityStatus: null,
				enpCertificateStatus: null,
			},
			{
				id: "enp-denied",
				name: "Denied ENP",
				email: "denied@example.com",
				platformRole: null,
				emailVerified: true,
				clientIdentityStatus: null,
				enpIdentityStatus: "verified",
				enpCertificateStatus: "certified",
			},
		])
		;(assertClientEnaDmAllowed as jest.Mock).mockImplementation(
			async (_viewerUserId: string, peerUserId: string) => {
				if (peerUserId === "enp-denied") throw new Error("denied")
			}
		)
		mockSelectWhereOnce([])

		const result = await service.searchPeers("secretary-1", "e")

		expect(result).toHaveLength(1)
		expect(result[0]).toEqual(
			expect.objectContaining({
				id: "client-allowed",
				name: "Allowed Client",
				email: "allowed@example.com",
			})
		)
		expect(assertClientEnaDmAllowed).toHaveBeenCalledWith("secretary-1", "client-allowed")
		expect(assertClientEnaDmAllowed).toHaveBeenCalledWith("secretary-1", "enp-denied")
	})
})
