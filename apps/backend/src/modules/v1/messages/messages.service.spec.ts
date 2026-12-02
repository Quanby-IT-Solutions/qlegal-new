// messages.service reaches the real env schema through files.service -> quote-external-payment
// -> quote-einvoice -> billeroo, and turbo's test task forwards only DATABASE_URL.
import "@/test-support/signing-spec-env"

import type { ContentFilterService } from "@/common/content-filter/content-filter.service"
import { db } from "@/common/database/database.client"

import { assertClientEnaDmAllowed } from "./lib/assert-client-ena-dm-allowed"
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
		appointments: table,
		clientProfiles: table,
		dmConversations: table,
		dmMessages: table,
		dmMessageUserDeletions: table,
		documentReviewRequests: table,
		enpProfiles: table,
		pendingGuestInviteQchatMessages: table,
		sessionRoomGuestInvites: table,
		tickets: table,
		users: table,
	}
})

jest.mock("@/common/database/database.client", () => {
	const mockDb = {
		select: jest.fn(),
		selectDistinct: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
		transaction: jest.fn(),
	}
	mockDb.transaction.mockImplementation(async callback => callback(mockDb))
	return { db: mockDb }
})

// T-009 Fix A projection lookups: these fixtures are staff-view (ids and names as stored);
// the client projection is covered by qchat-staff-leak.sentinel.integration.spec.ts.
jest.mock("./lib/dm-pair-projection", () => {
	const { STAFF_VIEW } = jest.requireActual("./lib/staff-projection")
	return {
		loadDmAudiences: jest.fn(async (conv: { lowUserId: string; highUserId: string }) => [
			{ viewerUserId: conv.lowUserId, otherUserId: conv.highUserId, projection: STAFF_VIEW },
			{ viewerUserId: conv.highUserId, otherUserId: conv.lowUserId, projection: STAFF_VIEW },
		]),
		loadDmViewerProjection: jest.fn(async () => STAFF_VIEW),
		loadPlatformRole: jest.fn(async () => null),
	}
})

jest.mock("@/utils/quanby-legal-system-user", () => ({
	getOrCreateQuanbyLegalSystemUserId: jest.fn(async () => "system-1"),
	isQuanbyLegalSystemUserId: jest.fn((id: string) => id === "system-1"),
}))

