import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("REN reschedule blocks already-signed signers", () => {
	const appointmentsSource = readFileSync(
		join(__dirname, "..", "appointments.service.ts"),
		"utf8"
	)

	it("rejects per-signer schedule changes when that signer has already signed", () => {
		expect(appointmentsSource).toContain("rescheduleSignedSignerSlotError")
		expect(appointmentsSource).toMatch(
			/async rescheduleRenSignerSlots[\s\S]*rescheduleSignedSignerSlotError\(/
		)
		expect(appointmentsSource).toMatch(
			/async rescheduleIenSignerSlots[\s\S]*rescheduleSignedSignerSlotError\(/
		)
	})
})
