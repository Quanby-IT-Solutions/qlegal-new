import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("AdminController PRV-3 DocOnChain secret reveal", () => {
	const source = readFileSync(join(__dirname, "admin.controller.ts"), "utf8")

	it("keeps secret reveal restricted to super admins and wrapped for safe errors", () => {
		const implementIndex = source.indexOf("@Implement(v1.admin.revealDoconchainSubOrgSecret)")
		const revealBlock = source.slice(
			source.lastIndexOf("@Roles", implementIndex),
			source.indexOf("@Implement(v1.admin.createSubOrg)")
		)

		expect(revealBlock).toContain('@Roles("super_admin")')
		expect(revealBlock).toContain("runOrpcHandler")
		expect(revealBlock).toContain("revealDoconchainSubOrgSecret(input, actorId)")
	})
})
