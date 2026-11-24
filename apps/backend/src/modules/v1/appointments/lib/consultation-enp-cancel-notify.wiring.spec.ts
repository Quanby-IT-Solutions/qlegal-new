import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("consultation ENP cancel principal notify wiring", () => {
	const source = readFileSync(join(__dirname, "../appointments.service.ts"), "utf8")
	const finalizeStart = source.indexOf("private async finalizeCancellation(")
	const finalizeEnd = source.indexOf(
		"/** Cancel quotes whose ENP-set payment deadline",
		finalizeStart
	)
	const finalizeBody = source.slice(finalizeStart, finalizeEnd)

	it("emails the cancellation lifecycle after the status write", () => {
		expect(finalizeStart).toBeGreaterThan(-1)
		expect(finalizeBody).toMatch(
			/notifyAppointmentLifecycle\(updated,\s*"appointment_cancelled"[\s\S]*notifyEnp:\s*true/
		)
	})

	it("DMs the principal when the ENP cancels a consultation booking", () => {
		expect(finalizeBody).toMatch(
			/cancelledBy === "enp"[\s\S]*appointmentPurpose[\s\S]*consultation[\s\S]*notifyConsultationCancelledByEnp\(/
		)
		expect(source).toMatch(
			/notifyConsultationCancelledByEnp[\s\S]*Consultation cancelled[\s\S]*sendDirectTextMessage/
		)
	})

	it("passes appointmentPurpose into cancel lifecycle emails", () => {
		expect(source).toMatch(
			/notifyAppointmentLifecycle\([\s\S]*appointmentPurpose: row\.appointmentPurpose \?\? "notarization"/
		)
	})
})
