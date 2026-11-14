import { describe, expect, it } from "vitest"

import { platformQuickActions, subOrgQuickActions } from "./admin-overview-content"

describe("admin overview quick actions", () => {
	it("keeps the Users & Roles shortcut for platform admins", () => {
		expect(platformQuickActions).toContainEqual(
			expect.objectContaining({ href: "/admin/users", label: "Review suspended user accounts" })
		)
	})

	it("does not send firm admins to Users & Roles", () => {
		expect(subOrgQuickActions.map(action => action.href)).not.toContain("/admin/users")
		expect(subOrgQuickActions.map(action => action.label).join(" ")).not.toMatch(/users/i)
	})
})
