import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("REN reschedule keeps meeting signature schedules in sync", () => {
	const appointmentsSource = readFileSync(
		join(__dirname, "..", "appointments.service.ts"),
		"utf8"
	)

	it("updates meeting_signature_requests.scheduledAt when REN slots move", () => {
		expect(appointmentsSource).toContain("meetingSignatureScheduleUpdatesFromSlots")
		expect(appointmentsSource).toMatch(
			/async rescheduleRenSignerSlots[\s\S]*meetingSignatureScheduleUpdatesFromSlots\(/
		)
		expect(appointmentsSource).toMatch(
			/meetingSignatureScheduleUpdatesFromSlots\([\s\S]*update\(meetingSignatureRequests\)/
		)
	})

	it("reorders pending signingOrder from schedules after REN reschedule", () => {
		expect(appointmentsSource).toContain("meetingSignatureOrderUpdatesFromSchedules")
		expect(appointmentsSource).toContain("withMergedMeetingSignatureSchedules")
		expect(appointmentsSource).toMatch(
			/async rescheduleRenSignerSlots[\s\S]*meetingSignatureOrderUpdatesFromSchedules\(/
		)
		expect(appointmentsSource).toMatch(
			/meetingSignatureOrderUpdatesFromSchedules\([\s\S]*signingOrder: update\.signingOrder/
		)
		expect(appointmentsSource).toMatch(
			/async rescheduleRenSignerSlots[\s\S]*emitMeetingSigningUpdatedAfterReschedule\(/
		)
	})
})
