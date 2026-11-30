import { db } from "@/common/database/database.client"
import { hasMeetingInviteForUser } from "@/modules/v1/sessions/lib/has-meeting-invite-for-user"

import { SessionLivenessService } from "./session-liveness.service"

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
		appointments: table,
		clientProfiles: table,
		commissionHearingOppositions: table,
		commissionHearingRooms: table,
		enpCommissionApplications: table,
		enpProfiles: table,
		hypervergeTransactions: table,
		livenessValidations: table,
		dailyLivenessValidations: table,
		sessionRoomGuestInvites: table,
		sessionRoomGuests: table,
		sessionRooms: table,
		subOrgs: table,
		users: table,
	}
})

jest.mock("@/config/env.config", () => ({
	env: {
		NODE_ENV: "test",
		CORS_ORIGINS: "http://localhost:3001",
		SESSION_DEV_RELAX_IDENTITY: "false",
	},
	publicAppUrl: "http://localhost:3001",
}))

jest.mock("@/modules/v1/auth-profile/lib/expire-enp-identity-if-needed", () => ({
	expireIdentityIfNeeded: jest.fn(async () => false),
}))

jest.mock("@/modules/v1/sessions/lib/is-dev-session-liveness-bypass", () => ({
	isDevSessionLivenessBypass: jest.fn().mockResolvedValue(false),
}))

jest.mock("@/modules/v1/platform-modules/lib/daily-liveness-module", () => ({
	isDailyLivenessModuleEnabled: jest.fn().mockResolvedValue(true),
}))

jest.mock("@/modules/v1/sessions/lib/is-assigned-meeting-signer", () => ({
	isMeetingSigningParticipant: jest.fn().mockResolvedValue(false),
}))

jest.mock("@/modules/v1/sessions/lib/has-meeting-invite-for-user", () => ({
	hasMeetingInviteForUser: jest.fn().mockResolvedValue(false),
}))

