import { Logger } from "@nestjs/common"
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
		dailyLivenessValidations: table,
		sessionMessages: table,
		sessionRoomGuests: table,
		sessionRoomGuestInvites: table,
		sessionRooms: table,
		users: table,
	}
})

jest.mock("@/config/env.config", () => ({
	env: { LIVEKIT_API_KEY: "test", LIVEKIT_API_SECRET: "test" },
	publicAppUrl: "http://localhost:3200",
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
	shouldAutoStartRenRoomRecording: jest.fn(
		(input: {
			kind?: string | null
			appointmentPurpose?: string | null
			sessionMode?: string
			clientRecordingRequested?: boolean | null
			enpRecordingRequested?: boolean | null
		}) => {
			if (input.kind === "commission_hearing") return true
			if (input.appointmentPurpose === "consultation") return false
			if (input.sessionMode !== "remote" && input.sessionMode !== "hybrid") return false
			return Boolean(input.clientRecordingRequested) || Boolean(input.enpRecordingRequested)
		}
	),
	canAccessRenSessionRecording: jest.fn().mockReturnValue(true),
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
	},
}))

const mockDb = db as unknown as {
	select: jest.Mock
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

function mockInsertReturningOnce(rows: unknown[]) {
	const returning = jest.fn().mockResolvedValue(rows)
	const values = jest.fn().mockReturnValue({ returning })
	mockDb.insert.mockReturnValueOnce({ values })
	return { values, returning }
}

function mockUpdateWhereOnce() {
	const where = jest.fn().mockResolvedValue(undefined)
	const set = jest.fn().mockReturnValue({ where })
	mockDb.update.mockReturnValueOnce({ set })
	return { set, where }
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
		activeContext: "personal" as const,
		activeSubOrgId: null,
		availableContexts: { personal: true, firm: null },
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

	it("does not create a session room for in-person QuickSign IEN appointments", async () => {
		mockSelectLimitOnce([
			{ id: "apt-1", status: "in_session", sessionMode: "in_person", kind: "quicksign" },
		])

		await service.ensureRoomForAppointment("apt-1")

		expect(mockDb.insert).not.toHaveBeenCalled()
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

describe("SessionsService inviteSessionGuest", () => {
	const ctx: QlegalSessionContext = {
		userId: "enp-1",
		sessionId: "session-1",
		role: "enp",
		subOrgIds: [],
		complianceAuditAccess: false,
		activeContext: "personal" as const,
		activeSubOrgId: null,
		availableContexts: { personal: true, firm: null },
	}

	let service: SessionsService

	beforeEach(() => {
		jest.clearAllMocks()
		mockDb.select.mockReset()
		mockDb.insert.mockReset()
		service = new SessionsService(
			{} as never,
			{} as never,
			{ emitToSession: jest.fn() } as never,
			{} as never,
			{ finalizeRoomUsage: jest.fn() } as never,
			{} as never,
			{} as never,
			{} as never
		)
	})

	it("rejects guest invites for consultation appointments", async () => {
		mockSelectLimitOnce([
			{
				id: "apt-1",
				enpUserId: "enp-1",
				status: "confirmed",
				sessionMode: "remote",
				appointmentPurpose: "consultation",
				expectedSessionSignerCount: 2,
				clientUserId: "client-1",
				title: "Consult",
			},
		])

		await expect(
			service.inviteSessionGuest(ctx, {
				appointmentId: "apt-1",
				recipientEmail: "witness@example.com",
				intendedRole: "witness",
				sendEmail: false,
			})
		).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: expect.stringContaining("consultation"),
		})
	})

	it("allows ENP guest invites on confirmed remote appointments", async () => {
		mockSelectLimitOnce([
			{
				id: "apt-1",
				enpUserId: "enp-1",
				status: "confirmed",
				sessionMode: "remote",
				appointmentPurpose: "notarization",
				expectedSessionSignerCount: 4,
				sessionSignerRoles: ["enp", "principal", "witness"],
				clientUserId: "client-1",
				title: "Affidavit",
			},
		])
		;(service as unknown as { ensureRoomForGuestInvite: jest.Mock }).ensureRoomForGuestInvite = jest
			.fn()
			.mockResolvedValue(undefined)
		mockSelectLimitOnce([{ id: "room-1", appointmentId: "apt-1", endedAt: null }])
		// hasGuestInviteForEmail → no existing invite
		mockSelectLimitOnce([])
		;(service as unknown as { countSessionSignerSlots: jest.Mock }).countSessionSignerSlots = jest
			.fn()
			.mockResolvedValue(2)
		;(service as unknown as { mintGuestInviteToken: jest.Mock }).mintGuestInviteToken = jest
			.fn()
			.mockResolvedValue({ token: "guest-token", expiresAt: new Date("2030-01-01T00:00:00.000Z") })
		;(service as unknown as { buildGuestMeetingUrl: jest.Mock }).buildGuestMeetingUrl = jest
			.fn()
			.mockReturnValue("http://localhost:3000/appointments/apt-1/meeting?guest=guest-token")
		;(
			service as unknown as { registerInvitedGuestForSignerList: jest.Mock }
		).registerInvitedGuestForSignerList = jest.fn().mockResolvedValue(undefined)

		const result = await service.inviteSessionGuest(ctx, {
			appointmentId: "apt-1",
			recipientEmail: "witness@example.com",
			intendedRole: "witness",
			sendEmail: false,
		})

		expect(result.guestInviteToken).toBe("guest-token")
		expect(result.joinMeetingUrl).toContain("guest=guest-token")
		expect(
			(service as unknown as { ensureRoomForGuestInvite: jest.Mock }).ensureRoomForGuestInvite
		).toHaveBeenCalledWith("apt-1")
		expect(
			(service as unknown as { countSessionSignerSlots: jest.Mock }).countSessionSignerSlots
		).toHaveBeenCalledWith({
			appointmentId: "apt-1",
			enpUserId: "enp-1",
			clientUserId: "client-1",
			sessionSignerRoles: ["enp", "principal", "witness"],
			sessionSignerSlots: undefined,
			parentAppointmentId: undefined,
			intendedRole: "witness",
		})
	})

	it("does not count the appointment client toward a witness-only child meeting cap", async () => {
		mockSelectLimitOnce([])
		const count = await (
			service as unknown as {
				countSessionSignerSlots: (args: {
					appointmentId: string
					enpUserId: string
					clientUserId: string
					sessionSignerRoles?: string[] | null
					parentAppointmentId?: string | null
					intendedRole?: string | null
				}) => Promise<number>
			}
		).countSessionSignerSlots({
			appointmentId: "apt-witness",
			enpUserId: "enp-1",
			clientUserId: "client-1",
			sessionSignerRoles: ["enp", "witness"],
			parentAppointmentId: "apt-parent",
			intendedRole: "witness",
		})

		// No room → only ENP counted (client excluded for split child meetings)
		expect(count).toBe(1)
	})

	it("excludes the booking client on any split child invite room", async () => {
		mockSelectLimitOnce([])
		const count = await (
			service as unknown as {
				countSessionSignerSlots: (args: {
					appointmentId: string
					enpUserId: string
					clientUserId: string
					sessionSignerRoles?: string[] | null
					parentAppointmentId?: string | null
					intendedRole?: string | null
				}) => Promise<number>
			}
		).countSessionSignerSlots({
			appointmentId: "apt-witness",
			enpUserId: "enp-1",
			clientUserId: "client-1",
			// Wrong/default roles must not block witness invites on child meetings
			sessionSignerRoles: ["enp", "principal"],
			parentAppointmentId: "apt-parent",
			intendedRole: "witness",
		})

		expect(count).toBe(1)
	})

	it("counts the appointment client on shared (non-child) meetings with a principal", async () => {
		mockSelectLimitOnce([])
		const count = await (
			service as unknown as {
				countSessionSignerSlots: (args: {
					appointmentId: string
					enpUserId: string
					clientUserId: string
					sessionSignerRoles?: string[] | null
					parentAppointmentId?: string | null
				}) => Promise<number>
			}
		).countSessionSignerSlots({
			appointmentId: "apt-shared",
			enpUserId: "enp-1",
			clientUserId: "client-1",
			sessionSignerRoles: ["enp", "principal"],
			parentAppointmentId: null,
		})

		expect(count).toBe(2)
	})

	it("excludes client for witness invite on split child when roles are missing", async () => {
		expect(
			(
				service as unknown as {
					appointmentCountsClientTowardSignerCap: (args: {
						sessionSignerRoles?: string[] | null
						sessionSignerSlots?: Array<{ role: string }> | null
						parentAppointmentId?: string | null
						intendedRole?: string | null
					}) => boolean
				}
			).appointmentCountsClientTowardSignerCap({
				sessionSignerRoles: [],
				sessionSignerSlots: [],
				parentAppointmentId: "apt-parent",
				intendedRole: "witness",
			})
		).toBe(false)
	})

	it("rejects guest invites before the appointment is confirmed", async () => {
		mockSelectLimitOnce([
			{
				id: "apt-1",
				enpUserId: "enp-1",
				status: "quote_sent",
				sessionMode: "remote",
				appointmentPurpose: "notarization",
				expectedSessionSignerCount: 2,
				clientUserId: "client-1",
				title: "Affidavit",
			},
		])

		await expect(
			service.inviteSessionGuest(ctx, {
				appointmentId: "apt-1",
				recipientEmail: "witness@example.com",
				intendedRole: "witness",
				sendEmail: false,
			})
		).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: expect.stringContaining("confirmed"),
		})
	})
})

