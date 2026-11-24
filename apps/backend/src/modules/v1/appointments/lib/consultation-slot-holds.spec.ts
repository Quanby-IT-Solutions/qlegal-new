import { readFileSync } from "node:fs"
import path from "node:path"

import { CONSULTATION_SLOT_TAKEN_MESSAGE } from "@repo/contracts"

describe("assertNotarizationSlotsOpen wiring", () => {
	it("is called from notarization create, send quote, accept, and appointment create", () => {
		const reviewSource = readFileSync(
			path.join(__dirname, "../../document-review-requests/document-review-requests.service.ts"),
			"utf8"
		)
		const appointmentsSource = readFileSync(
			path.join(__dirname, "../appointments.service.ts"),
			"utf8"
		)
		const holdsSource = readFileSync(path.join(__dirname, "consultation-slot-holds.ts"), "utf8")

		expect(reviewSource).toContain("assertNotarizationSlotsOpen")
		expect(appointmentsSource).toContain("assertNotarizationSlotsOpen")
		expect(holdsSource).toContain("CONSULTATION_SLOT_TAKEN_MESSAGE")
		expect(holdsSource).toContain("notarizationSlotConflicts")
		expect(holdsSource).toContain("sessionMode: input.sessionMode")
		expect(holdsSource).toContain("filterBookedHoldsForNotarizationLane")
		expect(reviewSource.match(/assertNotarizationSlotsOpen\(/g)?.length).toBeGreaterThanOrEqual(4)
		expect(appointmentsSource.match(/assertNotarizationSlotsOpen\(/g)?.length).toBeGreaterThanOrEqual(
			1
		)
		expect(reviewSource).toContain("sessionMode: input.sessionMode")
		expect(reviewSource).toContain("sessionMode: row.sessionMode")
		expect(appointmentsSource).toContain("sessionMode: input.sessionMode")
		expect(appointmentsSource).toContain("filterBookedForNotarizationLane")
		expect(CONSULTATION_SLOT_TAKEN_MESSAGE).toContain("no longer available")
		// sendQuote / acceptQuote / createRenMeetingFromReview must ignore the quote shell
		// so cash confirm does not self-conflict on the same scheduledAt.
		expect(reviewSource).toContain("excludeAppointmentId: row.quoteAppointmentId ?? undefined")
		expect(
			reviewSource.match(/excludeAppointmentId: row\.quoteAppointmentId \?\? undefined/g)?.length
		).toBeGreaterThanOrEqual(3)
		expect(holdsSource).toContain("excludeAppointmentId")
		// Unpaid quote shells must not hard-block overlapping QR / direct uploads.
		expect(holdsSource).toContain('"quote_sent"')
		expect(holdsSource).toContain('notInArray(appointments.status, ["cancelled", "declined", "quote_sent"])')
		expect(holdsSource).toContain('inArray(documentReviewRequests.status, ["pending"])')
		expect(holdsSource).not.toContain(
			'inArray(documentReviewRequests.status, ["pending", "quote_sent"])'
		)
	})
})
