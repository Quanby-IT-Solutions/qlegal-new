import {
	ACCOUNTING_SUPPORT_TAG,
	ENA_SUPPORT_DISPLAY_NAME,
	ENA_SUPPORT_TAG,
	QUANBY_TECH_SUPPORT_TAG,
	resolveSupportPeerDisplayName,
	resolveSupportPeerTag,
	SALES_SUPPORT_TAG,
	WAREHOUSE_SUPPORT_TAG,
} from "./support-peer-display"

const SUPPORT_ROLES = ["super_admin", "sales", "accounting", "warehouse"] as const

describe("supportPeerDisplay", () => {
	it("maps admin to Electronic Notarial Admin", () => {
		expect(resolveSupportPeerDisplayName("admin", "admin")).toBe(ENA_SUPPORT_DISPLAY_NAME)
		expect(resolveSupportPeerTag("admin")).toBe(ENA_SUPPORT_TAG)
	})

	it("leaves other roles unchanged", () => {
		expect(resolveSupportPeerDisplayName("none", "Jane Doe")).toBe("Jane Doe")
		expect(resolveSupportPeerTag("none")).toBeNull()
	})

	describe("on qlegal (names unchanged)", () => {
		it.each([
			["super_admin", "Quanby Legal Tech Team", QUANBY_TECH_SUPPORT_TAG],
			["sales", "QLegal Sales", SALES_SUPPORT_TAG],
			["accounting", "QLegal Accounting", ACCOUNTING_SUPPORT_TAG],
			["warehouse", "QLegal Token Warehouse", WAREHOUSE_SUPPORT_TAG],
		] as const)("maps %s to %s", (role, name, tag) => {
			expect(resolveSupportPeerDisplayName(role, "raw", "qlegal")).toBe(name)
			expect(resolveSupportPeerTag(role)).toBe(tag)
		})

		it("defaults to qlegal when no platform is given", () => {
			expect(resolveSupportPeerDisplayName("sales", "raw")).toBe("QLegal Sales")
		})
	})

	describe("on notarioph", () => {
		it.each([
			["super_admin", "Notario.ph Tech Team"],
			["sales", "Notario.ph Sales"],
			["accounting", "Notario.ph Accounting"],
			["warehouse", "Notario.ph Token Warehouse"],
		] as const)("maps %s to %s", (role, name) => {
			expect(resolveSupportPeerDisplayName(role, "raw", "notarioph")).toBe(name)
		})

		it("never shows QLegal or Quanby Legal in a support name", () => {
			for (const role of SUPPORT_ROLES) {
				expect(resolveSupportPeerDisplayName(role, "raw", "notarioph")).not.toMatch(
					/qlegal|quanby legal/i
				)
			}
		})

		it("keeps the shared ENA name and non-support names", () => {
			expect(resolveSupportPeerDisplayName("admin", "admin", "notarioph")).toBe(
				ENA_SUPPORT_DISPLAY_NAME
			)
			expect(resolveSupportPeerDisplayName("none", "Jane Doe", "notarioph")).toBe("Jane Doe")
		})
	})
})
