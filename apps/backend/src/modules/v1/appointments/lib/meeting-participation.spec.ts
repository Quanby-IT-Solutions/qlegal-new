import { ORPCError } from "@orpc/server"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { isMeetingSigningParticipant } from "@/modules/v1/sessions/lib/is-assigned-meeting-signer"
import { secretaryCanActForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"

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

jest.mock("@/modules/v1/secretary/lib/secretary-can-act-for-enp", () => ({
	secretaryCanActForEnp: jest.fn(async () => false),
}))

jest.mock("@/modules/v1/sessions/lib/is-assigned-meeting-signer", () => ({
	isMeetingSigningParticipant: jest.fn(async () => false),
}))

function createCtx(userId: string): QlegalSessionContext {
	return { userId } as QlegalSessionContext
}

function createAppointment(overrides?: {
	id?: string
	enpUserId?: string
	clientUserId?: string
	kind?: string
	sessionMode?: string
}) {
	return {
		id: "apt-1",
		enpUserId: "enp-1",
		clientUserId: "client-1",
		kind: "quicksign",
		sessionMode: "in_person",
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
		;(secretaryCanActForEnp as jest.Mock).mockReset()
		;(secretaryCanActForEnp as jest.Mock).mockResolvedValue(false)
		;(isMeetingSigningParticipant as jest.Mock).mockReset()
		;(isMeetingSigningParticipant as jest.Mock).mockResolvedValue(false)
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

	it("allows an assigned secretary without querying guests", async () => {
		;(secretaryCanActForEnp as jest.Mock).mockResolvedValue(true)

		await expect(
			assertMeetingParticipantAccess(createCtx("secretary-1"), createAppointment())
		).resolves.toBeUndefined()
		expect(secretaryCanActForEnp).toHaveBeenCalledWith("secretary-1", "enp-1")
		expect(db.select).not.toHaveBeenCalled()
	})

	it("allows an IEN witness / MSR assignee without a session room guest row", async () => {
		;(isMeetingSigningParticipant as jest.Mock).mockResolvedValue(true)

		await expect(
			assertMeetingParticipantAccess(createCtx("witness-1"), createAppointment())
		).resolves.toBeUndefined()
		expect(isMeetingSigningParticipant).toHaveBeenCalled()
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
	})

	it("allows joined session-room guests", async () => {
		mockSelectLimit([{ id: "room-1" }])
		mockSelectLimit([{ userId: "guest-1" }])

		await expect(
			assertMeetingParticipantAccess(createCtx("guest-1"), createAppointment())
		).resolves.toBeUndefined()
	})

	it("throws ORPCError for forbidden access", async () => {
		mockSelectLimit([])

		await expect(
			assertMeetingParticipantAccess(createCtx("stranger"), createAppointment())
		).rejects.toBeInstanceOf(ORPCError)
	})
})
