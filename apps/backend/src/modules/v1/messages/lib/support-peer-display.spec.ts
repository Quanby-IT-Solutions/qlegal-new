import { brandById } from "@/common/brand/brand"
import { runWithBrand } from "@/common/brand/brand-context"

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

	it("maps super_admin to the tech team", () => {
		expect(resolveSupportPeerDisplayName("super_admin", "superadmin")).toBe(
			QUANBY_TECH_SUPPORT_DISPLAY_NAME
		)
		expect(resolveSupportPeerTag("super_admin")).toBe(QUANBY_TECH_SUPPORT_TAG)
	})

	it("maps sales to the sales team", () => {
		expect(resolveSupportPeerDisplayName("sales", "sales")).toBe(SALES_SUPPORT_DISPLAY_NAME)
		expect(resolveSupportPeerTag("sales")).toBe(SALES_SUPPORT_TAG)
	})

	it("leaves other roles unchanged", () => {
		expect(resolveSupportPeerDisplayName("none", "Jane Doe")).toBe("Jane Doe")
		expect(resolveSupportPeerTag("none")).toBeNull()
	})

	/**
	 * Deliberately *not* white-labelled. The teams behind these contacts are one set of
	 * people answering both front doors, so a NotarioPH client is told to write to "QLegal
	 * Accounting" — the same desk, under the name their invoice carries. Branding them per
	 * door would give one desk two names.
	 */
	it("keeps the same support names on both front doors", () => {
		const names = (["notarioph", "qlegal"] as const).map(id =>
			runWithBrand(brandById(id), () => [
				resolveSupportPeerDisplayName("super_admin", "superadmin"),
				resolveSupportPeerDisplayName("sales", "sales"),
				resolveSupportPeerDisplayName("accounting", "accounting"),
				resolveSupportPeerDisplayName("warehouse", "warehouse"),
			])
		)

		expect(names[0]).toEqual(names[1])
		expect(names[0]).toEqual([
			"QLegal Tech Team",
			"QLegal Sales",
			"QLegal Accounting",
			"QLegal Token Warehouse",
		])
	})
})
