import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("NotarizationLogsService sumQreditsByEnp", () => {
	const serviceSource = readFileSync(join(__dirname, "notarization-logs.service.ts"), "utf8")

	it("aligns summary Qredits with Accounting billable-at and ended-session rules", () => {
		expect(serviceSource).toContain("qreditUsageBillableAt")
		expect(serviceSource).toContain("qreditUsageEndedSessionFilter")
		expect(serviceSource).toContain("APPOINTMENT_QREDIT_CHARGE_TYPES")
		expect(serviceSource).toContain("notarizationLogEmailNotExcluded")
		expect(serviceSource).toMatch(
			/sumQreditsByEnp[\s\S]*qreditUsageBillableAt[\s\S]*Asia\/Manila/
		)
		expect(serviceSource).toMatch(/sumQreditsByEnp[\s\S]*qreditUsageEndedSessionFilter\(\)/)
		expect(serviceSource).toMatch(/sumQreditsByEnp[\s\S]*notarizationLogEmailNotExcluded/)
	})

	it("does not sum Qredits from registry-act-linked appointments alone", () => {
		const sumFn = serviceSource.slice(
			serviceSource.indexOf("private async sumQreditsByEnp"),
			serviceSource.indexOf("private async selectRows")
		)
		expect(sumFn).not.toContain("registryActs.appointmentId")
		expect(sumFn).not.toContain("selectDistinct")
		expect(sumFn).toContain("ne(clientTokenLedger.amountTokens, 0)")
	})

	it("keeps per-row appointment charge detail separate from the summary KPI", () => {
		expect(serviceSource).toContain("loadQreditsConsumedByAppointment")
		expect(serviceSource).toContain("summarizeAppointmentQreditCharges")
	})
})
