import { readFileSync } from "node:fs"
import { join } from "node:path"

import type { ContentFilterService } from "@/common/content-filter/content-filter.service"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

import { SessionsService } from "./sessions.service"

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

jest.mock("@repo/db/schema", () => {
	const table = new Proxy(
		{},
		{
			get: (_target, property) => String(property),
		}
	)
	return {
		accounts: table,
		appointmentDocuments: table,
		appointments: table,
		clientProfiles: table,
		enpProfiles: table,
		fileObjects: table,
		hypervergeTransactions: table,
		livenessValidations: table,
		sessionMessages: table,
		sessionRoomGuests: table,
		sessionRooms: table,
		users: table,
	}
})

jest.mock("@/config/env.config", () => ({
	env: { LIVEKIT_API_KEY: "test", LIVEKIT_API_SECRET: "test" },
	publicAppUrl: "http://localhost:3000",
}))

jest.mock("@/services/livekit/livekit-token.service", () => ({
	LiveKitTokenService: class LiveKitTokenService {},
}))

jest.mock("../appointments/appointments.service", () => ({
	AppointmentsService: class AppointmentsService {},
}))

jest.mock("../tokens/tokens.service", () => ({
	TokensService: class TokensService {},
}))

jest.mock("@/services/livekit/livekit-egress.service", () => ({
	LiveKitEgressService: class LiveKitEgressService {},
}))

jest.mock("@repo/contracts", () => ({
	sessionUsesVideoMeeting: (mode: string) => mode === "remote" || mode === "hybrid",
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
	},
}))

const mockDb = db as unknown as {
	select: jest.Mock
	insert: jest.Mock
}

function mockSelectLimitOnce(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
	return { from, where, limit }
}

function mockInsertReturningOnce(rows: unknown[]) {
	const returning = jest.fn().mockResolvedValue(rows)
	const values = jest.fn().mockReturnValue({ returning })
	mockDb.insert.mockReturnValueOnce({ values })
	return { values, returning }
}

function mockInsertValuesOnce() {
	const values = jest.fn().mockResolvedValue(undefined)
	mockDb.insert.mockReturnValueOnce({ values })
	return { values }
}

describe("SessionsService content filtering", () => {
	const events = { emitToSession: jest.fn() }
	const contentFilter = {
		scan: jest.fn(),
	} as unknown as jest.Mocked<ContentFilterService>
	const ctx: QlegalSessionContext = {
		userId: "user-1",
		sessionId: "session-1",
		role: "client",
		subOrgIds: [],
		complianceAuditAccess: false,
	}

	let service: SessionsService

	beforeEach(() => {
		jest.clearAllMocks()
		service = new SessionsService(
			{} as never,
			{} as never,
			events as never,
			contentFilter,
			{ finalizeRoomUsage: jest.fn() } as never,
			{} as never,
			{} as never,
			{} as never
		)
		;(service as unknown as { assertSessionChatAccess: jest.Mock }).assertSessionChatAccess = jest
			.fn()
			.mockResolvedValue(undefined)
		;(service as unknown as { loadDisplayName: jest.Mock }).loadDisplayName = jest
			.fn()
			.mockResolvedValue("Sender")
	})

	it("blocks session chat sends before inserting", async () => {
		mockSelectLimitOnce([{ id: "room-1", endedAt: null }])
		contentFilter.scan.mockReturnValue({
			blocked: [{ term: "unawa", category: "competitor" }],
			masked: false,
			maskedText: "try unawa",
		})

		await expect(service.sendSessionChat(ctx, "room-1", "try unawa")).rejects.toMatchObject({
			code: "FORBIDDEN",
			data: { code: "MESSAGE_BLOCKED", blocked: ["unawa"] },
		})

		expect(mockDb.insert).not.toHaveBeenCalled()
	})

	it("stores masked session chat content and broadcasts it", async () => {
		mockSelectLimitOnce([{ id: "room-1", endedAt: null }])
		contentFilter.scan.mockReturnValue({
			blocked: [],
			masked: true,
			maskedText: "hello *******",
		})
		const insert = mockInsertReturningOnce([
			{
				id: "message-1",
				sessionRoomId: "room-1",
				senderUserId: "user-1",
				body: "hello *******",
				createdAt: new Date("2026-06-22T00:00:00.000Z"),
			},
		])

		const result = await service.sendSessionChat(ctx, "room-1", "hello badword")

		expect(insert.values).toHaveBeenCalledWith(expect.objectContaining({ body: "hello *******" }))
		expect(result.body).toBe("hello *******")
		expect(events.emitToSession).toHaveBeenCalledWith(
			"room-1",
			"session:chat",
			expect.objectContaining({ body: "hello *******" })
		)
	})
})

describe("SessionsService video-room eligibility", () => {
	const service = new SessionsService(
		{} as never,
		{} as never,
		{ emitToSession: jest.fn() } as never,
		{} as never,
		{ finalizeRoomUsage: jest.fn() } as never,
		{} as never,
		{} as never,
		{} as never
	)

	beforeEach(() => {
		jest.clearAllMocks()
		mockDb.select.mockReset()
		mockDb.insert.mockReset()
	})

	it("does not create a session room for standard in-person appointments", async () => {
		mockSelectLimitOnce([
			{ id: "apt-1", status: "in_session", sessionMode: "in_person", kind: "standard" },
		])

		await service.ensureRoomForAppointment("apt-1")

		expect(mockDb.insert).not.toHaveBeenCalled()
	})

	it("creates a session room for in-person QuickSign IEN appointments", async () => {
		mockSelectLimitOnce([
			{ id: "apt-1", status: "in_session", sessionMode: "in_person", kind: "quicksign" },
		])
		mockSelectLimitOnce([])
		mockInsertValuesOnce()

		await service.ensureRoomForAppointment("apt-1")

		expect(mockDb.insert).toHaveBeenCalled()
	})

	it("keeps in-person appointment rooms out of the notarial sessions list", () => {
		const source = readFileSync(join(__dirname, "sessions.service.ts"), "utf8")
		const start = source.indexOf("async findAll(")
		const end = source.indexOf("async findOne(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(/ne\(appointments\.sessionMode,\s*"in_person"\)/)
	})

	it("blocks in-person appointments before lobby room recovery", () => {
		const source = readFileSync(join(__dirname, "sessions.service.ts"), "utf8")
		const start = source.indexOf("async lobbyCheck(")
		const end = source.indexOf("async issueJoinToken(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)
		const modeGuard = method.indexOf("!sessionUsesVideoMeeting(apt.sessionMode)")
		const recovery = method.indexOf("await this.ensureRoomForAppointment(input.appointmentId)")

		expect(modeGuard).toBeGreaterThan(-1)
		expect(recovery).toBeGreaterThan(modeGuard)
	})
})
