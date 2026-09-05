import { describe, expect, it } from "vitest"

import { isNavItemActive } from "@/features/navigation/nav-config"

describe("isNavItemActive", () => {
	it("does not mark exact-match nav items active on child routes", () => {
		expect(isNavItemActive("/secretary/requests", "/secretary", "exact")).toBe(false)
	})

	it("keeps prefix matching for nav sections with nested pages", () => {
		expect(isNavItemActive("/secretary/requests/detail-1", "/secretary/requests")).toBe(true)
	})
})
