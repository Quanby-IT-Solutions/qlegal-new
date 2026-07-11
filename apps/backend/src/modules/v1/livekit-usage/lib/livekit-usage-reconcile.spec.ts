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
	},
}))

import { db } from "@/common/database/database.client"

import { reconcileParticipantSessionsFromRoom } from "./livekit-usage-reconcile"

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
})
