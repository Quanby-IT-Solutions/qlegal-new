import { tenantSubOrgIds } from "./tenant-admin-scope"

describe("tenantSubOrgIds", () => {
	it("returns owned sub-org ids for sub_org_admin", () => {
		expect(
			tenantSubOrgIds({
				userId: "u1",
				sessionId: "s1",
				role: "sub_org_admin",
				subOrgIds: ["org-a"],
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
})
