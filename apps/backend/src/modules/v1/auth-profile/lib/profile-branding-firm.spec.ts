import { profileBrandingFirmId } from "./profile-branding-firm"

describe("profileBrandingFirmId (T-014 QA-2)", () => {
	it("a sub_org_admin with a legacy foreign client membership gets their own enterprise", () => {
		expect(
			profileBrandingFirmId({
				role: "sub_org_admin",
				ownedFirmId: "own",
				workspaceActiveContext: "firm",
				workspaceFirmSubOrgId: "foreign",
			})
		).toBe("own")
	})

	it("a sub_org_admin keeps their enterprise branding outside a firm workspace", () => {
		expect(
			profileBrandingFirmId({
				role: "sub_org_admin",
				ownedFirmId: "own",
				workspaceActiveContext: "personal",
				workspaceFirmSubOrgId: null,
			})
		).toBe("own")
	})

	it("a client or ENP gets their firm workspace's branding, none in personal", () => {
		const base = { ownedFirmId: null, workspaceFirmSubOrgId: "firm" }
		expect(profileBrandingFirmId({ ...base, role: "client", workspaceActiveContext: "firm" })).toBe(
			"firm"
		)
		expect(profileBrandingFirmId({ ...base, role: "enp", workspaceActiveContext: "firm" })).toBe(
			"firm"
		)
		expect(
			profileBrandingFirmId({ ...base, role: "client", workspaceActiveContext: "personal" })
		).toBeNull()
	})
})
