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

	it("paginates usage with Previous/Next for both modes at 10 rows per page", () => {
		expect(source).toContain("const [pageIndex, setPageIndex]")
		expect(source).toContain("loadedPages[pageIndex]?.items ?? []")
		expect(source).toContain("Previous")
		expect(source).toContain("Next")
		expect(source).toContain("Page {pageIndex + 1}")
		expect(source).not.toContain("Load more")
		expect(source).not.toContain("flatMap(page => page.items)")
		expect(source).toContain("usePostpaidUsageQuery({ statementId, periodKey }, 10, !isAdmin)")
		expect(source).toContain("billingScope")
		expect(source).toContain("periodOptionLabel")
		expect(source).toContain("Firm bill")
		expect(source).toContain("setPageIndex(0)")
	})

	it("labels firm periods in the admin period dropdown", () => {
		expect(source).toContain('firmTag = period.billingScope === "firm" ? " · firm" : ""')
		expect(source).toContain("usage:firm:")
		expect(source).toContain("periodOptionValue")
	})

	it("opens monthly usage from Accounting Per ENP totals in a centered dialog", () => {
		expect(accountingSource).toContain("Monthly usage")
		expect(accountingSource).toContain("setMonthlyUsageEnp")
		expect(accountingSource).toContain('mode="admin"')
		expect(accountingSource).toContain("PostpaidUsageBreakdown")
		expect(accountingSource).toContain("DialogContent")
		expect(accountingSource).toContain("sm:max-w-4xl")
		expect(accountingSource).toContain("max-h-[90vh]")
		expect(accountingSource).not.toContain("SheetContent")
		expect(accountingSource).not.toMatch(/\bside="right"/)
	})
})
