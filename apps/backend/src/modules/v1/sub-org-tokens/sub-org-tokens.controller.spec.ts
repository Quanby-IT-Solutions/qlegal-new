import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("SubOrgTokensController role contract", () => {
	const source = readFileSync(join(__dirname, "sub-org-tokens.controller.ts"), "utf8")

	it("keeps allocation decisions and firm credits on super_admin", () => {
		for (const method of [
			"listAllocations",
			"approveAllocation",
			"rejectAllocation",
			"creditSubOrgTokens",
		]) {
			expect(source).toMatch(
				new RegExp(`@Roles\\("super_admin"\\)[\\s\\S]{0,180}async ${method}\\(`)
			)
		}
	})

	it("scopes pool and grant actions to sub_org_admin", () => {
		for (const method of [
			"getPool",
			"createAllocation",
			"listRestockPaymentBrands",
			"createRestockPurchase",
			"getRestockPurchaseStatus",
			"listGrantQueue",
			"approveGrant",
			"rejectGrant",
			"directGrant",
		]) {
			expect(source).toMatch(
				new RegExp(`@Roles\\("sub_org_admin"\\)[\\s\\S]{0,220}async ${method}\\(`)
			)
		}
	})
})
