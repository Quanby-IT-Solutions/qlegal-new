import { describe, expect, it } from "vitest"

import { canAccessFirmAdminPages } from "@/features/admin/lib/firm-admin-access"

describe("canAccessFirmAdminPages", () => {
	it("allows only sub-org admins", () => {
		expect(canAccessFirmAdminPages("sub_org_admin")).toBe(true)
		expect(canAccessFirmAdminPages("admin")).toBe(false)
		expect(canAccessFirmAdminPages("super_admin")).toBe(false)
		expect(canAccessFirmAdminPages("client")).toBe(false)
		expect(canAccessFirmAdminPages(null)).toBe(false)
	})
})
