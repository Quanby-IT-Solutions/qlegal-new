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
		expect(reviewSource.match(/assertNotarizationSlotsOpen\(/g)?.length).toBeGreaterThanOrEqual(4)
		expect(appointmentsSource.match(/assertNotarizationSlotsOpen\(/g)?.length).toBeGreaterThanOrEqual(
			1
		)
		expect(CONSULTATION_SLOT_TAKEN_MESSAGE).toContain("no longer available")
	})
})
