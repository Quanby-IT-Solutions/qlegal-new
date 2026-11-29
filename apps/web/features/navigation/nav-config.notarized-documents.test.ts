import { afterEach, describe, expect, it, vi } from "vitest"

import { isOperationsAdminPathAllowed } from "@repo/contracts"

const flag = vi.hoisted(() => ({ value: undefined as "true" | "false" | undefined }))

vi.mock("@/env", () => ({
	env: {
		get NEXT_PUBLIC_QSIGN_DOCUMENT_REVISIONS_ENABLED() {
			return flag.value
		},
	},
}))

async function loadNav() {
	vi.resetModules()
	return import("./nav-config")
}

const HREF = "/admin/notarized-documents"

describe("T-015 Notarized Documents nav item", () => {
	afterEach(() => {
		flag.value = undefined
	})

	it("is hidden for everyone while the flag is off", async () => {
		flag.value = "false"
		const { adminNavItems } = await loadNav()
		expect(adminNavItems.some(item => item.href === HREF)).toBe(false)
	})

	it("is Super Admin only when the flag is on, and never shown to Operations Admin", async () => {
		flag.value = "true"
		const { adminNavItems, getNavItemsByRole, operationsAdminNavItems } = await loadNav()
		const item = adminNavItems.find(entry => entry.href === HREF)
		expect(item?.roles).toEqual(["super_admin"])
		expect(item?.label.toLowerCase()).not.toContain("maxwell")
		expect(getNavItemsByRole("super_admin").some(entry => entry.href === HREF)).toBe(true)
		expect(operationsAdminNavItems.some(entry => entry.href === HREF)).toBe(false)
		for (const role of [
			"admin",
			"operations_admin",
			"sub_org_admin",
			"client",
			"enp",
			"secretary",
		] as const) {
			expect(getNavItemsByRole(role).some(entry => entry.href === HREF)).toBe(false)
		}
		expect(isOperationsAdminPathAllowed(HREF)).toBe(false)
		expect(isOperationsAdminPathAllowed(`${HREF}/abc/edit`)).toBe(false)
	})
})
