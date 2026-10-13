import { brandById } from "@/common/brand/brand"
import { runWithBrand } from "@/common/brand/brand-context"

import {
	ENA_SUPPORT_DISPLAY_NAME,
	ENA_SUPPORT_TAG,
	QUANBY_TECH_SUPPORT_TAG,
	resolveSupportPeerDisplayName,
	resolveSupportPeerTag,
	SALES_SUPPORT_TAG,
	salesSupportDisplayName,
	techSupportDisplayName,
} from "./support-peer-display"

describe("supportPeerDisplay", () => {
	it("maps admin to Electronic Notarial Admin", () => {
		expect(resolveSupportPeerDisplayName("admin", "admin")).toBe(ENA_SUPPORT_DISPLAY_NAME)
		expect(resolveSupportPeerTag("admin")).toBe(ENA_SUPPORT_TAG)
	})

	it("maps super_admin to the tech team", () => {
		expect(resolveSupportPeerDisplayName("super_admin", "superadmin")).toBe(
			techSupportDisplayName()
		)
		expect(resolveSupportPeerTag("super_admin")).toBe(QUANBY_TECH_SUPPORT_TAG)
	})

	it("maps sales to the sales team", () => {
		expect(resolveSupportPeerDisplayName("sales", "sales")).toBe(salesSupportDisplayName())
		expect(resolveSupportPeerTag("sales")).toBe(SALES_SUPPORT_TAG)
	})

	it("leaves other roles unchanged", () => {
		expect(resolveSupportPeerDisplayName("none", "Jane Doe")).toBe("Jane Doe")
		expect(resolveSupportPeerTag("none")).toBeNull()
	})

	/**
	 * The one that matters for the white label: a client who has only ever seen NotarioPH
	 * opens the chat list. Four of the five contacts there are support accounts, and until
	 * the names followed the brand they introduced themselves as another company's.
	 */
	it("names the brand the client is talking to, not the company behind it", () => {
		const notarioph = runWithBrand(brandById("notarioph"), () =>
			resolveSupportPeerDisplayName("super_admin", "superadmin")
		)
		const qlegal = runWithBrand(brandById("qlegal"), () =>
			resolveSupportPeerDisplayName("super_admin", "superadmin")
		)

		expect(notarioph).toBe("NotarioPH Tech Team")
		expect(qlegal).toBe("Quanby Legal Tech Team")
		expect(notarioph).not.toBe(qlegal)

		// The tag is a matching key the web compares against, so it must not move with the brand.
		expect(runWithBrand(brandById("notarioph"), () => resolveSupportPeerTag("super_admin"))).toBe(
			QUANBY_TECH_SUPPORT_TAG
		)
	})
})
