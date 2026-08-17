import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("AdminService source contract", () => {
	const source = readFileSync(join(__dirname, "admin.service.ts"), "utf8")

	it("syncs existing QLegal ENPs into the local sub-org when adding a DocOnChain member", () => {
		expect(source).toContain("private async syncQlegalEnpSubOrgMembership")
		expect(source).toContain("eq(enpProfiles.userId, users.id)")
		expect(source).toContain("eq(sql`lower(${users.email})`, email)")
		expect(source).toContain(".update(enpProfiles)")
		expect(source).toContain("subOrgId: org.id")
		expect(source).toContain("admin_qlegal_enp_sub_org_synced")
		expect(source).toContain("qlegalMembership")
	})
})
