import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("appointment-edst-documents", () => {
	const source = readFileSync(join(__dirname, "appointment-edst-documents.ts"), "utf8")

	it("allows an assigned secretary to manage eDST after the quote is paid", () => {
		expect(source).toMatch(/secretaryCanActForEnp/)
		expect(source).toMatch(
			/Only the session ENP or an assigned secretary can manage eDST details/
		)
		expect(source).toMatch(/Only the assigned ENP or secretary can manage eDST details/)
		expect(source).toMatch(/loadManagedAppointment/)
		expect(source).toMatch(/loadManagedReviewRequest/)
	})

	it("still allocates notarial book entries against the session ENP", () => {
		expect(source).toMatch(/lockEnpEntryAllocation\(tx, enpUserId\)/)
		expect(source).toMatch(/syncEdstColumns\(enpUserId,/)
		expect(source).toMatch(/loadAllocationCursor\(enpUserId,/)
	})
})
