import { readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * Guests stayed in REN meetings after the ENP ended because endRoom only marked
 * session_rooms.ended_at and never closed LiveKit / notified the session WS room.
 */
describe("endRoomForAppointment closes LiveKit for remaining guests", () => {
	const source = readFileSync(join(__dirname, "../sessions.service.ts"), "utf8")
	const start = source.indexOf("async endRoomForAppointment(")
	const end = source.indexOf("async lobbyCheck(", start)
	const endRoomSource = source.slice(start, end)

	it("emits session:ended to the WS session room", () => {
		expect(endRoomSource).toContain('emitToSession(room.id, "session:ended"')
	})

	it("includes a completed-or-rescheduled reason on session:ended", () => {
		expect(endRoomSource).toContain('opts?: { reason?: "completed" | "rescheduled" }')
		expect(endRoomSource).toContain("reason,")
	})

	it("deletes the LiveKit room so connected guests disconnect", () => {
		expect(endRoomSource).toContain("this.livekit.deleteRoom(room.livekitRoomName)")
	})
})
