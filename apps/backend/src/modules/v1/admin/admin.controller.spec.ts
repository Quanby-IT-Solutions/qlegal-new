import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("AdminController tenant role contract", () => {
	const source = readFileSync(join(__dirname, "admin.controller.ts"), "utf8")

	it("opens tenant-scoped admin routes to sub_org_admin", () => {
		for (const method of [
			"dashboard",
			"listPayments",
			"listSubOrgs",
			"listDoconchainSubOrgs",
			"getDoconchainSubOrgCredentials",
			"ensureDoconchainSubOrgInvite",
			"resendSubOrgAdminInvite",
			"updateSubOrg",
			"listFirmClientInvites",
			"listDoconchainSubOrgMembers",
			"moveDoconchainOrgMember",
			"deleteDoconchainSubOrgMember",
		]) {
			expect(source).toMatch(
				new RegExp(
					`@Roles\\(\\.\\.\\.TENANT_ADMIN_ROLES(?:, "accounting")?\\)[\\s\\S]{0,180}async ${method}\\(`
				)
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
		expect(source).toContain("syncDoconchainParentOrgMembers")
	})

	it("limits secretary management to sub-org admins", () => {
		for (const method of [
			"listSecretaries",
			"listSecretaryLogs",
			"createSecretary",
			"deactivateSecretary",
		]) {
			expect(source).toMatch(
				new RegExp(`@Roles\\("sub_org_admin"\\)[\\s\\S]{0,220}async ${method}\\(`)
			)
		}
	})

	it("limits bonus Qredit grants to platform admin roles", () => {
		const implementIndex = source.indexOf("@Implement(v1.admin.grantQreditsToEnp)")
		const grantBlock = source.slice(source.lastIndexOf("@Roles", implementIndex), implementIndex)

		expect(grantBlock).toContain('@Roles("admin", "super_admin")')
		expect(grantBlock).not.toContain("sub_org_admin")
	})

	it("limits external quote proof recovery to super_admin", () => {
		const implementIndex = source.indexOf("@Implement(v1.admin.recordExternalQuotePaymentProof)")
		const block = source.slice(source.lastIndexOf("@Roles", implementIndex), implementIndex)
		expect(block).toContain('@Roles("super_admin")')
		expect(block).not.toContain('@Roles("admin"')
	})

	it("limits Users & Roles listing to platform admin roles", () => {
		const implementIndex = source.indexOf("@Implement(v1.admin.listUsers)")
		const block = source.slice(source.lastIndexOf("@Roles", implementIndex), implementIndex)

		// T-008: Operations Admin (internal `maxwell`) reads Users & Roles too.
		expect(block).toContain('@Roles("admin", "super_admin", "maxwell")')
		expect(block).not.toContain("sub_org_admin")
		expect(block).not.toContain("TENANT_ADMIN_ROLES")
	})

	it("keeps promoteUserToEnp super_admin-only, directly on the method", () => {
		expect(source).toMatch(
			/@Roles\("super_admin"\)\s*@Implement\(v1\.admin\.promoteUserToEnp\)\s*async promoteUserToEnp\(/
		)
	})
})
