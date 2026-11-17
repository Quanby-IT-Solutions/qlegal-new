import { db } from "@/common/database/database.client"

import {
	cappedReconcileLeftAt,
	reconcileParticipantSessionsFromRoom,
} from "./livekit-usage-reconcile"

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
	},
}))

jest.mock("@repo/db/schema", () => ({
	appointments: {
		id: "appointments.id",
		enpUserId: "appointments.enp_user_id",
		clientUserId: "appointments.client_user_id",
	},
	livekitParticipantSessions: {
		sessionRoomId: "livekit_participant_sessions.session_room_id",
		participantUserId: "livekit_participant_sessions.participant_user_id",
	},
	sessionRoomGuests: {
		sessionRoomId: "session_room_guests.session_room_id",
		userId: "session_room_guests.user_id",
	},
	sessionRooms: {
		id: "session_rooms.id",
		appointmentId: "session_rooms.appointment_id",
		startedAt: "session_rooms.started_at",
		endedAt: "session_rooms.ended_at",
		meetingEndsAt: "session_rooms.meeting_ends_at",
	},
}))

describe("cappedReconcileLeftAt", () => {
	const startedAt = new Date("2026-07-10T15:33:30Z")

	it("returns endedAt when the span is within limits", () => {
		const endedAt = new Date("2026-07-10T16:03:30Z")
		const meetingEndsAt = new Date("2026-07-10T16:03:30Z")
		expect(cappedReconcileLeftAt(startedAt, endedAt, meetingEndsAt).getTime()).toBe(
			endedAt.getTime()
		)
	})

	it("clamps to meetingEndsAt + 30m grace when a stale room ran long", () => {
		// Room reused ~35h later; ended_at is far past the scheduled end.
		const endedAt = new Date("2026-07-12T02:44:36Z")
		const meetingEndsAt = new Date("2026-07-10T16:03:30Z")
		const capped = cappedReconcileLeftAt(startedAt, endedAt, meetingEndsAt)
		expect(capped.getTime()).toBe(meetingEndsAt.getTime() + 30 * 60_000)
	})

	it("applies a 2h hard cap when meetingEndsAt is unknown", () => {
		const endedAt = new Date("2026-07-12T02:44:36Z")
		const capped = cappedReconcileLeftAt(startedAt, endedAt, null)
		expect(capped.getTime()).toBe(startedAt.getTime() + 2 * 60 * 60_000)
	})

	it("never returns before startedAt", () => {
		const endedAt = new Date("2026-07-10T15:00:00Z")
		expect(cappedReconcileLeftAt(startedAt, endedAt, null).getTime()).toBe(startedAt.getTime())
	})
})

describe("reconcileParticipantSessionsFromRoom", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("synthesizes ENP + client spans from room duration when webhooks were missed", async () => {
		const startedAt = new Date("2026-07-13T10:00:00Z")
		const endedAt = new Date("2026-07-13T10:30:00Z")

		const roomLimit = jest.fn().mockResolvedValue([
			{
				id: "room-1",
				appointmentId: "apt-1",
				startedAt,
				endedAt,
				enpUserId: "enp-1",
				clientUserId: "client-1",
			},
		])
		const roomWhere = jest.fn().mockReturnValue({ limit: roomLimit })
		const roomInnerJoin = jest.fn().mockReturnValue({ where: roomWhere })
		const roomFrom = jest.fn().mockReturnValue({ innerJoin: roomInnerJoin })

		const existingWhere = jest.fn().mockResolvedValue([])
		const existingFrom = jest.fn().mockReturnValue({ where: existingWhere })

		const guestsWhere = jest.fn().mockResolvedValue([])
		const guestsFrom = jest.fn().mockReturnValue({ where: guestsWhere })

		const values = jest.fn().mockResolvedValue(undefined)
		const insert = jest.fn().mockReturnValue({ values })

		;(db.select as jest.Mock)
			.mockReturnValueOnce({ from: roomFrom })
			.mockReturnValueOnce({ from: existingFrom })
			.mockReturnValueOnce({ from: guestsFrom })
		;(db.insert as jest.Mock).mockImplementation(insert)

		const created = await reconcileParticipantSessionsFromRoom("room-1")

		expect(created).toBe(2)
		expect(values).toHaveBeenCalledTimes(2)
		expect(values).toHaveBeenCalledWith(
			expect.objectContaining({
				participantUserId: "enp-1",
				participantRole: "enp",
				billableMinutes: 30,
				open: false,
			})
		)
		expect(values).toHaveBeenCalledWith(
			expect.objectContaining({
				participantUserId: "client-1",
				participantRole: "client",
				billableMinutes: 30,
			})
		)
	})

	it("runs every query on the executor it is given, never on the global db", async () => {
		const startedAt = new Date("2026-07-13T10:00:00Z")
		const endedAt = new Date("2026-07-13T10:30:00Z")
		const room = {
			id: "room-1",
			appointmentId: "apt-1",
			startedAt,
			endedAt,
			enpUserId: "enp-1",
			clientUserId: "client-1",
		}
		const rowsByCall = [[room], [], []]
		const values = jest.fn().mockResolvedValue(undefined)
		const select = jest.fn().mockImplementation(() => {
			const rows = rowsByCall.shift() ?? []
			const node: Record<string, unknown> = {}
			node.from = () => node
			node.innerJoin = () => node
			node.where = () => node
			node.limit = () => node
			node.then = (resolve: (value: unknown) => unknown, reject: (e: unknown) => unknown) =>
				Promise.resolve(rows).then(resolve, reject)
			return node
		})
		const tx = { select, insert: jest.fn().mockReturnValue({ values }) }

		const created = await reconcileParticipantSessionsFromRoom(
			"room-1",
			tx as unknown as Parameters<typeof reconcileParticipantSessionsFromRoom>[1]
		)

		expect(created).toBe(2)
		expect(select).toHaveBeenCalledTimes(3)
		expect(tx.insert).toHaveBeenCalledTimes(2)
		expect(db.select).not.toHaveBeenCalled()
		expect(db.insert).not.toHaveBeenCalled()
	})
})
