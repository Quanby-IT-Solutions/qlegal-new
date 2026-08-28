import { isDoconchainParentOrgMemberRow } from "./doconchain-parent-org-membership"

describe("isDoconchainParentOrgMemberRow", () => {
	it("requires organization_id to match configured parent org", () => {
		expect(isDoconchainParentOrgMemberRow("156", "156")).toBe(true)
		expect(isDoconchainParentOrgMemberRow(null, "156")).toBe(false)
		expect(isDoconchainParentOrgMemberRow(undefined, "156")).toBe(false)
		expect(isDoconchainParentOrgMemberRow("1287", "156")).toBe(false)
	})
})
