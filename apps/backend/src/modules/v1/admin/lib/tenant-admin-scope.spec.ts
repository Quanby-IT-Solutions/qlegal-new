import { enterpriseAdminSubOrgIds, tenantSubOrgIds } from "./tenant-admin-scope"

describe("tenantSubOrgIds", () => {
	it("returns owned sub-org ids for sub_org_admin", () => {
		expect(
			tenantSubOrgIds({
				userId: "u1",
				sessionId: "s1",
				role: "sub_org_admin",
				subOrgIds: ["org-a", "joined-client-firm"],
				adminSubOrgIds: ["org-a"],
				complianceAuditAccess: false,
				activeContext: "personal" as const,
				activeSubOrgId: null,
				availableContexts: { personal: true, firm: null },
			})
		).toEqual(["org-a"])
	})

	it("does not scope platform admins", () => {
		expect(
			tenantSubOrgIds({
				userId: "u1",
				sessionId: "s1",
				role: "super_admin",
				subOrgIds: ["org-a"],
				complianceAuditAccess: true,
				activeContext: "personal" as const,
				activeSubOrgId: null,
				availableContexts: { personal: true, firm: null },
			})
		).toBeNull()
		expect(tenantSubOrgIds(null)).toBeNull()
	})

	it("T-014 H1: never scopes a sub_org_admin to the active workspace or a joined client/ENP firm", () => {
		expect(
			tenantSubOrgIds({
				userId: "u1",
				sessionId: "s1",
				role: "sub_org_admin",
				subOrgIds: ["victim-client-firm", "victim-enp-firm"],
				complianceAuditAccess: false,
				activeContext: "firm" as const,
				activeSubOrgId: "victim-client-firm",
				availableContexts: { personal: true, firm: { subOrgId: "victim-client-firm", name: "V" } },
			})
		).toEqual([])
	})
})

describe("enterpriseAdminSubOrgIds (T-014 H1)", () => {
	const base = {
		userId: "u1",
		sessionId: "s1",
		complianceAuditAccess: false,
		activeContext: "firm" as const,
		activeSubOrgId: "victim-firm",
		availableContexts: { personal: true, firm: null },
	}

	it("uses owned + descendant orgs only, never the active workspace in subOrgIds", () => {
		expect(
			enterpriseAdminSubOrgIds({
				...base,
				role: "sub_org_admin",
				subOrgIds: ["own-firm", "own-dept", "victim-firm"],
				adminSubOrgIds: ["own-firm", "own-dept"],
			})
		).toEqual(["own-firm", "own-dept"])
	})

	it("is empty for a sub_org_admin context without an admin scope", () => {
		expect(
			enterpriseAdminSubOrgIds({ ...base, role: "sub_org_admin", subOrgIds: ["victim-firm"] })
		).toEqual([])
	})

	it("does not scope platform admins", () => {
		expect(enterpriseAdminSubOrgIds({ ...base, role: "admin", subOrgIds: [] })).toBeNull()
	})
})
