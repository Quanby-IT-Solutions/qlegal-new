import { activeSessionConflictMessage } from "./active-session-guard"

describe("active session guard", () => {
	it("blocks a different unpaused session", () => {
		expect(
			activeSessionConflictMessage(
				{ appointmentId: "appointment-1", sessionRoomId: "room-1", meetingPausedAt: null },
				"room-2"
			)
		).toBe("You are already in another active session. Leave it before joining this session.")
	})

	it("allows the current room and paused rooms", () => {
		expect(
			activeSessionConflictMessage(
				{ appointmentId: "appointment-1", sessionRoomId: "room-1", meetingPausedAt: null },
				"room-1"
			)
		).toBeNull()
		expect(
			activeSessionConflictMessage(
				{ appointmentId: "appointment-1", sessionRoomId: "room-1", meetingPausedAt: new Date() },
				"room-2"
			)
		).toBeNull()
	})
})