describe("SessionsService startServerRecording", () => {
	const ctx: QlegalSessionContext = {
		userId: "enp-1",
		sessionId: "session-1",
		role: "enp",
		subOrgIds: [],
		complianceAuditAccess: false,
		activeContext: "personal" as const,
		activeSubOrgId: null,
		availableContexts: { personal: true, firm: null },
	}

	it("skips LiveKit egress for consultation appointments", async () => {
		const startRoomRecording = jest.fn()
		const egress = {
			isConfigured: () => true,
			startRoomRecording,
		}
		const service = new SessionsService(
			{} as never,
			egress as never,
			{ emitToSession: jest.fn() } as never,
			{} as never,
			{ finalizeRoomUsage: jest.fn() } as never,
			{} as never,
			{} as never,
			{} as never
		)
		;(service as unknown as { assertSessionChatAccess: jest.Mock }).assertSessionChatAccess = jest
			.fn()
			.mockResolvedValue(undefined)

		mockSelectLimitOnce([
			{
				id: "room-1",
				appointmentId: "apt-1",
				endedAt: null,
				recordingStoppedAt: null,
				recordingEgressId: null,
				livekitRoomName: "qlegal-apt-apt-1",
			},
		])
		mockSelectLimitOnce([{ appointmentPurpose: "consultation" }])

		const result = await service.startServerRecording(ctx, "room-1")

		expect(result).toMatchObject({
			recordingActive: false,
			reason: "skipped",
			message: expect.stringContaining("consultation"),
		})
		expect(startRoomRecording).not.toHaveBeenCalled()
	})
})