jest.mock("@/common/brand/brand-account", () => ({
	brandForUser: jest.fn(async () => ({
		id: "notarioph",
		name: "Notario.PH by QLegal",
		operator: "Quanby Legal",
		appUrl: "https://notario.ph",
		logoPath: "/notarioph_long.png",
		emailFromName: "Notario.PH",
		supportEmail: "support@notario.ph",
	})),
	stampSignupBrand: jest.fn(async () => undefined),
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

function mockSelectOrderLimitOnce(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const orderBy = jest.fn().mockReturnValue({ limit })
	const where = jest.fn().mockReturnValue({ orderBy })
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
	return { from, where, orderBy, limit }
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
		emitToDmAudience: jest.fn(),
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

	it("does not search until the query has two characters", async () => {
		const result = await service.searchPeers("enp-1", "c")

		expect(result).toEqual([])
		expect(mockDb.selectDistinct).not.toHaveBeenCalled()
	})

	it("suggests a registered client to an ENP from a partial name", async () => {
		mockSelectDistinctLimitOnce([
			{
				id: "client-1",
				name: "Client One",
				email: "client@example.com",
				platformRole: null,
				emailVerified: true,
				clientIdentityStatus: "verified",
				enpIdentityStatus: null,
				enpCertificateStatus: null,
			},
		])
		mockSelectWhereOnce([])

		await expect(service.searchPeers("enp-1", "cli")).resolves.toEqual([
			expect.objectContaining({
				id: "client-1",
				name: "Client One",
				email: "client@example.com",
			}),
		])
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
		expect(events.emitToDmAudience).toHaveBeenCalledWith(
			"conv-1",
			expect.any(Boolean),
			expect.any(String),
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

		const result = await service.searchPeers("secretary-1", "allowed@example.com")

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

describe("MessagesService welcome message", () => {
	const events = { emitToDm: jest.fn(), emitToDmAudience: jest.fn(), emitToUser: jest.fn() }
	const contentFilter = {
		scan: jest.fn(),
		getActiveTerms: jest.fn(),
	} as unknown as jest.Mocked<ContentFilterService>

	let service: MessagesService

	beforeEach(() => {
		jest.clearAllMocks()
		service = new MessagesService(events as never, contentFilter)
	})

	/** The conversation lookup `ensureConversationForUsers` makes before anything else. */
	function conversationExists() {
		// Participant roles: neither side is team staff, so this stays a direct thread.
		mockSelectWhereOnce([
			{ id: "system-1", platformRole: "none" },
			{ id: "user-1", platformRole: "none" },
		])
		mockSelectLimitOnce([
			{ id: "conv-1", lowUserId: "system-1", highUserId: "user-1", convKey: "k" },
		])
	}

	it("greets the user in the brand they came through", async () => {
		conversationExists()
		mockSelectLimitOnce([]) // no welcome on this conversation yet
		const insert = mockInsertReturningOnce([
			{ id: "dm-1", type: "notification", content: "x", createdAt: new Date() },
		])
		mockUpdateOnce()

		await service.postWelcomeSystemMessage("user-1")

		const values = insert.values.mock.calls[0]?.[0] as { content: string; dedupeKey: string }
		expect(values.content).toContain("Welcome to Notario.PH by QLegal.")
		// SET-3: the identity of a one-shot message is its key, never its words.
		expect(values.dedupeKey).toBe("welcome")
	})

	it("is one-shot on the key, so changing the words does not greet anyone twice", async () => {
		// The dedupe used to compare `content`: a typo fix — or naming the brand the user
		// actually signed up under — re-delivered this message to every user who had it.
		conversationExists()
		const where = jest
			.fn()
			.mockReturnValue({ limit: jest.fn().mockResolvedValue([{ id: "dm-0" }]) })
		mockDb.select.mockReturnValueOnce({ from: jest.fn().mockReturnValue({ where }) })

		const posted = await service.postWelcomeSystemMessage("user-1")

		expect(posted).toBe(false)
		expect(mockDb.insert).not.toHaveBeenCalled()
		// What it matched on, not merely that it matched: the key, never the words.
		const matched = JSON.stringify(where.mock.calls[0]?.[0] ?? {})
		expect(matched).toContain("dedupeKey")
		expect(matched).not.toContain("Welcome to")
	})
})

describe("MessagesService ticket-linked messages", () => {
	const events = {
		emitToDm: jest.fn(),
		emitToDmAudience: jest.fn(),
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
		mockSelectWhereOnce([])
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
		// Attachment ownership is covered by dm-attachment-ownership.integration.spec.ts.
		const attachmentCheck = jest
			.spyOn(
				service as unknown as { assertAttachmentAllowed: () => Promise<void> },
				"assertAttachmentAllowed"
			)
			.mockResolvedValue(undefined)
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
		expect(attachmentCheck).toHaveBeenCalledWith(
			"admin-1",
			"conv-1",
			"https://files.example.test/evidence.pdf",
			undefined
		)
		attachmentCheck.mockRestore()
	})

	it("returns null ticket metadata when a ticket lookup is absent or ON DELETE SET NULL cleared it", async () => {
		mockSelectLimitOnce([{ id: "conv-1", lowUserId: "client-1", highUserId: "admin-1" }])
		mockSelectWhereOnce([])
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

describe("MessagesService replies", () => {
	const events = {
		emitToDm: jest.fn(),
		emitToDmAudience: jest.fn(),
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
		contentFilter.scan.mockReturnValue({
			blocked: [],
			masked: false,
			maskedText: "Thanks",
		})
	})

	it("rejects replies that target a message from another conversation", async () => {
		mockSelectLimitOnce([{ id: "conv-1", lowUserId: "user-1", highUserId: "user-2" }])
		mockSelectLimitOnce([
			{
				id: "msg-other",
				conversationId: "conv-other",
				senderUserId: "user-9",
				type: "text",
				content: "Nope",
				fileUrl: null,
				deletedForEveryoneAt: null,
			},
		])

		await expect(
			service.sendMessage("user-1", {
				conversationId: "conv-1",
				content: "Thanks",
				type: "text",
				replyToMessageId: "msg-other",
			})
		).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: "You can only reply to a message in the same conversation",
		})
		expect(mockDb.insert).not.toHaveBeenCalled()
	})

	it("persists replyToMessageId and returns the quoted original", async () => {
		mockSelectLimitOnce([{ id: "conv-1", lowUserId: "user-1", highUserId: "user-2" }])
		mockSelectLimitOnce([
			{
				id: "msg-parent",
				conversationId: "conv-1",
				senderUserId: "user-2",
				type: "text",
				content: "Can you help?",
				fileUrl: null,
				deletedForEveryoneAt: null,
			},
		])
		mockSelectLimitOnce([{ id: "user-2", name: "Peer", platformRole: null }])
		const insert = mockInsertReturningOnce([
			{
				id: "msg-reply",
				type: "text",
				content: "Thanks",
				fileUrl: null,
				ticketId: null,
				createdAt: new Date("2026-11-06T00:00:00.000Z"),
			},
		])
		mockUpdateOnce()
		mockSelectLimitOnce([{ name: "Sender" }])

		const result = await service.sendMessage("user-1", {
			conversationId: "conv-1",
			content: "Thanks",
			type: "text",
			replyToMessageId: "msg-parent",
		})

		expect(insert.values).toHaveBeenCalledWith(
			expect.objectContaining({ replyToMessageId: "msg-parent", content: "Thanks" })
		)
		expect(result.replyTo).toEqual(
			expect.objectContaining({
				id: "msg-parent",
				senderId: "user-2",
				content: "Can you help?",
				unavailable: false,
			})
		)
		expect(events.emitToDmAudience).toHaveBeenCalledWith(
			"conv-1",
			expect.any(Boolean),
			expect.any(String),
			"dm:message",
			expect.objectContaining({
				id: "msg-reply",
				replyTo: expect.objectContaining({ id: "msg-parent" }),
			})
		)
	})
})

describe("MessagesService guest invite QChat", () => {
	const events = { emitToDm: jest.fn(), emitToDmAudience: jest.fn(), emitToUser: jest.fn() }
	const contentFilter = {
		scan: jest.fn(),
		getActiveTerms: jest.fn(),
	} as unknown as jest.Mocked<ContentFilterService>

	let service: MessagesService

	beforeEach(() => {
		jest.clearAllMocks()
		service = new MessagesService(events as never, contentFilter)
	})

	function conversationExists() {
		// Participant roles: neither side is team staff, so this stays a direct thread.
		mockSelectWhereOnce([
			{ id: "client-1", platformRole: "none" },
			{ id: "witness-1", platformRole: "none" },
		])
		mockSelectLimitOnce([
			{ id: "conv-1", lowUserId: "client-1", highUserId: "witness-1", convKey: "k" },
		])
	}

	it("sends a text DM from the inviter when the invitee already has an account", async () => {
		mockSelectLimitOnce([{ id: "witness-1" }])
		mockSelectLimitOnce([{ name: "Ana Client" }])
		conversationExists()
		mockSelectLimitOnce([])
		const insert = mockInsertReturningOnce([
			{
				id: "dm-invite-1",
				type: "text",
				content: "x",
				createdAt: new Date("2026-11-14T00:00:00.000Z"),
			},
		])
		mockUpdateOnce()

		const result = await service.deliverGuestInviteLink({
			senderUserId: "client-1",
			recipientEmail: "  Witness@Example.COM ",
			appointmentId: "apt-1",
			appointmentTitle: "Deed of Sale",
			intendedRole: "witness",
			inviteKind: "meeting",
			joinUrl: "https://app.test/appointments/apt-1/meeting?guest=tok",
		})

		expect(result).toBe("sent")
		const values = insert.values.mock.calls[0]?.[0] as {
			content: string
			dedupeKey: string
			type: string
			senderUserId: string
		}
		expect(values.type).toBe("text")
		expect(values.senderUserId).toBe("client-1")
		expect(values.content).toContain('I invited you as a witness for "Deed of Sale"')
		expect(values.content).toContain("https://app.test/appointments/apt-1/meeting?guest=tok")
		expect(values.dedupeKey).toContain("guest-invite-qchat:apt-1:witness@example.com:meeting:")
		expect(events.emitToDmAudience).toHaveBeenCalledWith(
			"conv-1",
			expect.any(Boolean),
			expect.any(String),
			"dm:message",
			expect.objectContaining({
				senderId: "client-1",
				senderName: "Ana Client",
				type: "text",
			})
		)
	})

	it("does not insert a second message when the same invite is retried", async () => {
		mockSelectLimitOnce([{ id: "witness-1" }])
		mockSelectLimitOnce([{ name: "Ana Client" }])
		conversationExists()
		mockSelectLimitOnce([{ id: "dm-invite-1" }])

		const result = await service.deliverGuestInviteLink({
			senderUserId: "client-1",
			recipientEmail: "witness@example.com",
			appointmentId: "apt-1",
			appointmentTitle: "Deed of Sale",
			intendedRole: "witness",
			inviteKind: "meeting",
			joinUrl: "https://app.test/appointments/apt-1/meeting?guest=tok",
		})

		expect(result).toBe("skipped")
		expect(mockDb.insert).not.toHaveBeenCalled()
	})

	it("stores a pending row when the invitee has no account", async () => {
		mockSelectLimitOnce([])
		const onConflictDoNothing = jest.fn().mockResolvedValue(undefined)
		const values = jest.fn().mockReturnValue({ onConflictDoNothing })
		mockDb.insert.mockReturnValueOnce({ values })

		const result = await service.deliverGuestInviteLink({
			senderUserId: "client-1",
			recipientEmail: "New.Witness@Example.COM",
			appointmentId: "apt-1",
			appointmentTitle: "Deed of Sale",
			intendedRole: "principal",
			inviteKind: "signing",
			joinUrl: "https://app.test/appointments/apt-1/ien-sign?role=principal",
		})

		expect(result).toBe("pending")
		expect(values).toHaveBeenCalledWith(
			expect.objectContaining({
				recipientEmail: "new.witness@example.com",
				senderUserId: "client-1",
				appointmentId: "apt-1",
				intendedRole: "principal",
			})
		)
		expect(onConflictDoNothing).toHaveBeenCalled()
		expect(events.emitToDm).not.toHaveBeenCalled()
		expect(events.emitToDmAudience).not.toHaveBeenCalled()
	})

	it("skips a DM to the inviter themselves", async () => {
		mockSelectLimitOnce([{ id: "client-1" }])

		const result = await service.deliverGuestInviteLink({
			senderUserId: "client-1",
			recipientEmail: "client@example.com",
			appointmentId: "apt-1",
			inviteKind: "meeting",
			joinUrl: "https://app.test/appointments/apt-1/meeting?guest=tok",
		})

		expect(result).toBe("skipped")
		expect(mockDb.insert).not.toHaveBeenCalled()
	})

	it("flushes a pending invite DM when the invitee signs up", async () => {
		mockSelectLimitOnce([{ id: "witness-1", email: "witness@example.com" }])
		mockSelectWhereOnce([
			{
				id: "pending-1",
				senderUserId: "client-1",
				content:
					"Hi, I invited you as a witness.\nUse this link to join:\n\nhttps://app.test/appointments/apt-1/meeting?guest=tok",
				dedupeKey: "guest-invite-qchat:apt-1:witness@example.com:meeting:abc",
			},
		])
		mockSelectLimitOnce([{ name: "Ana Client" }])
		conversationExists()
		mockSelectLimitOnce([])
		mockInsertReturningOnce([
			{
				id: "dm-invite-1",
				type: "text",
				content: "x",
				createdAt: new Date("2026-11-14T00:00:00.000Z"),
			},
		])
		mockUpdateOnce()
		const pendingMark = mockUpdateOnce()
		const inviteLink = mockUpdateOnce()

		const delivered = await service.deliverPendingGuestInviteQchat(
			"witness-1",
			"  Witness@Example.COM "
		)

		expect(delivered).toBe(1)
		expect(events.emitToDmAudience).toHaveBeenCalledWith(
			"conv-1",
			expect.any(Boolean),
			expect.any(String),
			"dm:message",
			expect.objectContaining({ senderId: "client-1", senderName: "Ana Client" })
		)
		expect(pendingMark.set).toHaveBeenCalledWith(
			expect.objectContaining({ deliveredAt: expect.any(Date) })
		)
		expect(inviteLink.set).toHaveBeenCalledWith(
			expect.objectContaining({ inviteeUserId: "witness-1" })
		)
	})
})
