import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

describe("PostpaidUsageBreakdown admin mode", () => {
	const source = readFileSync(join(__dirname, "postpaid-usage-breakdown.tsx"), "utf8")
	const accountingSource = readFileSync(
		join(__dirname, "../../admin/components/admin-qredit-usage-content.tsx"),
		"utf8"
	)

	it("supports read-only admin mode without waive or self navigation", () => {
		expect(source).toContain('mode?: "self" | "admin"')
		expect(source).toContain("useAdminEnpPostpaidPeriodsQuery")
		expect(source).toContain("useAdminEnpPostpaidUsageQuery")
		expect(source).toContain("fetchAdminEnpPostpaidStatementCsv")
		expect(source).toContain("fetchAdminEnpPostpaidStatementPdf")
		expect(source).toContain("!isAdmin ? (")
		expect(source).toContain("Back to Qredits")
		expect(source).toContain("Request waive")
	})

	it("opens monthly usage from Accounting Per ENP totals in a wide sheet", () => {
		expect(accountingSource).toContain("Monthly usage")
		expect(accountingSource).toContain("setMonthlyUsageEnp")
		expect(accountingSource).toContain('mode="admin"')
		expect(accountingSource).toContain("PostpaidUsageBreakdown")
		expect(accountingSource).toContain("sm:max-w-3xl")
		expect(accountingSource).not.toMatch(/Monthly usage[\s\S]{0,200}DialogContent/)
	})
})
