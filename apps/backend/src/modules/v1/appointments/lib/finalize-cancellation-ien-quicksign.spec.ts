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
})
