import { describe, expect, it } from "vitest"

import { canAccessFirmAdminPages, canManageFirmBilling } from "@/features/admin/lib/firm-admin-access"

describe("canAccessFirmAdminPages", () => {
	it("allows only sub-org admins", () => {
		expect(canAccessFirmAdminPages("sub_org_admin")).toBe(true)
		expect(canAccessFirmAdminPages("admin")).toBe(false)
		expect(canAccessFirmAdminPages("super_admin")).toBe(false)
		expect(canAccessFirmAdminPages("client")).toBe(false)
		expect(canAccessFirmAdminPages("secretary")).toBe(false)
		expect(canAccessFirmAdminPages(null)).toBe(false)
	})
})

describe("canManageFirmBilling", () => {
	it("allows firm admins and secretaries", () => {
		expect(canManageFirmBilling("sub_org_admin")).toBe(true)
		expect(canManageFirmBilling("secretary")).toBe(true)
		expect(canManageFirmBilling("admin")).toBe(false)
		expect(canManageFirmBilling("enp")).toBe(false)
		expect(canManageFirmBilling(null)).toBe(false)
	})
})

