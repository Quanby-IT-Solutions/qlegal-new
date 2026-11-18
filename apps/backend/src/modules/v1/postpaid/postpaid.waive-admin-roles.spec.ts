import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("postpaid waive admin roles", () => {
	const controllerSource = readFileSync(join(__dirname, "postpaid.controller.ts"), "utf8")
	const contractSource = readFileSync(
		join(
			__dirname,
			"../../../../../../packages/contracts/src/modules/v1/tokens/tokens.contract.ts"
		),
		"utf8"
	)
	const schemaSource = readFileSync(
		join(
			__dirname,
			"../../../../../../packages/contracts/src/modules/v1/tokens/postpaid.schema.ts"
		),
		"utf8"
	)
	const serviceSource = readFileSync(join(__dirname, "postpaid.service.ts"), "utf8")

	it("allows super_admin, accounting and Operations Admin to list, approve, and reject waive requests", () => {
		for (const method of [
			"adminListPostpaidWaiveRequests",
			"adminApprovePostpaidWaiveRequest",
			"adminRejectPostpaidWaiveRequest",
		]) {
			expect(controllerSource).toMatch(
				new RegExp(
					`@Roles\\("super_admin", "accounting", "maxwell"\\)[\\s\\S]{0,180}async ${method}\\(`
				)
			)
			expect(contractSource).toContain(method)
		}
	})

	it("filters list by decidedAt monthKey and returns available months", () => {
		expect(schemaSource).toContain("monthKey")
		expect(schemaSource).toContain("AdminPostpaidWaiveRequestsMonthKeySchema")
		expect(serviceSource).toContain("periodFromMonthKey")
		expect(serviceSource).toMatch(
			/adminListWaiveRequests[\s\S]*?postpaidWaiveRequests\.decidedAt/
		)
		expect(serviceSource).toMatch(/adminListWaiveRequests[\s\S]*?months/)
	})
})
