import type { SQL } from "drizzle-orm"
import { PgDialect } from "drizzle-orm/pg-core"

import type { ContentFilterService } from "@/common/content-filter/content-filter.service"
import { db } from "@/common/database/database.client"

import {
	assertClientEnaDmAllowed,
	resolveDmParticipantKind,
} from "./lib/assert-client-ena-dm-allowed"
import { MessagesService } from "./messages.service"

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
	formatTicketCode: (category: string, id: number) =>
		`${category === "technical" ? "TECH" : category.toUpperCase()}-${id}-TICKET`,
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
		appointments: table,
		documentReviewRequests: table,
		enpProfiles: table,
		tickets: table,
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

jest.mock("@/utils/quanby-legal-system-user", () => ({
	...jest.requireActual("@/utils/quanby-legal-system-user"),
	getOrCreateQuanbyLegalSystemUserId: jest.fn(async () => "system-user"),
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

function mockSelectDistinctWhereOnce(rows: unknown[]) {
	const where = jest.fn().mockResolvedValue(rows)
	const from = jest.fn().mockReturnValue({ where })
	mockDb.selectDistinct.mockReturnValueOnce({ from })
	return { from, where }
}

function mockSelectWhereOnce(rows: unknown[]) {
	const where = jest.fn().mockResolvedValue(rows)
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
	return { from, where }
}

function mockSelectOrderLimitOnce(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const orderBy = jest.fn().mockReturnValue({ limit })
	const where = jest.fn().mockReturnValue({ orderBy })
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
	return { from, where, orderBy, limit }
}

function mockSelectLeftJoinWhereOnce(rows: unknown[]) {
	const where = jest.fn().mockResolvedValue(rows)
	const leftJoin2 = jest.fn().mockReturnValue({ where })
	const leftJoin1 = jest.fn().mockReturnValue({ leftJoin: leftJoin2 })
	const from = jest.fn().mockReturnValue({ leftJoin: leftJoin1 })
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

	it("stamps new conversations with the active platform", async () => {
		mockSelectLimitOnce([{ id: "user-2" }])
		mockSelectLimitOnce([])
		const insert = mockInsertReturningOnce([
			{
				id: "conv-1",
				platformId: "notarioph",
				convKey: "user-1:user-2",
				lowUserId: "user-1",
				highUserId: "user-2",
				lastMessagePreview: null,
				lastMessageAt: null,
				lowUserLastReadAt: null,
				highUserLastReadAt: null,
				createdAt: new Date("2026-06-22T00:00:00.000Z"),
				updatedAt: new Date("2026-06-22T00:00:00.000Z"),
			},
		])
		mockSelectLeftJoinWhereOnce([
			{
				id: "user-1",
				name: "User One",
				platformRole: null,
				emailVerified: true,
				clientIdentityStatus: "verified",
				enpIdentityStatus: null,
				enpCertificateStatus: null,
			},
			{
				id: "user-2",
				name: "User Two",
				platformRole: null,
				emailVerified: true,
				clientIdentityStatus: "verified",
				enpIdentityStatus: null,
				enpCertificateStatus: null,
			},
		])
		mockSelectWhereOnce([])

		await service.openConversation("user-1", "user-2", "notarioph")

		expect(insert.values).toHaveBeenCalledWith(
			expect.objectContaining({
				convKey: "user-1:user-2",
				platformId: "notarioph",
			})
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

describe("MessagesService ticket-linked messages", () => {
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
		contentFilter.scan.mockReturnValue({ blocked: [], masked: false, maskedText: "Support reply" })
	})

	it("persists an authorized ticket link and returns the server-loaded ticket code", async () => {
		mockSelectLimitOnce([{ id: "conv-1", lowUserId: "client-1", highUserId: "admin-1" }])
		mockSelectLimitOnce([{ platformRole: "super_admin" }])
		mockSelectLimitOnce([{ id: 41, authorId: "client-1", category: "technical" }])
		const insert = mockInsertReturningOnce([
			{
				id: "msg-1",
				type: "text",
				content: "Support reply",
				fileUrl: null,
				ticketId: 41,
				createdAt: new Date("2026-09-14T10:00:00.000Z"),
			},
		])
		mockUpdateOnce()
		mockSelectLimitOnce([{ name: "Support" }])

		const result = await service.sendMessage("admin-1", {
			conversationId: "conv-1",
			content: "Support reply",
			type: "text",
			ticketId: 41,
		} as never)

		expect(insert.values).toHaveBeenCalledWith(expect.objectContaining({ ticketId: 41 }))
		expect(result).toMatchObject({ ticketId: 41, ticketCode: "TECH-41-TICKET" })
	})

	it("rejects a ticket link from a sender who is not a superadmin", async () => {
		mockSelectLimitOnce([{ id: "conv-1", lowUserId: "client-1", highUserId: "admin-1" }])
		mockSelectLimitOnce([{ platformRole: "admin" }])

		await expect(
			service.sendMessage("admin-1", {
				conversationId: "conv-1",
				content: "Support reply",
				ticketId: 41,
			} as never)
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect(mockDb.insert).not.toHaveBeenCalled()
	})

	it("rejects a ticket whose author is not the conversation peer", async () => {
		mockSelectLimitOnce([{ id: "conv-1", lowUserId: "client-1", highUserId: "admin-1" }])
		mockSelectLimitOnce([{ platformRole: "super_admin" }])
		mockSelectLimitOnce([{ id: 41, authorId: "other-client", category: "technical" }])

		await expect(
			service.sendMessage("admin-1", {
				conversationId: "conv-1",
				content: "Support reply",
				ticketId: 41,
			} as never)
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect(mockDb.insert).not.toHaveBeenCalled()
	})

	it("returns ticket codes for linked messages and nulls for deleted or ordinary messages", async () => {
		mockSelectLimitOnce([{ id: "conv-1", lowUserId: "client-1", highUserId: "admin-1" }])
		mockSelectOrderLimitOnce([
			{
				id: "msg-2",
				conversationId: "conv-1",
				senderUserId: "admin-1",
				type: "text",
				content: "Ordinary reply",
				fileUrl: null,
				ticketId: null,
				createdAt: new Date("2026-09-14T11:00:00.000Z"),
			},
			{
				id: "msg-1",
				conversationId: "conv-1",
				senderUserId: "admin-1",
				type: "text",
				content: "Linked reply",
				fileUrl: null,
				ticketId: 41,
				createdAt: new Date("2026-09-14T10:00:00.000Z"),
			},
		])
		mockSelectWhereOnce([{ id: 41, category: "technical" }])
		mockSelectWhereOnce([{ id: "admin-1", name: "Support", platformRole: "super_admin" }])

		const result = await service.getMessages("client-1", "conv-1")

		expect(result.items).toEqual([
			expect.objectContaining({ id: "msg-1", ticketId: 41, ticketCode: "TECH-41-TICKET" }),
			expect.objectContaining({ id: "msg-2", ticketId: null, ticketCode: null }),
		])
	})

	it("keeps file messages unlinked while preserving their file payload", async () => {
		mockSelectLimitOnce([{ id: "conv-1", lowUserId: "client-1", highUserId: "admin-1" }])
		const insert = mockInsertReturningOnce([
			{
				id: "msg-file-1",
				type: "file",
				content: "evidence.pdf",
				fileUrl: "https://files.example.test/evidence.pdf",
				ticketId: null,
				createdAt: new Date("2026-09-14T12:00:00.000Z"),
			},
		])
		mockUpdateOnce()
		mockSelectLimitOnce([{ name: "Support" }])

		const result = await service.sendMessage("admin-1", {
			conversationId: "conv-1",
			content: "evidence.pdf",
			type: "file",
			fileUrl: "https://files.example.test/evidence.pdf",
		})

		expect(insert.values).toHaveBeenCalledWith(
			expect.objectContaining({
				fileUrl: "https://files.example.test/evidence.pdf",
				ticketId: null,
			})
		)
		expect(result).toMatchObject({
			fileUrl: "https://files.example.test/evidence.pdf",
			ticketId: null,
			ticketCode: null,
		})
	})

	it("returns null ticket metadata when a ticket lookup is absent or ON DELETE SET NULL cleared it", async () => {
		mockSelectLimitOnce([{ id: "conv-1", lowUserId: "client-1", highUserId: "admin-1" }])
		mockSelectOrderLimitOnce([
			{
				id: "msg-2",
				conversationId: "conv-1",
				senderUserId: "admin-1",
				type: "text",
				content: "Ticket row no longer available",
				fileUrl: null,
				ticketId: 41,
				createdAt: new Date("2026-09-14T11:00:00.000Z"),
			},
			{
				id: "msg-1",
				conversationId: "conv-1",
				senderUserId: "admin-1",
				type: "text",
				content: "Ticket link cleared by the foreign key",
				fileUrl: null,
				ticketId: null,
				createdAt: new Date("2026-09-14T10:00:00.000Z"),
			},
		])
		mockSelectWhereOnce([])
		mockSelectWhereOnce([{ id: "admin-1", name: "Support", platformRole: "super_admin" }])

		const result = await service.getMessages("client-1", "conv-1")

		expect(result.items).toEqual([
			expect.objectContaining({ id: "msg-1", ticketId: null, ticketCode: null }),
			expect.objectContaining({ id: "msg-2", ticketId: 41, ticketCode: null }),
		])
	})
})

// Callers of these name two users and no platform. The conversation must sit on the recipient's
// platform, or a NotarioPH user never sees it (their list reads only their own platform).
describe("MessagesService messages a caller does not scope to a platform", () => {
	const events = { emitToDm: jest.fn(), emitToUser: jest.fn() }
	const contentFilter = {
		scan: jest.fn(),
		getActiveTerms: jest.fn(),
	} as unknown as jest.Mocked<ContentFilterService>

	let service: MessagesService

	beforeEach(() => {
		jest.clearAllMocks()
		service = new MessagesService(events as never, contentFilter)
	})

	const conversation = (platformId: string) => ({
		id: "conv-1",
		platformId,
		convKey: "a:b",
		lowUserId: "enp-1",
		highUserId: "client-1",
		lastMessagePreview: null,
		lastMessageAt: null,
		lowUserLastReadAt: null,
		highUserLastReadAt: null,
		createdAt: new Date("2026-10-11T00:00:00.000Z"),
		updatedAt: new Date("2026-10-11T00:00:00.000Z"),
	})

	it("sends an ENP's automated DM on the recipient's platform", async () => {
		mockSelectLimitOnce([{ platformId: "notarioph" }])
		mockSelectLimitOnce([conversation("notarioph")])
		const send = jest.spyOn(service, "sendMessage").mockResolvedValue({} as never)

		const sent = await service.sendDirectTextMessage({
			senderUserId: "enp-1",
			recipientUserId: "client-1",
			content: "Your signing link",
		})

		expect(sent).toBe(true)
		expect(send).toHaveBeenCalledWith(
			"enp-1",
			expect.objectContaining({ conversationId: "conv-1" }),
			"notarioph"
		)
	})

	it("refuses an explicit platform the recipient is not on", async () => {
		mockSelectLimitOnce([{ platformId: "notarioph" }])
		const send = jest.spyOn(service, "sendMessage").mockResolvedValue({} as never)

		const sent = await service.sendDirectTextMessage({
			senderUserId: "enp-1",
			recipientUserId: "client-1",
			content: "Your signing link",
			platformId: "qlegal",
		})

		expect(sent).toBe(false)
		expect(send).not.toHaveBeenCalled()
	})

	it("does not send to a recipient that does not exist", async () => {
		mockSelectLimitOnce([])
		const send = jest.spyOn(service, "sendMessage").mockResolvedValue({} as never)

		await expect(
			service.sendDirectTextMessage({
				senderUserId: "enp-1",
				recipientUserId: "gone",
				content: "hi",
			})
		).resolves.toBe(false)
		expect(send).not.toHaveBeenCalled()
	})

	it("opens a system notice's conversation on the recipient's platform", async () => {
		mockSelectLimitOnce([{ platformId: "notarioph" }])
		mockSelectLimitOnce([])
		const insertConversation = mockInsertReturningOnce([conversation("notarioph")])
		mockSelectLimitOnce([])
		mockInsertReturningOnce([
			{
				id: "msg-1",
				type: "notification",
				content: "Welcome",
				createdAt: new Date("2026-10-11T00:00:00.000Z"),
			},
		])
		mockUpdateOnce()

		await expect(service.postWelcomeSystemMessage("client-1")).resolves.toBe(true)

		expect(insertConversation.values).toHaveBeenCalledWith(
			expect.objectContaining({ platformId: "notarioph" })
		)
	})
})

describe("MessagesService.searchPeers scoping (PAL-126)", () => {
	const dialect = new PgDialect()
	const contentFilter = {
		getActiveTerms: jest.fn(async () => []),
	} as unknown as ContentFilterService
	const service = new MessagesService({ emit: jest.fn() } as never, contentFilter)

	const row = (id: string, name: string, platformRole: string | null = null) => ({
		id,
		name,
		email: `${id}@example.com`,
		platformRole,
		emailVerified: true,
		clientIdentityStatus: "verified",
		enpIdentityStatus: null,
		enpCertificateStatus: null,
	})

	/** Params bound into the main search query's WHERE clause. */
	function searchParams(search: ReturnType<typeof mockSelectDistinctLimitOnce>): unknown[] {
		return dialect.sqlToQuery(search.where.mock.calls[0]![0] as SQL).params
	}

	beforeEach(() => {
		jest.resetAllMocks()
		;(assertClientEnaDmAllowed as jest.Mock).mockResolvedValue(undefined)
	})

	function mockClientRelationships(
		conversations: Array<{ low: string; high: string }>,
		appointmentEnps: string[],
		reviewEnps: Array<string | null>
	) {
		;(resolveDmParticipantKind as jest.Mock).mockResolvedValue("client")
		mockSelectWhereOnce(conversations)
		mockSelectDistinctWhereOnce(appointmentEnps.map(enpUserId => ({ enpUserId })))
		mockSelectDistinctWhereOnce(reviewEnps.map(enpUserId => ({ enpUserId })))
	}

	it("scopes a client's query to related users and support roles only", async () => {
		mockClientRelationships(
			[{ low: "client-1", high: "chat-partner" }],
			["notary-from-appointment"],
			["notary-from-request", null]
		)
		const search = mockSelectDistinctLimitOnce([])

		await service.searchPeers("client-1", "a")

		const params = searchParams(search)
		expect(params).toEqual(
			expect.arrayContaining([
				"chat-partner",
				"notary-from-appointment",
				"notary-from-request",
				"sales",
				"accounting",
				"warehouse",
				"super_admin",
			])
		)
	})

	it("adds no user ids for a client with no relationships (client-to-client search finds nothing)", async () => {
		mockClientRelationships([], [], [])
		const search = mockSelectDistinctLimitOnce([])

		await service.searchPeers("client-1", "other-client")

		const params = searchParams(search)
		// Only the four support roles scope the query; no user id is allow-listed.
		expect(params).toEqual(
			expect.arrayContaining(["sales", "accounting", "warehouse", "super_admin"])
		)
		expect(params).not.toEqual(expect.arrayContaining(["n1"]))
		// The same query for a client WITH related users allow-lists exactly those ids.
		mockClientRelationships([], ["n1", "n2", "n3"], [])
		const related = mockSelectDistinctLimitOnce([])
		await service.searchPeers("client-1", "other-client")
		expect(searchParams(related)).toEqual(expect.arrayContaining(["n1", "n2", "n3"]))
	})

	it("returns a client's own notary without an email field", async () => {
		mockClientRelationships([], ["notary-1"], [])
		mockSelectDistinctLimitOnce([row("notary-1", "Notary One")])
		mockSelectWhereOnce([])

		const result = await service.searchPeers("client-1", "notary")

		expect(result).toHaveLength(1)
		expect(result[0]).toEqual(expect.objectContaining({ id: "notary-1", name: "Notary One" }))
		expect(result[0]).not.toHaveProperty("email")
		expect(JSON.stringify(result)).not.toContain("@example.com")
	})

	it("leaves ENP and operator search unscoped and keeps their email", async () => {
		for (const kind of ["enp", "sales"]) {
			;(resolveDmParticipantKind as jest.Mock).mockResolvedValue(kind)
			const search = mockSelectDistinctLimitOnce([row("someone", "Some One")])
			mockSelectWhereOnce([])

			const result = await service.searchPeers("viewer-1", "some")

			// No relationship lookups (select) were issued for a non-client viewer.
			expect(mockDb.select).toHaveBeenCalledTimes(1)
			expect(result[0]).toEqual(
				expect.objectContaining({ id: "someone", email: "someone@example.com" })
			)
			expect(searchParams(search)).not.toContain("sales")
			mockDb.select.mockReset()
			mockDb.selectDistinct.mockReset()
		}
	})
})

describe("MessagesService.listSupportPeers platform naming (PAL-128)", () => {
	const contentFilter = {
		getActiveTerms: jest.fn(async () => []),
	} as unknown as ContentFilterService
	const service = new MessagesService({ emit: jest.fn() } as never, contentFilter)

	function mockSupportRoleQuery(rows: unknown[]) {
		const limit = jest.fn().mockResolvedValue(rows)
		const orderBy = jest.fn().mockReturnValue({ limit })
		const where = jest.fn().mockReturnValue({ orderBy })
		const leftJoin2 = jest.fn().mockReturnValue({ where })
		const leftJoin1 = jest.fn().mockReturnValue({ leftJoin: leftJoin2 })
		const from = jest.fn().mockReturnValue({ leftJoin: leftJoin1 })
		mockDb.select.mockReturnValueOnce({ from })
	}

	const support = (id: string, platformRole: string) => ({
		id,
		name: `raw-${id}`,
		email: `${id}@example.com`,
		platformRole,
		clientIdentityStatus: null,
		enpIdentityStatus: null,
	})

	async function namesFor(platformId: string) {
		jest.resetAllMocks()
		;(resolveDmParticipantKind as jest.Mock).mockResolvedValue("client")
		// One query per allowed role for a client: super_admin, sales, accounting, warehouse.
		mockSupportRoleQuery([support("t", "super_admin")])
		mockSupportRoleQuery([support("s", "sales")])
		mockSupportRoleQuery([support("a", "accounting")])
		mockSupportRoleQuery([support("w", "warehouse")])
		mockSelectWhereOnce([])
		const result = await service.listSupportPeers("client-1", platformId)
		return result.map(peer => peer.name)
	}

	it("uses the Notario.ph name on notarioph, with no QLegal in any support contact", async () => {
		const names = await namesFor("notarioph")
		expect(names).toEqual([
			"Notario.ph Tech Team",
			"Notario.ph Sales",
			"Notario.ph Accounting",
			"Notario.ph Token Warehouse",
		])
		expect(names.join(" ")).not.toMatch(/qlegal|quanby legal/i)
	})

	it("leaves the QLegal names unchanged on qlegal", async () => {
		expect(await namesFor("qlegal")).toEqual([
			"Quanby Legal Tech Team",
			"QLegal Sales",
			"QLegal Accounting",
			"QLegal Token Warehouse",
		])
	})
})
