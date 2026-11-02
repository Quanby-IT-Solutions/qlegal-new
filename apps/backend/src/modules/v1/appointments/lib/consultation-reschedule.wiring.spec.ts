import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("consultation reschedule wiring", () => {
	const source = readFileSync(join(__dirname, "../appointments.service.ts"), "utf8")
	const start = source.indexOf("async rescheduleConsultation(")
	const end = source.indexOf("private async notifyConsultationRescheduled", start)
	const body = source.slice(start, end)

	it("checks the consultation slot is open before the transaction, excluding itself", () => {
		expect(start).toBeGreaterThan(-1)
		expect(body).toMatch(
			/assertConsultationSlotsOpen\(\{\s*enpId: row\.enpUserId,\s*slots: \[input\.scheduledAt\],\s*durationMinutes: row\.durationMinutes,\s*excludeAppointmentId: appointmentId,\s*\}\)[\s\S]*db\.transaction/
		)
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
})