describe("SessionsService endRoomForAppointment", () => {
	const events = { emitToSession: jest.fn() }
	const livekitUsage = { finalizeRoomUsage: jest.fn().mockResolvedValue(undefined) }

	function baseRoomRow() {
		return {
			id: "room-1",
			appointmentId: "apt-1",
			endedAt: null,
			recordingEgressId: null,
			recordingStoppedAt: null,
			recordingFileObjectId: null,
			recordingStartedAt: null,
			livekitRoomName: "qlegal-apt-apt-1",
		}
	}

	function baseAppointmentRow() {
		return {
			id: "apt-1",
			enpUserId: "enp-1",
			clientUserId: "client-1",
			sessionMode: "remote",
			appointmentPurpose: "notarization",
			kind: "standard",
			clientRecordingRequested: false,
			enpRecordingRequested: false,
		}
	}

	beforeEach(() => {
		jest.clearAllMocks()
		mockDb.select.mockReset()
		mockDb.insert.mockReset()
		mockDb.update.mockReset()
	})

	it("deletes the LiveKit room with the room's livekitRoomName after endedAt is written", async () => {
		const deleteRoom = jest.fn().mockResolvedValue(undefined)
		const livekit = {
			livekitWsUrl: jest.fn().mockReturnValue("wss://livekit.example.com"),
			deleteRoom,
		}
		const service = new SessionsService(
			livekit as never,
			{} as never,
			events as never,
			{} as never,
			livekitUsage as never,
			{} as never,
			{} as never,
			{} as never
		)

		mockSelectLimitOnce([baseRoomRow()])
		mockSelectLimitOnce([baseAppointmentRow()])
		const { set, where } = mockUpdateWhereOnce()

		await service.endRoomForAppointment("apt-1")

		expect(set).toHaveBeenCalledWith(expect.objectContaining({ endedAt: expect.any(Date) }))
		expect(deleteRoom).toHaveBeenCalledWith("qlegal-apt-apt-1")
		// The room delete must happen only after the endedAt write's `where` clause has run.
		expect(where.mock.invocationCallOrder[0]).toBeLessThan(deleteRoom.mock.invocationCallOrder[0]!)
	})

	it("logs a warning and still resolves when deleteRoom rejects", async () => {
		const deleteRoom = jest.fn().mockRejectedValue(new Error("room not found"))
		const livekit = {
			livekitWsUrl: jest.fn().mockReturnValue("wss://livekit.example.com"),
			deleteRoom,
		}
		const service = new SessionsService(
			livekit as never,
			{} as never,
			events as never,
			{} as never,
			livekitUsage as never,
			{} as never,
			{} as never,
			{} as never
		)
		const warnSpy = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)

		mockSelectLimitOnce([baseRoomRow()])
		mockSelectLimitOnce([baseAppointmentRow()])
		mockUpdateWhereOnce()

		await expect(service.endRoomForAppointment("apt-1")).resolves.toBeUndefined()

		expect(deleteRoom).toHaveBeenCalledWith("qlegal-apt-apt-1")
		expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("room not found"))
		warnSpy.mockRestore()
	})

	it("skips deleteRoom when LiveKit is not configured", async () => {
		const deleteRoom = jest.fn()
		const livekit = {
			livekitWsUrl: jest.fn().mockReturnValue(undefined),
			deleteRoom,
		}
		const service = new SessionsService(
			livekit as never,
			{} as never,
			events as never,
			{} as never,
			livekitUsage as never,
			{} as never,
			{} as never,
			{} as never
		)
		const warnSpy = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)

		mockSelectLimitOnce([baseRoomRow()])
		mockSelectLimitOnce([baseAppointmentRow()])
		mockUpdateWhereOnce()

		await service.endRoomForAppointment("apt-1")

		expect(deleteRoom).not.toHaveBeenCalled()
		expect(warnSpy).not.toHaveBeenCalledWith(expect.stringContaining("LiveKit deleteRoom"))
		warnSpy.mockRestore()
	})
})

describe("AppointmentsService consultation end-session source guard", () => {
	it("skips ENB readiness assert for consultation appointments", () => {
		const source = readFileSync(join(__dirname, "../appointments/appointments.service.ts"), "utf8")
		const start = source.indexOf('} else if (status === "ended") {')
		const end = source.indexOf("} else {", start + 1)
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)
		expect(method).toContain('appointmentPurpose ?? "notarization") === "consultation"')
		expect(method).toMatch(/if\s*\(\s*!isConsultation\s*\)[\s\S]*assertReadyToEndSession/)
	})
})
