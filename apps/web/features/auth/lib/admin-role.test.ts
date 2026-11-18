import { describe, expect, it } from "vitest"

import { OPERATIONS_ADMIN_HOME } from "@/features/admin/lib/operations-admin-path"

import { homeHrefForRole, isAdminRole } from "./admin-role"

describe("isAdminRole", () => {
	it.each(["admin", "super_admin", "sub_org_admin", "maxwell"])(
		"treats %s as an admin role",
		role => {
			expect(isAdminRole(role)).toBe(true)
		}
	)

	it.each(["enp", "client", "secretary", "warehouse", "accounting", "sales", null, undefined])(
		"does not treat %s as an admin role",
		role => {
			expect(isAdminRole(role)).toBe(false)
		}
	)
})

describe("homeHrefForRole", () => {
	it.each(["admin", "super_admin", "sub_org_admin"])("sends %s to admin home", role => {
		expect(homeHrefForRole(role)).toBe("/admin")
	})

	it.each(["enp", "client", null, undefined])("sends %s to dashboard", role => {
		expect(homeHrefForRole(role)).toBe("/dashboard")
	})

	it("sends secretary to the secretary home", () => {
		expect(homeHrefForRole("secretary")).toBe("/secretary")
	})

	it("sends warehouse to the warehouse home", () => {
		expect(homeHrefForRole("warehouse")).toBe("/warehouse")
	})

	it("sends accounting to the accounting home", () => {
		expect(homeHrefForRole("accounting")).toBe("/accounting")
	})

	it("sends sales to the sales home", () => {
		expect(homeHrefForRole("sales")).toBe("/sales")
	})
})

describe("Operations Admin home (T-008)", () => {
	it("sends maxwell to the allow-list's landing page, not /dashboard or /admin", () => {
		expect(homeHrefForRole("maxwell")).toBe(OPERATIONS_ADMIN_HOME)
		expect(OPERATIONS_ADMIN_HOME).toBe("/admin/messages")
	})
})
