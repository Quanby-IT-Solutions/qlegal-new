import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("useAvailableBillingCompaniesQuery", () => {
	const source = readFileSync(join(__dirname, "client-billing.hooks.ts"), "utf8")

	it("passes optional enpUserId so secretaries load firm retainers for the quote ENP", () => {
		expect(source).toContain("enpUserId?: string | null")
		expect(source).toContain('["client-billing", "available-companies", trimmedEnpId ?? "self"]')
		expect(source).toContain("listAvailableCompanies(trimmedEnpId ? { enpUserId: trimmedEnpId } : {})")
	})
})
