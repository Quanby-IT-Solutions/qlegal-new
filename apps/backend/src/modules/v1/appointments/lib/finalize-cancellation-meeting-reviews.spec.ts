import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("finalizeCancellation meeting-path (REN) reviews", () => {
	const source = readFileSync(join(__dirname, "..", "appointments.service.ts"), "utf8")

	function finalizeBody(): string {
		return source.slice(
			source.indexOf("private async finalizeCancellation("),
			source.indexOf("/** Paid/confirmed", source.indexOf("private async finalizeCancellation("))
		)
	}

	it("imports and calls cancelMeetingReviewRequestsForAppointment", () => {
		expect(source).toMatch(
			/import \{ cancelMeetingReviewRequestsForAppointment \} from "\.\.\/quicksign\/lib\/cancel-meeting-review-requests"/
		)
		const body = finalizeBody()
		expect(body).toMatch(/cancelMeetingReviewRequestsForAppointment\(/)
		expect(body).toMatch(/row\.parentAppointmentId/)
		expect(body).toMatch(/cancelledChildIds/)
		expect(body).toMatch(/document-review:updated/)
	})

	it("cascades cancel to open split-REN child appointments", () => {
		const body = finalizeBody()
		expect(body).toMatch(/eq\(appointments\.parentAppointmentId, row\.id\)/)
		expect(body).toMatch(
			/inArray\(appointments\.status, \["pending", "quote_sent", "confirmed", "in_session"\]\)/
		)
		expect(body).toMatch(/cancelledChildIds/)
		expect(body).toMatch(/endRoomForAppointment\(child\.id\)/)
	})

	it("still closes IEN quicksign reviews alongside meeting reviews", () => {
		const body = finalizeBody()
		expect(body).toMatch(/cancelIenReviewRequestsForProjects\(/)
		expect(body.indexOf("cancelIenReviewRequestsForProjects(")).toBeLessThan(
			body.indexOf("cancelMeetingReviewRequestsForAppointment(")
		)
	})
})
