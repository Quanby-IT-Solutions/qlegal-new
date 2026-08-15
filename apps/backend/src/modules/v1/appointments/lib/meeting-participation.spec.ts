import { ORPCError } from "@orpc/server"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { isHybridOfficeInvitee } from "@/modules/v1/sessions/lib/is-hybrid-office-invitee"

import { assertMeetingParticipantAccess } from "./meeting-participation"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		readonly code: string
		constructor(code: string, opts?: { message?: string }) {
			super(opts?.message ?? "ORPCError")
			this.code = code
		}
	},
}))

jest.mock("@repo/db/schema", () => ({
	sessionRooms: { id: "id", appointmentId: "appointmentId" },
	sessionRoomGuests: { userId: "userId", sessionRoomId: "sessionRoomId" },
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

jest.mock("@/modules/v1/sessions/lib/is-hybrid-office-invitee", () => ({
	isHybridOfficeInvitee: jest.fn(),
}))

function createCtx(userId: string): QlegalSessionContext {
	return { userId } as QlegalSessionContext
}

function createAppointment(overrides?: {
	id?: string
	enpUserId?: string
	clientUserId?: string
	sessionMode?: string
}) {
	return {
		id: "apt-1",
		enpUserId: "enp-1",
		clientUserId: "client-1",
		sessionMode: "remote",
		...overrides,
	} as Parameters<typeof assertMeetingParticipantAccess>[1]
}

function mockSelectLimit(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	;(db.select as jest.Mock).mockReturnValueOnce({ from })
}

describe("assertMeetingParticipantAccess", () => {
	beforeEach(() => {
		;(db.select as jest.Mock).mockReset()
		;(isHybridOfficeInvitee as jest.Mock).mockReset()
		;(isHybridOfficeInvitee as jest.Mock).mockResolvedValue(false)
	})

	it("allows the ENP without querying guests", async () => {
		await expect(
			assertMeetingParticipantAccess(createCtx("enp-1"), createAppointment())
		).resolves.toBeUndefined()
		expect(db.select).not.toHaveBeenCalled()
	})

	it("allows the client without querying guests", async () => {
		await expect(
			assertMeetingParticipantAccess(createCtx("client-1"), createAppointment())
		).resolves.toBeUndefined()
		expect(db.select).not.toHaveBeenCalled()
	})

	it("rejects strangers when no session room exists", async () => {
		mockSelectLimit([])

		await expect(
			assertMeetingParticipantAccess(createCtx("stranger"), createAppointment())
		).rejects.toMatchObject({
			code: "FORBIDDEN",
			message: "You cannot access this meeting",
		})
	})

	it("rejects strangers who are not room guests", async () => {
		mockSelectLimit([{ id: "room-1" }])
		mockSelectLimit([])

		await expect(
			assertMeetingParticipantAccess(createCtx("stranger"), createAppointment())
		).rejects.toMatchObject({
			code: "FORBIDDEN",
			message: "You cannot access this meeting",
		})
		expect(isHybridOfficeInvitee).not.toHaveBeenCalled()
	})

	it("allows joined session-room guests", async () => {
		mockSelectLimit([{ id: "room-1" }])
		mockSelectLimit([{ userId: "guest-1" }])

		await expect(
			assertMeetingParticipantAccess(createCtx("guest-1"), createAppointment())
		).resolves.toBeUndefined()
	})

	it("allows hybrid office invitees who never joined LiveKit", async () => {
		mockSelectLimit([{ id: "room-1" }])
		mockSelectLimit([])
		;(isHybridOfficeInvitee as jest.Mock).mockResolvedValue(true)

		await expect(
			assertMeetingParticipantAccess(
				createCtx("office-witness"),
				createAppointment({ sessionMode: "hybrid" })
			)
		).resolves.toBeUndefined()
		expect(isHybridOfficeInvitee).toHaveBeenCalledWith("apt-1", "office-witness")
	})

	it("throws ORPCError for forbidden access", async () => {
		mockSelectLimit([])

		await expect(
			assertMeetingParticipantAccess(createCtx("stranger"), createAppointment())
		).rejects.toBeInstanceOf(ORPCError)
	})
})
