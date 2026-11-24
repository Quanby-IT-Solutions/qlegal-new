import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("finalizeCancellation IEN quicksign linkage", () => {
	const source = readFileSync(join(__dirname, "..", "appointments.service.ts"), "utf8")

	it("cancels linked QuickSign projects when an appointment is cancelled", () => {
		expect(source).toMatch(/private async finalizeCancellation\(/)
		expect(source).toMatch(/update\(quicksignProjects\)/)
		expect(source).toMatch(/status:\s*"cancelled"/)
		expect(source).toMatch(/eq\(quicksignProjects\.appointmentId,\s*row\.id\)/)
		expect(source).toMatch(/documentReviewRequestFiles/)
	})
	it("also cancels pre-finalize projects through the same ENP/client review booking", () => {
		const body = source.slice(
			source.indexOf("private async finalizeCancellation("),
			source.indexOf("/** Paid/confirmed", source.indexOf("private async finalizeCancellation("))
		)
		expect(body).toMatch(/const reviewProjects = db/)
		expect(body).toMatch(/eq\(documentReviewRequests\.approvedAppointmentId, row\.id\)/)
		expect(body).toMatch(/eq\(documentReviewRequests\.quoteAppointmentId, row\.id\)/)
		expect(body).toMatch(/eq\(documentReviewRequests\.enpUserId, row\.enpUserId\)/)
		expect(body).toMatch(/eq\(documentReviewRequests\.clientUserId, row\.clientUserId\)/)
		expect(body).toMatch(/isNull\(quicksignProjects\.appointmentId\)/)
		expect(body).toMatch(/inArray\(quicksignProjects\.id, reviewProjects\)/)
		expect(body).toMatch(/ne\(quicksignProjects\.status, "completed"\)/)
	})
	it("closes the approved IEN review so /appointments stops offering Open IEN session", () => {
		const body = source.slice(
			source.indexOf("private async finalizeCancellation("),
			source.indexOf("/** Paid/confirmed", source.indexOf("private async finalizeCancellation("))
		)
		expect(body).toMatch(
			/cancelIenReviewRequestsForProjects\(\s*cancelledQuicksign\.map\(project => project\.id\),\s*\{ reason, now, appointmentId: row\.id \}/
		)
		// Must run before file links are cleared, or file-linked reviews are not found.
		expect(body.indexOf("cancelIenReviewRequestsForProjects(")).toBeLessThan(
			body.indexOf("set({ quicksignProjectId: null })")
		)
	})
	it("closes regular linked reviews so document reviews stop showing Scheduled", () => {
		const body = source.slice(source.indexOf("private async finalizeCancellation("))
		expect(body).toMatch(/cancelLinkedReviewRequestsForAppointment\(row\.id, reason, now\)/)
		expect(body).toMatch(/private async cancelLinkedReviewRequestsForAppointment\(/)
		expect(body).toMatch(/status: "cancelled"/)
		expect(body).toMatch(
			/inArray\(documentReviewRequests\.status, \["approved", "quote_sent", "pending"\]\)/
		)
		expect(body).toMatch(/document-review:updated/)
	})
})
