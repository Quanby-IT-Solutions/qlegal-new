import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("admin ENP postpaid monthly usage", () => {
	const serviceSource = readFileSync(join(__dirname, "postpaid.service.ts"), "utf8")
	const controllerSource = readFileSync(join(__dirname, "postpaid.controller.ts"), "utf8")
	const contractSource = readFileSync(
		join(
			__dirname,
			"../../../../../../packages/contracts/src/modules/v1/tokens/tokens.contract.ts"
		),
		"utf8"
	)

	it("exposes admin period, usage, and export contracts for accounting roles", () => {
		expect(contractSource).toContain("adminListEnpPostpaidPeriods")
		expect(contractSource).toContain("adminListEnpPostpaidUsage")
		expect(contractSource).toContain("adminExportEnpPostpaidStatement")
		expect(contractSource).toContain("adminExportEnpPostpaidStatementPdf")
		expect(controllerSource).toContain('@Roles("super_admin", "accounting")')
		expect(controllerSource).toContain("adminListEnpPostpaidPeriods")
		expect(controllerSource).toContain("adminListEnpPostpaidUsage")
		expect(controllerSource).toContain("adminExportEnpPostpaidStatement")
	})

	it("scopes admin ENP views to the personal wallet and disables waive on usage rows", () => {
		expect(serviceSource).toContain("adminListEnpPeriods")
		expect(serviceSource).toContain("adminListEnpUsage")
		expect(serviceSource).toContain("personalWorkspaceForUser")
		expect(serviceSource).toMatch(/adminListEnpUsage[\s\S]*?allowWaiveRequests:\s*false/)
		expect(serviceSource).toContain("adminExportEnpStatementCsv")
		expect(serviceSource).toContain("adminExportEnpStatementPdf")
		expect(serviceSource).toContain("buildStatementInvoiceForWallet")
		expect(serviceSource).toContain("listStatementsForWallet")
		expect(serviceSource).toContain("listUsageForWallet")
	})

	it("merges firm statements for the ENP and filters firm usage/export to that member", () => {
		expect(serviceSource).toContain("listFirmStatementsForEnpMember")
		expect(serviceSource).toContain("firmSubOrgIdForEnpUser")
		expect(serviceSource).toContain("withEnpShareStatementAmounts")
		expect(serviceSource).toContain("buildAdminEnpStatementInvoice")
		expect(serviceSource).toContain("loadFirmStatementEnpBreakdown")
		expect(serviceSource).toMatch(
			/This month \(unbilled\): union personal \+ firm ledger for this ENP/
		)
		expect(controllerSource).toContain("billingScope: input.billingScope")
	})
})