jest.mock("@/services/hyperverge/hyperverge-liveness.service", () => ({
	HypervergeLivenessService: class HypervergeLivenessService {},
	isSparseFailDecision: jest.fn(() => false),
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

const mockDb = db as unknown as {
	select: jest.Mock
}

const mockHasMeetingInvite = hasMeetingInviteForUser as jest.Mock

function mockSelectLimitOnce(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
	return { from, where, limit }
}

function mockSelectOrderByLimitOnce(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const orderBy = jest.fn().mockReturnValue({ limit })
	const where = jest.fn().mockReturnValue({ orderBy })
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
	return { from, where, orderBy, limit }
}

describe("SessionLivenessService.getSessionLivenessStatus", () => {
	const appointmentId = "11111111-1111-1111-1111-111111111111"
	const userId = "user-enp-1"
	const service = new SessionLivenessService({} as never)

	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("returns decision when latest validation is fail", async () => {
		const decision = {
			isLive: false,
			actionPassed: false,
			isApproved: false,
			message: "Liveness check failed: Face occlusion detected",
			qualityIssues: ["Face occlusion detected"],
			liveFaceValue: "no" as const,
			summaryAction: "fail" as const,
		}

		mockSelectLimitOnce([
			{
				id: appointmentId,
				clientUserId: "user-client-1",
				enpUserId: userId,
				kind: "standard",
			},
		])
		mockSelectOrderByLimitOnce([
			{
				id: "lv-fail-1",
				userId,
				appointmentId,
				transactionId: "TXN_FAIL_1",
				status: "fail",
				decisionJson: decision,
				createdAt: new Date("2026-08-11T10:00:00.000Z"),
			},
		])

		const result = await service.getSessionLivenessStatus(userId, appointmentId)

		expect(result).toEqual({
			isVerified: false,
			verifiedAt: null,
			transactionId: "TXN_FAIL_1",
			decision,
		})
	})

	it("returns decision when latest validation is pass", async () => {
		const decision = {
			isLive: true,
			actionPassed: true,
			isApproved: true,
			message: "Liveness verification successful.",
			qualityIssues: [],
			liveFaceValue: "yes" as const,
			summaryAction: "pass" as const,
		}

		mockSelectLimitOnce([
			{
				id: appointmentId,
				clientUserId: "user-client-1",
				enpUserId: userId,
				kind: "standard",
			},
		])
		mockSelectOrderByLimitOnce([
			{
				id: "lv-pass-1",
				userId,
				appointmentId,
				transactionId: "TXN_PASS_1",
				status: "pass",
				decisionJson: decision,
				createdAt: new Date("2026-08-11T11:00:00.000Z"),
			},
		])

		const result = await service.getSessionLivenessStatus(userId, appointmentId)

		expect(result).toEqual({
			isVerified: true,
			verifiedAt: "2026-08-11T11:00:00.000Z",
			transactionId: "TXN_PASS_1",
			decision,
		})
	})

	it("returns null decision when no completed attempt exists", async () => {
		mockSelectLimitOnce([
			{
				id: appointmentId,
				clientUserId: "user-client-1",
				enpUserId: userId,
				kind: "standard",
			},
		])
		mockSelectOrderByLimitOnce([])

		const result = await service.getSessionLivenessStatus(userId, appointmentId)

		expect(result).toEqual({
			isVerified: false,
			verifiedAt: null,
			transactionId: null,
			decision: null,
		})
	})
})

describe("SessionLivenessService guest access with a stale invite link", () => {
	const appointmentId = "22222222-2222-2222-2222-222222222222"
	const guestUserId = "user-guest-1"
	const service = new SessionLivenessService({} as never)
	const hybridApt = {
		id: appointmentId,
		clientUserId: "user-client-1",
		enpUserId: "user-enp-1",
		kind: "standard",
		sessionMode: "hybrid",
	}

	/** Appointment, room, no sessionRoomGuests row yet. */
	function mockGuestWithoutRosterRow() {
		mockSelectLimitOnce([hybridApt])
		mockSelectLimitOnce([{ id: "room-1" }])
		mockSelectLimitOnce([])
	}

	beforeEach(() => {
		mockDb.select.mockReset()
		mockHasMeetingInvite.mockReset()
	})

	it("lets an invited remote signer through when the room token was replaced", async () => {
		mockGuestWithoutRosterRow()
		mockHasMeetingInvite.mockResolvedValueOnce(true)
		mockSelectOrderByLimitOnce([])

		const result = await service.getSessionLivenessStatus(guestUserId, appointmentId, "stale-token")

		expect(result.isVerified).toBe(false)
		expect(mockHasMeetingInvite).toHaveBeenCalledWith("room-1", guestUserId, "hybrid")
	})

	it("refuses a signed-in user with a stale token and no invite for this room", async () => {
		mockGuestWithoutRosterRow()
		mockHasMeetingInvite.mockResolvedValueOnce(false)
		// Token verify path: room invite token row that does not match the provided token.
		mockSelectLimitOnce([{ hash: "00", exp: new Date(Date.now() + 60_000) }])
		// Per-invite lookup: a stale token is no invite's own secret either.
		mockSelectLimitOnce([])

		await expect(
			service.getSessionLivenessStatus(guestUserId, appointmentId, "stale-token")
		).rejects.toMatchObject({ code: "FORBIDDEN" })
	})

	it("refuses a non-invitee holding a live per-invite link with the mismatch code", async () => {
		mockGuestWithoutRosterRow()
		mockHasMeetingInvite.mockResolvedValueOnce(false)
		// Room token does not match...
		mockSelectLimitOnce([{ hash: "00", exp: new Date(Date.now() + 60_000) }])
		// ...but the link is some invite's own secret, held by an account that was not invited.
		mockSelectLimitOnce([{ id: "invite-1", inviteeEmail: "witness@example.com" }])

		await expect(
			service.getSessionLivenessStatus(guestUserId, appointmentId, "someone-elses-link")
		).rejects.toMatchObject({
			code: "FORBIDDEN",
			data: { code: "GUEST_INVITE_ACCOUNT_MISMATCH" },
		})
	})

	it("lets a logged-in invitee through without a guest link (Transactions lobby)", async () => {
		mockSelectLimitOnce([hybridApt])
		mockSelectLimitOnce([{ id: "room-1" }])
		mockSelectLimitOnce([])
		mockHasMeetingInvite.mockResolvedValueOnce(true)
		mockSelectOrderByLimitOnce([])

		const result = await service.getSessionLivenessStatus(guestUserId, appointmentId)

		expect(result.isVerified).toBe(false)
		expect(mockHasMeetingInvite).toHaveBeenCalledWith("room-1", guestUserId, "hybrid")
	})

	it("refuses a signed-in user with no guest link and no invite for this room", async () => {
		mockSelectLimitOnce([hybridApt])
		mockSelectLimitOnce([{ id: "room-1" }])
		mockSelectLimitOnce([])
		mockHasMeetingInvite.mockResolvedValueOnce(false)

		await expect(
			service.getSessionLivenessStatus(guestUserId, appointmentId)
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect(mockHasMeetingInvite).toHaveBeenCalledWith("room-1", guestUserId, "hybrid")
	})
})
