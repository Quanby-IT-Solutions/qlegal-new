import { readFileSync } from "node:fs"
import { join } from "node:path"
import { PgDialect } from "drizzle-orm/pg-core"

import type { ContentFilterService } from "@/common/content-filter/content-filter.service"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import * as expireIdentity from "@/modules/v1/auth-profile/lib/expire-enp-identity-if-needed"
import * as kycBypass from "@/modules/v1/auth-profile/lib/kyc-bypass"

import { checkGuestInviteBinding, findGuestInviteByToken } from "./lib/guest-invite-binding"
import { loadReviewManagedParticipants } from "./lib/is-review-managed-appointment"
import { relinkMeetingSignerEmail } from "./lib/relink-meeting-signer-email"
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
		pendingGuestInviteQchatMessages: table,
		users: table,
	}
})

jest.mock("@/config/env.config", () => ({
	env: { LIVEKIT_API_KEY: "test", LIVEKIT_API_SECRET: "test" },
	publicAppUrl: () => "http://localhost:3000",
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
	signerUsesIenSigningPath: (sessionMode: string, appearanceMode?: string | null) =>
		sessionMode === "in_person" || (sessionMode === "hybrid" && appearanceMode === "in_person"),
	signerUsesVideoMeeting: (sessionMode: string, appearanceMode?: string | null) =>
		(sessionMode === "remote" || sessionMode === "hybrid") &&
		!(sessionMode === "hybrid" && appearanceMode === "in_person"),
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
	nonEnpSessionSignerSlots: (slots: unknown[]) => slots,
	areSignerSchedulesShared: () => true,
}))

// The T-007 freeze reads the ENP's certificate from the db; these lobby tests mock db rows for
// other reads, so keep the freeze out of the way (the revocation integration spec covers it).
jest.mock("@/modules/v1/auth-profile/lib/assert-notarization-not-frozen", () => ({
	NOTARIZATION_UNAVAILABLE_MESSAGE:
		"Notarization is unavailable for this appointment right now. Contact support.",
	isAppointmentNotarizationFrozen: jest.fn().mockResolvedValue(false),
	assertAppointmentNotarizationNotFrozen: jest.fn().mockResolvedValue(undefined),
}))

jest.mock("./lib/is-review-managed-appointment", () => ({
	REVIEW_MANAGED_PARTICIPANTS_LOCKED_MESSAGE:
		"Participants are set on the quote and can no longer be changed.",
	loadReviewManagedParticipants: jest.fn().mockResolvedValue(null),
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
	},
}))

/**
 * The guest-invite binding reads invite rows directly, so the lobby tests below would have to
 * queue its selects in with their own. These tests cover lobbyCheck's branching, not the
 * binding rules themselves: the two entry points are stubbed per test and everything else
 * (token hashing, masking, minting) stays real.
 */
jest.mock("./lib/guest-invite-binding", () => ({
	...jest.requireActual("./lib/guest-invite-binding"),
	findGuestInviteByToken: jest.fn(),
	checkGuestInviteBinding: jest.fn(),
}))

jest.mock("./lib/guest-invite-intended-role", () => ({
	resolveGuestInviteIntendedRoleForUser: jest.fn().mockResolvedValue(null),
	resolveGuestInviteIntendedRoleForAppointment: jest.fn().mockResolvedValue(null),
}))

const mockFindGuestInviteByToken = findGuestInviteByToken as jest.MockedFunction<
	typeof findGuestInviteByToken
>
const mockCheckGuestInviteBinding = checkGuestInviteBinding as jest.MockedFunction<
	typeof checkGuestInviteBinding
>

const mockDb = db as unknown as {
	select: jest.Mock
	insert: jest.Mock
	update: jest.Mock
	delete: jest.Mock
}

function mockSelectLimitOnce(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const orderBy = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit, orderBy })
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
	return { from, where, limit, orderBy }
}

