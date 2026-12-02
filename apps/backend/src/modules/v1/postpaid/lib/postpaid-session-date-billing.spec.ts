import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("postpaid session-date billing", () => {
	const serviceSource = readFileSync(join(__dirname, "../postpaid.service.ts"), "utf8")

	it("attaches statements by session billable date and ended-session rule", () => {
		expect(serviceSource).toContain("qreditUsageBillableAtCorrelated")
		expect(serviceSource).toContain("qreditUsageEndedSessionFilterCorrelated")
		// Oct-scheduled / Nov-posted rows use billableAt < periodEnd, not ledger createdAt.
		expect(serviceSource).toMatch(
			/createStatementsForPeriod[\s\S]*?lt\(qreditUsageBillableAtCorrelated, periodEnd\)/
		)
		expect(serviceSource).toMatch(
			/createStatementForWallet[\s\S]*?lt\(qreditUsageBillableAtCorrelated, periodEnd\)[\s\S]*?qreditUsageEndedSessionFilterCorrelated\(\)/
		)
	})

	it("scopes monthly usage free-cover windows to billableAt, not createdAt", () => {
		expect(serviceSource).toContain("gte(qreditUsageBillableAtCorrelated, scope.periodStart)")
		expect(serviceSource).toContain("lt(qreditUsageBillableAtCorrelated, scope.periodEnd)")
		expect(serviceSource).toMatch(
			/loadFreeUsageMonths[\s\S]*?to_char\(\(\$\{qreditUsageBillableAtCorrelated\}\) AT TIME ZONE 'Asia\/Manila'/
		)
	})

	it("scopes current unbilled usage to the current Manila billable month", () => {
		// Prior-month unattached postpaid / active waives must not roll into "This month (unbilled)".
		expect(serviceSource).toMatch(
			/Current: unbilled postpaid[\s\S]*?inBillablePeriod,[\s\S]*?or\(gt\(clientTokenLedger\.postpaidTokens, 0\), freeCovered, activeWaive\)/
		)
		expect(serviceSource).not.toMatch(
			/or\(gt\(clientTokenLedger\.postpaidTokens, 0\), and\(freeCovered, inBillablePeriod\), activeWaive\)/
		)
	})

	it("keeps invoice totals on postpaidTokens only (free cover not billed)", () => {
		// Statement totals still sum attached postpaidTokens; free cover is usage-only.
		expect(serviceSource).toContain(
			"const tokens = attached.reduce((sum, row) => sum + row.postpaidTokens, 0)"
		)
		expect(serviceSource).toContain("coveredByBalanceTokens")
		expect(serviceSource).toContain("postpaidOrFree")
	})
})
