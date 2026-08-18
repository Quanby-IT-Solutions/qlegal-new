import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("AdminController tenant role contract", () => {
	const source = readFileSync(join(__dirname, "admin.controller.ts"), "utf8")

	it("opens tenant-scoped admin routes to sub_org_admin", () => {
		for (const method of [
			"dashboard",
			"listUsers",
			"listPayments",
			"listSubOrgs",
			"listDoconchainSubOrgs",
			"getDoconchainSubOrgCredentials",
			"ensureDoconchainSubOrgInvite",
			"resendSubOrgAdminInvite",
			"listDoconchainSubOrgMembers",
			"moveDoconchainOrgMember",
			"deleteDoconchainSubOrgMember",
		]) {
			expect(source).toMatch(
				new RegExp(`@Roles\\(\\.\\.\\.TENANT_ADMIN_ROLES\\)[\\s\\S]{0,180}async ${method}\\(`)
			)
		}
		expect(source).toContain('"sub_org_admin"')
	})

	it("keeps platform-wide DocOnChain mutations on admin/super_admin", () => {
		expect(source).toMatch(/@Roles\("admin", "super_admin"\)/)
		expect(source).not.toMatch(
			/@Roles\(\.\.\.TENANT_ADMIN_ROLES\)[\s\S]{0,180}async createDoconchainSubOrg\(/
		)
		expect(source).not.toMatch(
			/@Roles\(\.\.\.TENANT_ADMIN_ROLES\)[\s\S]{0,180}async deleteDoconchainSubOrg\(/
		)
		expect(source).not.toMatch(
			/@Roles\(\.\.\.TENANT_ADMIN_ROLES\)[\s\S]{0,180}async transferDoconchainCreditsToSubOrg\(/
		)
		expect(source).toContain('@Roles("super_admin")')
		expect(source).toContain("revealDoconchainSubOrgSecret")
	})

	it("limits secretary management to sub-org admins", () => {
		for (const method of ["listSecretaries", "createSecretary", "deactivateSecretary"]) {
			expect(source).toMatch(
				new RegExp(`@Roles\\("sub_org_admin"\\)[\\s\\S]{0,220}async ${method}\\(`)
			)
		}
	})

	it("hard-deprecates per-ENP secretary assignment routes", () => {
		for (const method of [
			"listSecretaryAssignableEnps",
			"assignSecretaryEnp",
			"unassignSecretaryEnp",
		]) {
			expect(source).toMatch(
				new RegExp(`@Roles\\("super_admin"\\)[\\s\\S]{0,220}async ${method}\\(`)
			)
		}
		expect(source).toContain(
			"Per-ENP secretary assignment is deprecated; secretary scope is managed by sub-organization membership."
		)
	})
})
