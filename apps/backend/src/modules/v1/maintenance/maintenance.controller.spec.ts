import { readFileSync } from "node:fs"
import path from "node:path"

describe("MaintenanceController source contract", () => {
	const source = readFileSync(path.join(__dirname, "maintenance.controller.ts"), "utf8").replace(
		/\r\n/g,
		"\n"
	)

	it("lets dashboard maintenance notices degrade without an authenticated session", () => {
		expect(source).toContain("@AllowAnonymous()\n\t@Implement(v1.maintenance.listForUser)")
		expect(source).toContain("if (!qlegal?.userId) return []")
		expect(source).not.toContain("@UseGuards(QlegalSessionGuard)\n\tasync listForUser")
	})
})
