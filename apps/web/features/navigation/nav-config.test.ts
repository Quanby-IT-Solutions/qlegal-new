import { describe, expect, it } from "vitest"

import { getNavItemsByRole, isNavItemActive } from "./nav-config"

describe("isNavItemActive", () => {
	it("does not mark exact-match nav items active on child routes", () => {
		expect(isNavItemActive("/secretary/requests", "/secretary", "exact")).toBe(false)
	})

	it("keeps prefix matching for nav sections with nested pages", () => {
		expect(isNavItemActive("/secretary/requests/detail-1", "/secretary/requests")).toBe(true)
	})
})

describe("admin navigation", () => {
	it("exposes ticket analytics only to super admins", () => {
		expect(getNavItemsByRole("super_admin")).toContainEqual(
			expect.objectContaining({ href: "/admin/ticket-analytics" })
		)
		expect(getNavItemsByRole("client")).not.toContainEqual(
			expect.objectContaining({ href: "/admin/ticket-analytics" })
		)
	})
})
