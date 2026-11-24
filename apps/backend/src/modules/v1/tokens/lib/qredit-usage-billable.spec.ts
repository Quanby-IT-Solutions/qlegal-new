import { readFileSync } from "node:fs"
import { join } from "node:path"

import {
	BILLABLE_APPOINTMENT_STATUS,
	qreditUsageBillableAt,
	qreditUsageBillableAtCorrelated,
	qreditUsageEndedSessionFilter,
	qreditUsageEndedSessionFilterCorrelated,
} from "./qredit-usage-billable"

describe("qreditUsageBillable helpers", () => {
	const source = readFileSync(join(__dirname, "qredit-usage-billable.ts"), "utf8")

	it("bills ended sessions only by default", () => {
		expect(BILLABLE_APPOINTMENT_STATUS).toBe("ended")
		expect(source).toContain('export const BILLABLE_APPOINTMENT_STATUS = "ended"')
	})

	it("uses session scheduledAt when present, else ledger createdAt", () => {
		expect(qreditUsageBillableAt).toBeDefined()
		expect(qreditUsageBillableAtCorrelated).toBeDefined()
		expect(source).toMatch(
			/coalesce\(\$\{appointments\.scheduledAt\}, \$\{clientTokenLedger\.createdAt\}\)/
		)
		expect(source).toContain("qreditUsageBillableAtCorrelated")
	})

	it("keeps appointment-less charges while requiring ended for session charges", () => {
		expect(qreditUsageEndedSessionFilter()).toBeDefined()
		expect(qreditUsageEndedSessionFilterCorrelated()).toBeDefined()
		expect(source).toContain("isNull(appointments.id)")
		expect(source).toContain("eq(appointments.status, BILLABLE_APPOINTMENT_STATUS)")
		expect(source).toContain("isNull(clientTokenLedger.appointmentId)")
	})

	it("is wired into Accounting, Notarization logs, and postpaid statement billing", () => {
		const accounting = readFileSync(
			join(__dirname, "../../external-api/external-api.service.ts"),
			"utf8"
		)
		const logs = readFileSync(
			join(__dirname, "../../notarization-logs/notarization-logs.service.ts"),
			"utf8"
		)
		const postpaid = readFileSync(join(__dirname, "../../postpaid/postpaid.service.ts"), "utf8")
		expect(accounting).toContain("qreditUsageBillableAt")
		expect(accounting).toContain("qreditUsageEndedSessionFilter")
		expect(logs).toContain("qreditUsageBillableAt")
		expect(logs).toContain("qreditUsageEndedSessionFilter")
		expect(postpaid).toContain("qreditUsageBillableAtCorrelated")
		expect(postpaid).toContain("qreditUsageEndedSessionFilterCorrelated")
		expect(postpaid).not.toMatch(
			/createStatementsForPeriod[\s\S]{0,800}lt\(clientTokenLedger\.createdAt, periodEnd\)/
		)
		expect(postpaid).toContain("gte(qreditUsageBillableAtCorrelated, scope.periodStart)")
		expect(postpaid).toContain("lt(qreditUsageBillableAtCorrelated, scope.periodEnd)")
	})
})
