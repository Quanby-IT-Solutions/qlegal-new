import {
	ENA_SUPPORT_DISPLAY_NAME,
	ENA_SUPPORT_TAG,
	QUANBY_TECH_SUPPORT_DISPLAY_NAME,
	QUANBY_TECH_SUPPORT_TAG,
	resolveSupportPeerDisplayName,
	resolveSupportPeerTag,
	SALES_SUPPORT_DISPLAY_NAME,
	SALES_SUPPORT_TAG,
} from "./support-peer-display"

describe("supportPeerDisplay", () => {
	it("maps admin to Electronic Notarial Admin", () => {
		expect(resolveSupportPeerDisplayName("admin", "admin")).toBe(ENA_SUPPORT_DISPLAY_NAME)
		expect(resolveSupportPeerTag("admin")).toBe(ENA_SUPPORT_TAG)
	})

	it("maps super_admin to Quanby Legal Tech Team", () => {
		expect(resolveSupportPeerDisplayName("super_admin", "superadmin")).toBe(
			QUANBY_TECH_SUPPORT_DISPLAY_NAME
		)
		expect(resolveSupportPeerTag("super_admin")).toBe(QUANBY_TECH_SUPPORT_TAG)
	})

	it("maps sales to QLegal Sales", () => {
		expect(resolveSupportPeerDisplayName("sales", "sales")).toBe(SALES_SUPPORT_DISPLAY_NAME)
		expect(resolveSupportPeerTag("sales")).toBe(SALES_SUPPORT_TAG)
	})

	it("leaves other roles unchanged", () => {
		expect(resolveSupportPeerDisplayName("none", "Jane Doe")).toBe("Jane Doe")
		expect(resolveSupportPeerTag("none")).toBeNull()
	})
})
