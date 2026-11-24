import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("consultation reschedule wiring", () => {
	const source = readFileSync(join(__dirname, "../appointments.service.ts"), "utf8")
	const start = source.indexOf("async rescheduleConsultation(")
	const end = source.indexOf("private async notifyConsultationRescheduled", start)
	const body = source.slice(start, end)

	it("does not assert consultation slot holds before the transaction", () => {
		expect(start).toBeGreaterThan(-1)
		expect(body).not.toMatch(/assertConsultationSlotsOpen/)
		expect(body).toMatch(/await db\.transaction/)
	})

	it("only updates confirmed or in-session rows and returns CONFLICT when none updated", () => {
		expect(body).toMatch(
			/\.update\(appointments\)[\s\S]*inArray\(appointments\.status, \["confirmed", "in_session"\]\)[\s\S]*\.returning\([\s\S]*updated\.length === 0[\s\S]*ORPCError\("CONFLICT"/
		)
	})

	it("messages the client with the new time after the transaction", () => {
		expect(body).toMatch(/db\.transaction[\s\S]*notifyConsultationRescheduled\(/)
		expect(source).toMatch(
			/notifyConsultationRescheduled[\s\S]*wasLive[\s\S]*live consultation was ended[\s\S]*sendDirectTextMessage/
		)
	})

	it("closes the live room with rescheduled reason so the UI does not show Session complete", () => {
		expect(body).toMatch(
			/endRoomForAppointment\(appointmentId, \{ reason: "rescheduled" \}\)/
		)
	})
})