function mockInsertReturningOnce(rows: unknown[]) {
	const returning = jest.fn().mockResolvedValue(rows)
	const values = jest.fn().mockReturnValue({ returning })
	mockDb.insert.mockReturnValueOnce({ values })
	return { values, returning }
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
			{ assertCanMintLiveKitToken: jest.fn() } as never,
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
		{ assertCanMintLiveKitToken: jest.fn() } as never,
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

	it("starts a remote notarization countdown with the booked duration", () => {
		const source = readFileSync(join(__dirname, "sessions.service.ts"), "utf8")
		const start = source.indexOf("let meetingEndsAt = roomMeta.meetingEndsAt")
		const end = source.indexOf("if (isTimedRemoteMeeting) {", start)
		const timerSetup = source.slice(start, end)

		expect(timerSetup).toContain("roomMeta.durationMinutes")
		expect(timerSetup).toContain("REN_DEFAULT_DURATION_MINUTES")
		expect(timerSetup).not.toContain(": REN_MEETING_BLOCK_MS")
	})

	it("extends meetingEndsAt by the pause duration when the ENP rejoins", () => {
		const source = readFileSync(join(__dirname, "sessions.service.ts"), "utf8")
		const start = source.indexOf("async resumeMeeting(")
		const end = source.indexOf("private async finalizeActiveEgressRecording(", start)
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toContain("meetingEndsAtAfterPauseResume")
		expect(method).toContain("meetingEndsAt,")
		expect(method).toContain("meetingPausedAt: null")
	})

	it("reopens an ended session room so leftover duration can start a new timer", () => {
		const source = readFileSync(join(__dirname, "sessions.service.ts"), "utf8")
		const start = source.indexOf("async ensureRoomForAppointment(")
		const end = source.indexOf("async ensureRoomForGuestInvite(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toContain("if (existing.endedAt)")
		expect(method).toContain("endedAt: null")
		expect(method).toContain("meetingEndsAt: null")
		expect(method).toContain("timeBlocksCharged: 0")
		expect(method).toContain("extensionRequestedAt: null")
		expect(method).toContain("recordingEgressId: null")
		expect(method).toContain("recordingStartedAt: null")
		expect(method).toContain("recordingFileObjectId: null")
		expect(method).toContain("recordingStoppedAt: null")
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
			{ assertCanMintLiveKitToken: jest.fn() } as never,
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
		// resolveGuestSlotScheduledAt → no prior invite for this guest
		mockSelectLimitOnce([])
		;(service as unknown as { countSessionSignerSlots: jest.Mock }).countSessionSignerSlots = jest
			.fn()
			.mockResolvedValue(2)
		;(service as unknown as { mintGuestInviteToken: jest.Mock }).mintGuestInviteToken = jest
			.fn()
			.mockResolvedValue({ token: "guest-token", expiresAt: new Date("2030-01-01T00:00:00.000Z") })
		// The room token is still minted, but the link and the returned token are the invite's own.
		;(service as unknown as { issuePerInviteLinkToken: jest.Mock }).issuePerInviteLinkToken = jest
			.fn()
			.mockResolvedValue("invite-token")
		;(service as unknown as { buildGuestMeetingUrl: jest.Mock }).buildGuestMeetingUrl = jest
			.fn()
			.mockImplementation(
				(appointmentId: string, token: string) =>
					`http://localhost:3000/appointments/${appointmentId}/meeting?guest=${token}`
			)
		;(
			service as unknown as { registerInvitedGuestForSignerList: jest.Mock }
		).registerInvitedGuestForSignerList = jest.fn().mockResolvedValue(undefined)
		;(
			service as unknown as { resolveGuestSlotScheduledAt: jest.Mock }
		).resolveGuestSlotScheduledAt = jest
			.fn()
			.mockResolvedValue(new Date("2030-01-01T00:00:00.000Z"))

		const result = await service.inviteSessionGuest(ctx, {
			appointmentId: "apt-1",
			recipientEmail: "witness@example.com",
			intendedRole: "witness",
			sendEmail: false,
		})

		expect(result.guestInviteToken).toBe("invite-token")
		expect(result.joinMeetingUrl).toContain("guest=invite-token")
		expect(result.inviteKind).toBe("meeting")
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

	it("returns an IEN signing link for hybrid in-person guest invites", async () => {
		mockSelectLimitOnce([
			{
				id: "apt-hybrid",
				enpUserId: "enp-1",
				status: "confirmed",
				sessionMode: "hybrid",
				appointmentPurpose: "notarization",
				expectedSessionSignerCount: 4,
				sessionSignerRoles: ["enp", "principal", "witness"],
				clientUserId: "client-1",
				title: "Hybrid Affidavit",
			},
		])
		;(service as unknown as { ensureRoomForGuestInvite: jest.Mock }).ensureRoomForGuestInvite = jest
			.fn()
			.mockResolvedValue(undefined)
		mockSelectLimitOnce([{ id: "room-1", appointmentId: "apt-hybrid", endedAt: null }])
		mockSelectLimitOnce([])
		// resolveGuestSlotScheduledAt → no prior invite for this guest
		mockSelectLimitOnce([])
		;(service as unknown as { countSessionSignerSlots: jest.Mock }).countSessionSignerSlots = jest
			.fn()
			.mockResolvedValue(2)
		;(service as unknown as { mintGuestInviteToken: jest.Mock }).mintGuestInviteToken = jest
			.fn()
			.mockResolvedValue({ token: "guest-token", expiresAt: new Date("2030-01-01T00:00:00.000Z") })
		;(
			service as unknown as { buildHybridInPersonSigningInviteUrl: jest.Mock }
		).buildHybridInPersonSigningInviteUrl = jest
			.fn()
			.mockResolvedValue(
				"http://localhost:3000/appointments/apt-hybrid/ien-sign?role=witness&documentFileId=doc-1"
			)
		;(
			service as unknown as { registerInvitedGuestForSignerList: jest.Mock }
		).registerInvitedGuestForSignerList = jest.fn().mockResolvedValue(undefined)
		;(
			service as unknown as { resolveGuestSlotScheduledAt: jest.Mock }
		).resolveGuestSlotScheduledAt = jest
			.fn()
			.mockResolvedValue(new Date("2030-01-01T00:00:00.000Z"))

		const result = await service.inviteSessionGuest(ctx, {
			appointmentId: "apt-hybrid",
			recipientEmail: "witness@example.com",
			intendedRole: "witness",
			appearanceMode: "in_person",
			sendEmail: false,
		})

		expect(result.inviteKind).toBe("signing")
		expect(result.joinMeetingUrl).toContain("/ien-sign")
		expect(result.joinMeetingUrl).not.toContain("guest=")
		// IEN signers use a fixed URL; minting would overwrite the room's shared meeting token.
		expect(
			(service as unknown as { mintGuestInviteToken: jest.Mock }).mintGuestInviteToken
		).not.toHaveBeenCalled()
		expect(result.guestInviteToken).toBe("")
		expect(
			(service as unknown as { buildHybridInPersonSigningInviteUrl: jest.Mock })
				.buildHybridInPersonSigningInviteUrl
		).toHaveBeenCalledWith("apt-hybrid", "witness")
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

describe("SessionsService correctSessionGuestInviteEmail", () => {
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
		mockDb.update.mockReset()
		service = new SessionsService(
			{} as never,
			{} as never,
			{ emitToSession: jest.fn() } as never,
			{} as never,
			{ finalizeRoomUsage: jest.fn() } as never,
			{} as never,
			{ assertCanMintLiveKitToken: jest.fn() } as never,
			{} as never,
			{} as never,
			{} as never
		)
	})

	it("refuses when no invite exists for the current email", async () => {
		mockSelectLimitOnce([
			{
				id: "apt-1",
				enpUserId: "enp-1",
				status: "in_session",
				sessionMode: "remote",
				appointmentPurpose: "notarization",
				clientUserId: "client-1",
				title: "Affidavit",
			},
		])
		;(service as unknown as { prepareGuestInviteRoom: jest.Mock }).prepareGuestInviteRoom = jest
			.fn()
			.mockResolvedValue({ id: "room-1" })
		;(service as unknown as { findGuestInviteForEmail: jest.Mock }).findGuestInviteForEmail = jest
			.fn()
			.mockResolvedValue(null)

		await expect(
			service.correctSessionGuestInviteEmail(ctx, {
				appointmentId: "apt-1",
				currentEmail: "wrong@example.com",
				newEmail: "right@example.com",
				sendEmail: false,
			})
		).rejects.toMatchObject({
			code: "NOT_FOUND",
			message: expect.stringContaining("No guest invite"),
		})
	})

	it("updates the invite email and resends the join link", async () => {
		mockSelectLimitOnce([
			{
				id: "apt-1",
				enpUserId: "enp-1",
				status: "in_session",
				sessionMode: "remote",
				appointmentPurpose: "notarization",
				clientUserId: "client-1",
				title: "Affidavit",
			},
		])
		;(service as unknown as { prepareGuestInviteRoom: jest.Mock }).prepareGuestInviteRoom = jest
			.fn()
			.mockResolvedValue({ id: "room-1" })
		;(service as unknown as { findGuestInviteForEmail: jest.Mock }).findGuestInviteForEmail = jest
			.fn()
			.mockResolvedValueOnce({
				id: "invite-1",
				inviteeUserId: null,
				intendedRole: "witness",
				appearanceMode: null,
			})
			.mockResolvedValueOnce(null)
		mockSelectLimitOnce([])
		mockDb.update.mockReturnValue({
			set: () => ({
				where: () => Promise.resolve([]),
			}),
		})
		;(service as unknown as { deliverGuestInvite: jest.Mock }).deliverGuestInvite = jest
			.fn()
			.mockResolvedValue({
				guestInviteToken: "tok",
				expiresAt: "2030-01-01T00:00:00.000Z",
				joinMeetingUrl: "http://localhost/join",
				inviteKind: "meeting",
			})

		const result = await service.correctSessionGuestInviteEmail(ctx, {
			appointmentId: "apt-1",
			currentEmail: "Wrong@Example.com",
			newEmail: "Right@Example.com",
			sendEmail: true,
		})

		expect(result).toMatchObject({
			previousEmail: "wrong@example.com",
			newEmail: "right@example.com",
			inviteKind: "meeting",
		})
		expect(relinkMeetingSignerEmail).toHaveBeenCalledWith("apt-1", undefined, {
			oldEmail: "wrong@example.com",
			newEmail: "right@example.com",
		})
		expect(
			(service as unknown as { deliverGuestInvite: jest.Mock }).deliverGuestInvite
		).toHaveBeenCalledWith(
			expect.objectContaining({ id: "apt-1" }),
			"room-1",
			"enp-1",
			expect.objectContaining({
				recipientEmail: "right@example.com",
				intendedRole: "witness",
				sendEmail: true,
			})
		)
	})

	it("corrects an account-linked invite that never opened the link (guest seat from invite)", async () => {
		mockSelectLimitOnce([
			{
				id: "apt-1",
				enpUserId: "enp-1",
				status: "in_session",
				sessionMode: "remote",
				appointmentPurpose: "notarization",
				clientUserId: "client-1",
				title: "Affidavit",
			},
		])
		;(service as unknown as { prepareGuestInviteRoom: jest.Mock }).prepareGuestInviteRoom = jest
			.fn()
			.mockResolvedValue({ id: "room-1" })
		;(service as unknown as { findGuestInviteForEmail: jest.Mock }).findGuestInviteForEmail = jest
			.fn()
			.mockResolvedValueOnce({
				id: "invite-1",
				inviteeUserId: "guest-user-1",
				intendedRole: "principal",
				appearanceMode: "remote",
			})
			.mockResolvedValueOnce(null)
		mockSelectLimitOnce([]) // new email has no account yet
		mockDb.delete = jest.fn().mockReturnValue({
			where: () => Promise.resolve([]),
		})
		mockDb.update.mockReturnValue({
			set: () => ({
				where: () => Promise.resolve([]),
			}),
		})
		;(service as unknown as { deliverGuestInvite: jest.Mock }).deliverGuestInvite = jest
			.fn()
			.mockResolvedValue({
				guestInviteToken: "tok-2",
				expiresAt: "2030-01-01T00:00:00.000Z",
				joinMeetingUrl: "http://localhost/join",
				inviteKind: "meeting",
			})

		const result = await service.correctSessionGuestInviteEmail(ctx, {
			appointmentId: "apt-1",
			currentEmail: "ricardo@example.com",
			newEmail: "ricardo.correct@example.com",
			sendEmail: true,
		})

		expect(result).toMatchObject({
			previousEmail: "ricardo@example.com",
			newEmail: "ricardo.correct@example.com",
		})
		expect(mockDb.delete).toHaveBeenCalled()
		expect(
			(service as unknown as { deliverGuestInvite: jest.Mock }).deliverGuestInvite
		).toHaveBeenCalled()
	})
})

describe("SessionsService inviteSessionGuest on review-managed hybrid bookings", () => {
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
	const hybridApt = {
		id: "apt-hybrid",
		enpUserId: "enp-1",
		status: "confirmed",
		sessionMode: "hybrid",
		appointmentPurpose: "notarization",
		expectedSessionSignerCount: 4,
		sessionSignerRoles: ["enp", "principal", "witness"],
		clientUserId: "client-1",
		title: "Hybrid Affidavit",
	}
	const mockQuoteParticipants = loadReviewManagedParticipants as jest.Mock
	const quoteParticipants = [
		{ role: "witness", email: "witness@example.com", appearanceMode: "remote", modeEdited: false },
	]

	let service: SessionsService
	let deliver: jest.Mock

	beforeEach(() => {
		jest.clearAllMocks()
		mockDb.select.mockReset()
		mockDb.insert.mockReset()
		mockQuoteParticipants.mockResolvedValue(quoteParticipants)
		service = new SessionsService(
			{} as never,
			{} as never,
			{ emitToSession: jest.fn() } as never,
			{} as never,
			{ finalizeRoomUsage: jest.fn() } as never,
			{} as never,
			{ assertCanMintLiveKitToken: jest.fn() } as never,
			{} as never,
			{} as never,
			{} as never
		)
		;(service as unknown as { prepareGuestInviteRoom: jest.Mock }).prepareGuestInviteRoom = jest
			.fn()
			.mockResolvedValue({ id: "room-1", appointmentId: "apt-hybrid", endedAt: null })
		;(service as unknown as { countSessionSignerSlots: jest.Mock }).countSessionSignerSlots = jest
			.fn()
			.mockResolvedValue(2)
		deliver = jest.fn().mockResolvedValue({
			guestInviteToken: "guest-token",
			expiresAt: "2030-01-01T00:00:00.000Z",
			joinMeetingUrl: "http://localhost:3000/appointments/apt-hybrid/meeting?guest=guest-token",
			inviteKind: "meeting",
		})
		;(service as unknown as { deliverGuestInvite: jest.Mock }).deliverGuestInvite = deliver
	})

	afterAll(() => mockQuoteParticipants.mockResolvedValue(null))

	it("rejects adding a new guest once the quote set the participants", async () => {
		mockSelectLimitOnce([hybridApt])
		// No invite yet for this email.
		mockSelectLimitOnce([])

		await expect(
			service.inviteSessionGuest(ctx, {
				appointmentId: "apt-hybrid",
				recipientEmail: "new@example.com",
				intendedRole: "witness",
				appearanceMode: "remote",
				sendEmail: true,
			})
		).rejects.toMatchObject({
			code: "FORBIDDEN",
			message: "Participants are set on the quote and can no longer be changed.",
		})
		expect(mockQuoteParticipants).toHaveBeenCalledWith("apt-hybrid")
		expect(deliver).not.toHaveBeenCalled()
	})

	it("rejects re-inviting a quote participant with a different role", async () => {
		mockSelectLimitOnce([hybridApt])
		mockSelectLimitOnce([{ intendedRole: "witness", appearanceMode: "remote" }])

		await expect(
			service.inviteSessionGuest(ctx, {
				appointmentId: "apt-hybrid",
				recipientEmail: "Witness@Example.com",
				intendedRole: "principal",
				appearanceMode: "remote",
				sendEmail: true,
			})
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect(deliver).not.toHaveBeenCalled()
	})

	it("rejects re-inviting a quote participant with a different IEN/REN mode", async () => {
		mockSelectLimitOnce([hybridApt])
		mockSelectLimitOnce([{ intendedRole: "witness", appearanceMode: "remote" }])

		await expect(
			service.inviteSessionGuest(ctx, {
				appointmentId: "apt-hybrid",
				recipientEmail: "witness@example.com",
				intendedRole: "witness",
				appearanceMode: "in_person",
				sendEmail: true,
			})
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect(deliver).not.toHaveBeenCalled()
	})

	it("rejects a re-invite that leaves the mode out", async () => {
		mockSelectLimitOnce([hybridApt])
		mockSelectLimitOnce([{ intendedRole: "witness", appearanceMode: "remote" }])

		await expect(
			service.inviteSessionGuest(ctx, {
				appointmentId: "apt-hybrid",
				recipientEmail: "witness@example.com",
				intendedRole: "witness",
				sendEmail: true,
			})
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect(deliver).not.toHaveBeenCalled()
	})

	it("still resends the link to a quote participant with the same role and mode", async () => {
		mockSelectLimitOnce([hybridApt])
		mockSelectLimitOnce([{ intendedRole: "witness", appearanceMode: "remote" }])

		const result = await service.inviteSessionGuest(ctx, {
			appointmentId: "apt-hybrid",
			recipientEmail: "witness@example.com",
			intendedRole: "witness",
			appearanceMode: "remote",
			sendEmail: true,
		})

		expect(result.guestInviteToken).toBe("guest-token")
		expect(deliver).toHaveBeenCalledWith(
			hybridApt,
			"room-1",
			"enp-1",
			expect.objectContaining({ recipientEmail: "witness@example.com", appearanceMode: "remote" })
		)
	})

	it("sends a quote participant whose invite failed at payment their first link", async () => {
		mockSelectLimitOnce([hybridApt])
		// Provisioning removed the failed invite row, so there is no invite for this email.
		mockSelectLimitOnce([])

		const result = await service.inviteSessionGuest(ctx, {
			appointmentId: "apt-hybrid",
			recipientEmail: " Witness@Example.com ",
			intendedRole: "witness",
			appearanceMode: "remote",
			sendEmail: true,
		})

		expect(result.guestInviteToken).toBe("guest-token")
		expect(deliver).toHaveBeenCalledWith(
			hybridApt,
			"room-1",
			"enp-1",
			expect.objectContaining({ appearanceMode: "remote", intendedRole: "witness" })
		)
	})

	it("rejects a quote participant re-sent with a mode the quote did not set, even with no invite yet", async () => {
		mockSelectLimitOnce([hybridApt])
		mockSelectLimitOnce([])

		await expect(
			service.inviteSessionGuest(ctx, {
				appointmentId: "apt-hybrid",
				recipientEmail: "witness@example.com",
				intendedRole: "witness",
				appearanceMode: "in_person",
				sendEmail: true,
			})
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect(deliver).not.toHaveBeenCalled()
	})

	it("rejects an existing invite that is not on the quote, even with an unchanged role and mode", async () => {
		mockSelectLimitOnce([hybridApt])
		mockSelectLimitOnce([{ intendedRole: "witness", appearanceMode: "remote" }])

		await expect(
			service.inviteSessionGuest(ctx, {
				appointmentId: "apt-hybrid",
				recipientEmail: "someone-else@example.com",
				intendedRole: "witness",
				appearanceMode: "remote",
				sendEmail: true,
			})
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect(deliver).not.toHaveBeenCalled()
	})

	it("leaves non-review-managed hybrid bookings on the legacy invite path", async () => {
		mockQuoteParticipants.mockResolvedValue(null)
		mockSelectLimitOnce([hybridApt])
		mockSelectLimitOnce([])

		await service.inviteSessionGuest(ctx, {
			appointmentId: "apt-hybrid",
			recipientEmail: "new@example.com",
			intendedRole: "witness",
			appearanceMode: "in_person",
			sendEmail: true,
		})

		expect(deliver).toHaveBeenCalled()
	})
})

describe("SessionsService hybrid guest lobby check", () => {
	const ctx: QlegalSessionContext = {
		userId: "guest-1",
		sessionId: "session-1",
		role: "client",
		subOrgIds: [],
		complianceAuditAccess: false,
		activeContext: "personal" as const,
		activeSubOrgId: null,
		availableContexts: { personal: true, firm: null },
	}

	let service: SessionsService
	let internals: {
		verifyGuestInvite: jest.Mock
		hasHybridInPersonInviteForUser: jest.Mock
		hasMeetingInviteForUser: jest.Mock
		loadLobbyAppointmentMeta: jest.Mock
		assertAppointmentLivenessOk: jest.Mock
		loadDisplayName: jest.Mock
	}
	let mockKycBypassed: jest.SpyInstance
	let mockExpireIdentity: jest.SpyInstance

	afterEach(() => {
		mockKycBypassed.mockRestore()
		mockExpireIdentity.mockRestore()
	})

	beforeEach(() => {
		jest.clearAllMocks()
		mockDb.select.mockReset()
		service = new SessionsService(
			{} as never,
			{} as never,
			{ emitToSession: jest.fn() } as never,
			{} as never,
			{ finalizeRoomUsage: jest.fn() } as never,
			{} as never,
			{ assertCanMintLiveKitToken: jest.fn() } as never,
			{} as never,
			{} as never,
			{} as never
		)
		internals = service as unknown as typeof internals
		internals.verifyGuestInvite = jest.fn().mockResolvedValue("ok")
		internals.hasHybridInPersonInviteForUser = jest.fn().mockResolvedValue(false)
		internals.hasMeetingInviteForUser = jest.fn().mockResolvedValue(true)
		// These tests carry the room's shared `?guest=` token, not an invite's own secret, and
		// the signed-in account is the invitee — so the link resolves to no per-invite row and
		// the binding matches.
		mockFindGuestInviteByToken.mockResolvedValue(null)
		mockCheckGuestInviteBinding.mockResolvedValue({ kind: "match" })
		internals.loadLobbyAppointmentMeta = jest.fn().mockResolvedValue({
			appointmentTitle: "Hybrid",
			enpName: "ENP",
		})
		mockKycBypassed = jest.spyOn(kycBypass, "isKycBypassed").mockResolvedValue(false)
		mockExpireIdentity = jest
			.spyOn(expireIdentity, "expireIdentityIfNeeded")
			.mockResolvedValue(false)
		internals.assertAppointmentLivenessOk = jest.fn().mockResolvedValue({ ok: true })
		internals.loadDisplayName = jest.fn().mockResolvedValue("Guest")
	})

	function mockHybridInSession() {
		mockSelectLimitOnce([
			{
				id: "apt-1",
				status: "in_session",
				sessionMode: "hybrid",
				kind: "standard",
				enpUserId: "enp-1",
				clientUserId: "client-1",
				scheduledAt: new Date("2030-01-01T00:00:00.000Z"),
			},
		])
		mockSelectLimitOnce([
			{ id: "room-1", livekitRoomName: "room", endedAt: null, guestInviteIntendedRole: "witness" },
		])
	}

	it("refuses a guest with a valid room token once the ENP moved them to in-person", async () => {
		mockHybridInSession()
		internals.hasHybridInPersonInviteForUser.mockResolvedValue(true)

		const result = await service.lobbyCheck(ctx, {
			appointmentId: "apt-1",
			guestInviteToken: "shared-token",
		})

		expect(result).toEqual({ kind: "guest_invite_invalid" })
		expect(internals.hasHybridInPersonInviteForUser).toHaveBeenCalledWith("room-1", "guest-1")
	})

	it("admits a remote hybrid guest holding the valid room token", async () => {
		mockHybridInSession()
		mockSelectLimitOnce([{ id: "hv-1" }])

		const result = await service.lobbyCheck(ctx, {
			appointmentId: "apt-1",
			guestInviteToken: "shared-token",
		})

		expect(result.kind).toBe("ok")
		expect(internals.hasHybridInPersonInviteForUser).toHaveBeenCalledTimes(1)
	})

	it("admits a guest whose account has kyc_bypass but no HyperVerge row", async () => {
		mockHybridInSession()
		mockSelectLimitOnce([])
		mockKycBypassed.mockResolvedValue(true)

		const result = await service.lobbyCheck(ctx, {
			appointmentId: "apt-1",
			guestInviteToken: "shared-token",
		})

		expect(result).toMatchObject({
			kind: "ok",
			guestKycComplete: true,
			guestLivenessComplete: true,
		})
		expect(internals.assertAppointmentLivenessOk).toHaveBeenCalledWith("guest-1", "apt-1", {
			mode: "appointment",
		})
	})

	it("admits a guest with a verified profile but no HyperVerge row", async () => {
		mockHybridInSession()
		mockSelectLimitOnce([])
		mockSelectLimitOnce([])
		mockSelectLimitOnce([{ identityStatus: "verified" }])

		const result = await service.lobbyCheck(ctx, {
			appointmentId: "apt-1",
			guestInviteToken: "shared-token",
		})

		expect(result).toMatchObject({
			kind: "ok",
			guestKycComplete: true,
			guestLivenessComplete: true,
		})
	})

	it("refuses a guest with no HyperVerge row, no bypass and an unverified profile", async () => {
		mockHybridInSession()
		mockSelectLimitOnce([])
		mockSelectLimitOnce([])
		mockSelectLimitOnce([{ identityStatus: "unverified" }])

		const result = await service.lobbyCheck(ctx, {
			appointmentId: "apt-1",
			guestInviteToken: "shared-token",
		})

		expect(result.kind).toBe("identity_required")
	})

	it("refuses a KYC-complete guest who has not passed appointment liveness", async () => {
		mockHybridInSession()
		mockSelectLimitOnce([{ id: "hv-1" }])
		internals.assertAppointmentLivenessOk.mockResolvedValue({
			ok: false,
			detail: "Complete the session liveness check in the lobby before joining the meeting.",
		})

		const result = await service.lobbyCheck(ctx, {
			appointmentId: "apt-1",
			guestInviteToken: "shared-token",
		})

		expect(result).toEqual({
			kind: "identity_required",
			detail: "Complete the session liveness check in the lobby before joining the meeting.",
		})
	})

	it("hard-fails guest join when assertAppointmentLivenessOk returns not-ok (mocked)", async () => {
		// Real assertAppointmentLivenessOk short-circuits to ok for kyc_bypass via
		// isDevSessionLivenessBypass; this case documents lobbyCheck enforcing the assert result.
		mockHybridInSession()
		mockSelectLimitOnce([])
		mockKycBypassed.mockResolvedValue(true)
		internals.assertAppointmentLivenessOk.mockResolvedValue({
			ok: false,
			detail: "Complete the session liveness check in the lobby before joining the meeting.",
		})

		const result = await service.lobbyCheck(ctx, {
			appointmentId: "apt-1",
			guestInviteToken: "shared-token",
		})

		expect(result).toEqual({
			kind: "identity_required",
			detail: "Complete the session liveness check in the lobby before joining the meeting.",
		})
	})

	it("hard-requires guest appointment liveness before returning ok (source guard)", () => {
		const source = readFileSync(join(__dirname, "sessions.service.ts"), "utf8")
		const start = source.indexOf("async lobbyCheck(")
		const end = source.indexOf("async issueJoinToken(")
		const method = source.slice(start, end)
		expect(method).toMatch(/if \(!guestLiveness\.ok\)/)
		expect(method).toMatch(/kind: "identity_required"/)
		expect(method).toMatch(/mode: "appointment"/)
	})

	it("still refuses an in-person guest whose older token no longer matches", async () => {
		mockHybridInSession()
		internals.verifyGuestInvite.mockResolvedValue("invalid")
		internals.hasMeetingInviteForUser.mockResolvedValue(false)

		const result = await service.lobbyCheck(ctx, {
			appointmentId: "apt-1",
			guestInviteToken: "old-token",
		})

		expect(result).toEqual({ kind: "guest_invite_invalid" })
	})

	it("admits a logged-in invitee with no guest token when a meeting invite is on file", async () => {
		mockHybridInSession()
		mockSelectLimitOnce([{ id: "hv-1" }])
		internals.hasMeetingInviteForUser.mockResolvedValue(true)

		const result = await service.lobbyCheck(ctx, { appointmentId: "apt-1" })

		expect(result.kind).toBe("ok")
		expect(internals.verifyGuestInvite).not.toHaveBeenCalled()
		expect(internals.hasMeetingInviteForUser).toHaveBeenCalledWith("room-1", "guest-1", {
			id: "apt-1",
			status: "in_session",
			sessionMode: "hybrid",
			kind: "standard",
			enpUserId: "enp-1",
			clientUserId: "client-1",
			scheduledAt: expect.any(Date),
		})
	})

	it("refuses a logged-in user with no guest token and no invite on file", async () => {
		mockHybridInSession()
		internals.hasMeetingInviteForUser.mockResolvedValue(false)

		const result = await service.lobbyCheck(ctx, { appointmentId: "apt-1" })

		expect(result).toEqual({ kind: "forbidden" })
	})
})

describe("SessionsService assignUnsetHybridGuestsToRemote", () => {
	let service: SessionsService

	beforeEach(() => {
		jest.clearAllMocks()
		mockDb.select.mockReset()
		service = new SessionsService(
			{} as never,
			{} as never,
			{ emitToSession: jest.fn() } as never,
			{} as never,
			{ finalizeRoomUsage: jest.fn() } as never,
			{} as never,
			{ assertCanMintLiveKitToken: jest.fn() } as never,
			{} as never,
			{} as never,
			{} as never
		)
	})

	function mockUnsetInvites(rows: unknown[]) {
		const where = jest.fn().mockResolvedValue(rows)
		const from = jest.fn().mockReturnValue({ where })
		mockDb.select.mockReturnValueOnce({ from })
	}

	const hybridApt = { id: "apt-hybrid", enpUserId: "enp-1", sessionMode: "hybrid" } as never

	it("emails the meeting link to guests the ENP never gave a mode", async () => {
		mockSelectLimitOnce([{ id: "room-1", endedAt: null }])
		mockUnsetInvites([{ inviteeEmail: "witness@example.com", intendedRole: "witness" }])
		const deliver = jest.fn().mockResolvedValue(undefined)
		;(service as unknown as { deliverGuestInvite: jest.Mock }).deliverGuestInvite = deliver

		await expect(service.assignUnsetHybridGuestsToRemote(hybridApt)).resolves.toBe(1)
		expect(deliver).toHaveBeenCalledWith(hybridApt, "room-1", "enp-1", {
			recipientEmail: "witness@example.com",
			intendedRole: "witness",
			appearanceMode: "remote",
			sendEmail: true,
		})
	})

	it("does nothing for non-hybrid appointments", async () => {
		const deliver = jest.fn()
		;(service as unknown as { deliverGuestInvite: jest.Mock }).deliverGuestInvite = deliver

		await expect(
			service.assignUnsetHybridGuestsToRemote({ id: "a", sessionMode: "remote" } as never)
		).resolves.toBe(0)
		expect(deliver).not.toHaveBeenCalled()
	})

	it("keeps going when one guest's invite fails", async () => {
		mockSelectLimitOnce([{ id: "room-1", endedAt: null }])
		mockUnsetInvites([
			{ inviteeEmail: "a@example.com", intendedRole: "witness" },
			{ inviteeEmail: "b@example.com", intendedRole: "principal" },
		])
		const deliver = jest
			.fn()
			.mockRejectedValueOnce(new Error("smtp"))
			.mockResolvedValueOnce(undefined)
		;(service as unknown as { deliverGuestInvite: jest.Mock }).deliverGuestInvite = deliver

		await expect(service.assignUnsetHybridGuestsToRemote(hybridApt)).resolves.toBe(1)
		expect(deliver).toHaveBeenCalledTimes(2)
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

	beforeEach(() => {
		jest.clearAllMocks()
		mockDb.select.mockReset()
		mockDb.insert.mockReset()
		mockDb.update.mockReset()
	})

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
			{ assertCanMintLiveKitToken: jest.fn() } as never,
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

	it("starts a new recording when the previous egress ended while the ENP was away", async () => {
		const startRoomRecording = jest.fn().mockResolvedValue({
			egressId: "egress-2",
		})
		const getRoomRecording = jest.fn().mockResolvedValue({ status: 3, fileResults: [] })
		const egress = {
			isConfigured: () => true,
			startRoomRecording,
			getRoomRecording,
		}
		const service = new SessionsService(
			{} as never,
			egress as never,
			{ emitToSession: jest.fn() } as never,
			{} as never,
			{ finalizeRoomUsage: jest.fn() } as never,
			{} as never,
			{ assertCanMintLiveKitToken: jest.fn() } as never,
			{} as never,
			{} as never,
			{} as never
		)
		;(service as unknown as { assertSessionChatAccess: jest.Mock }).assertSessionChatAccess = jest
			.fn()
			.mockResolvedValue(undefined)
		;(
			service as unknown as { finalizeActiveEgressRecording: jest.Mock }
		).finalizeActiveEgressRecording = jest
			.fn()
			.mockResolvedValue({ fileObjectId: "file-1", finalized: true })

		mockSelectLimitOnce([
			{
				id: "room-1",
				appointmentId: "apt-1",
				endedAt: null,
				recordingStoppedAt: null,
				recordingEgressId: "egress-1",
				recordingFileObjectId: null,
				livekitRoomName: "qlegal-apt-apt-1",
			},
		])
		mockSelectLimitOnce([
			{
				id: "apt-1",
				enpUserId: "enp-1",
				clientUserId: "client-1",
				appointmentPurpose: "notarization",
				sessionMode: "remote",
				kind: "standard",
				clientRecordingRequested: false,
				enpRecordingRequested: true,
			},
		])
		const updateWhere = jest.fn(() => {
			const rows = [{ id: "room-1" }]
			const pending = Promise.resolve(rows) as Promise<unknown> & {
				returning: () => Promise<unknown>
			}
			pending.returning = () => Promise.resolve(rows)
			return pending
		})
		const updateSet = jest.fn().mockReturnValue({ where: updateWhere })
		mockDb.update.mockReturnValue({ set: updateSet })

		const result = await service.startServerRecording(ctx, "room-1")

		expect(getRoomRecording).toHaveBeenCalledWith("egress-1")
		expect(
			(service as unknown as { finalizeActiveEgressRecording: jest.Mock })
				.finalizeActiveEgressRecording
		).toHaveBeenCalled()
		expect(startRoomRecording).toHaveBeenCalledWith("qlegal-apt-apt-1")
		expect(result).toMatchObject({ reason: "started", recordingActive: true })

		// Three conditional writes, in order: free the old slot, claim it, record the egress id.
		const dialect = new PgDialect()
		const wheres = updateWhere.mock.calls.map(([clause]: unknown[]) =>
			dialect.sqlToQuery(clause as never)
		)
		expect(wheres).toHaveLength(3)
		const [release, claim, written] = wheres as [
			{ sql: string; params: unknown[] },
			{ sql: string; params: unknown[] },
			{ sql: string; params: unknown[] },
		]
		// release: only the slot that still holds the old egress id
		expect(release.params).toEqual(["id", "room-1", "recordingEgressId", "egress-1"])
		expect(release.sql).not.toContain("is null")
		// claim: room still open and no egress id stored, which is what makes it exclusive
		expect(claim.params).toEqual(["id", "room-1", "endedAt", "recordingEgressId"])
		expect(claim.sql.match(/is null/g)).toHaveLength(2)
		// final write: still the same claim, room still open
		const claimId = (updateSet.mock.calls[1]![0] as { recordingEgressId: string }).recordingEgressId
		expect(claimId).toMatch(/^claiming:/)
		expect(written.params).toEqual(["id", "room-1", "endedAt", "recordingEgressId", claimId])
		expect(updateSet.mock.calls[2]![0]).toMatchObject({
			recordingEgressId: "egress-2",
			recordingStoppedAt: null,
		})
	})
})

describe("SessionsService consultation location gate", () => {
	it("skips recent location audit for consultation appointments", () => {
		const source = readFileSync(join(__dirname, "sessions.service.ts"), "utf8")
		const start = source.indexOf("private async assertRecentAllowedLocation(")
		const end = source.indexOf("async enableGuestSigner(", start + 1)
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)
		expect(method).toContain('appointmentPurpose ?? "notarization") === "consultation"')
		expect(method).toMatch(
			/appointmentPurpose[\s\S]*=== "consultation"[\s\S]*return[\s\S]*hasRecentAllowedLocationAudit/
		)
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

describe("SessionsService deliverGuestInvite QChat", () => {
	const email = { sendQuicksignSessionInvite: jest.fn().mockResolvedValue(undefined) }
	const messages = { deliverGuestInviteLink: jest.fn().mockResolvedValue("sent") }
	let service: SessionsService

	const apt = {
		id: "apt-1",
		title: "Deed of Sale",
		sessionMode: "remote",
		clientUserId: "client-1",
		enpUserId: "enp-1",
	}

	beforeEach(() => {
		jest.clearAllMocks()
		service = new SessionsService(
			{} as never,
			{} as never,
			{ emitToSession: jest.fn() } as never,
			{} as never,
			{ finalizeRoomUsage: jest.fn() } as never,
			{} as never,
			{ assertCanMintLiveKitToken: jest.fn() } as never,
			email as never,
			{} as never,
			messages as never
		)
		;(
			service as unknown as { resolveGuestSlotScheduledAt: jest.Mock }
		).resolveGuestSlotScheduledAt = jest
			.fn()
			.mockResolvedValue(new Date("2026-11-20T02:00:00.000Z"))
		;(service as unknown as { mintGuestInviteToken: jest.Mock }).mintGuestInviteToken = jest
			.fn()
			.mockResolvedValue({
				token: "guest-tok",
				expiresAt: new Date("2026-11-21T00:00:00.000Z"),
			})
		// The emailed link carries the invite's own secret, not the room's shared token.
		;(service as unknown as { issuePerInviteLinkToken: jest.Mock }).issuePerInviteLinkToken = jest
			.fn()
			.mockResolvedValue("invite-tok")
		;(
			service as unknown as { registerInvitedGuestForSignerList: jest.Mock }
		).registerInvitedGuestForSignerList = jest.fn().mockResolvedValue(undefined)
		;(service as unknown as { loadDisplayNames: jest.Mock }).loadDisplayNames = jest
			.fn()
			.mockResolvedValue(new Map([["enp-1", "Atty. Enp"]]))
	})

	it("emails the invite and sends a QChat DM from the booking client", async () => {
		const result = await service.deliverGuestInvite(apt as never, "room-1", "enp-1", {
			recipientEmail: "witness@example.com",
			intendedRole: "witness",
		})

		expect(email.sendQuicksignSessionInvite).toHaveBeenCalledWith(
			"witness@example.com",
			expect.objectContaining({
				text: expect.stringContaining(
					"http://localhost:3000/appointments/apt-1/meeting?guest=invite-tok"
				),
			})
		)
		expect(messages.deliverGuestInviteLink).toHaveBeenCalledWith({
			senderUserId: "client-1",
			recipientEmail: "witness@example.com",
			appointmentId: "apt-1",
			appointmentTitle: "Deed of Sale",
			intendedRole: "witness",
			inviteKind: "meeting",
			joinUrl: "http://localhost:3000/appointments/apt-1/meeting?guest=invite-tok",
			rescheduled: undefined,
		})
		expect(result.joinMeetingUrl).toContain("guest=invite-tok")
		// The room's shared token must never be the one that goes out in the link.
		expect(result.joinMeetingUrl).not.toContain("guest-tok")
	})

	it("falls back to invitedByUserId when the appointment has no client", async () => {
		await service.deliverGuestInvite({ ...apt, clientUserId: null } as never, "room-1", "enp-1", {
			recipientEmail: "witness@example.com",
			intendedRole: "witness",
		})
		expect(messages.deliverGuestInviteLink).toHaveBeenCalledWith(
			expect.objectContaining({ senderUserId: "enp-1" })
		)
	})

	it("does not email or QChat when sendEmail is false", async () => {
		await service.deliverGuestInvite(apt as never, "room-1", "enp-1", {
			recipientEmail: "witness@example.com",
			intendedRole: "witness",
			appearanceMode: "in_person",
			sendEmail: false,
		})
		expect(email.sendQuicksignSessionInvite).not.toHaveBeenCalled()
		expect(messages.deliverGuestInviteLink).not.toHaveBeenCalled()
	})

	it("still returns the invite when QChat delivery fails after email", async () => {
		messages.deliverGuestInviteLink.mockRejectedValueOnce(new Error("qchat down"))
		await expect(
			service.deliverGuestInvite(apt as never, "room-1", "enp-1", {
				recipientEmail: "witness@example.com",
				intendedRole: "witness",
			})
		).resolves.toEqual(
			expect.objectContaining({
				joinMeetingUrl: "http://localhost:3000/appointments/apt-1/meeting?guest=invite-tok",
			})
		)
		expect(email.sendQuicksignSessionInvite).toHaveBeenCalled()
	})
})

jest.mock("./lib/relink-meeting-signer-email", () => ({
	relinkMeetingSignerEmail: jest.fn(async () => {}),
}))
