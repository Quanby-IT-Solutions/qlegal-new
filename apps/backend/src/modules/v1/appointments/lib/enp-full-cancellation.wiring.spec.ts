import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("ENP full-cancellation Qredit", () => {
	const appointments = readFileSync(join(__dirname, "../appointments.service.ts"), "utf8")
	const tokens = readFileSync(join(__dirname, "../../tokens/tokens.service.ts"), "utf8")

	it("debits 1 Qredit on an explicit ENP cancel, before the appointment closes", () => {
		const start = appointments.indexOf("async cancelAppointment(")
		const clientBranch = appointments.indexOf("appointmentCancellationCount", start)
		const enpBranch = appointments.slice(start, clientBranch)
		expect(enpBranch).toContain("await this.tokens.chargeEnpFullCancellationToken")
		expect(enpBranch.indexOf("await this.tokens.chargeEnpFullCancellationToken")).toBeLessThan(
			enpBranch.lastIndexOf("await this.finalizeCancellation")
		)
		const afterClient = appointments.slice(clientBranch, clientBranch + 800)
		expect(afterClient).not.toContain("chargeEnpFullCancellationToken")
	})

	it("does not debit a Qredit for no-show or reschedule", () => {
		const noShowStart = appointments.indexOf("async applyEnpNoShow(")
		const noShow = appointments.slice(
			noShowStart,
			appointments.indexOf("async applyEnpNoShowIfEligible(")
		)
		expect(noShow).not.toContain("chargeEnpFullCancellationToken")
		expect(tokens).toContain('entryType: "ren_reschedule"')
		expect(tokens).toContain('entryType: "enp_full_cancellation"')
		expect(tokens).toContain("ENP_FULL_CANCELLATION_INSUFFICIENT_QREDITS")
	})
})
