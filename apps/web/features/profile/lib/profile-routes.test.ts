import { describe, expect, it } from "vitest"

import { profilePath, profilePathForSiteRole, usesAdminProfileShell } from "./profile-routes"

describe("usesAdminProfileShell", () => {
	it.each(["admin", "super_admin", "sub_org_admin", "maxwell"] as const)(
		"sends %s to the admin profile shell",
		role => {
			expect(usesAdminProfileShell(role)).toBe(true)
			expect(profilePath(role)).toBe("/admin/profile")
		}
	)

	it.each(["client", "enp", "secretary", "warehouse", "accounting", "sales"] as const)(
		"keeps %s on /profile",
		role => {
			expect(usesAdminProfileShell(role)).toBe(false)
			expect(profilePath(role)).toBe("/profile")
		}
	)

	it("treats a missing role as the site profile", () => {
		expect(usesAdminProfileShell(null)).toBe(false)
		expect(profilePath(undefined)).toBe("/profile")
	})
})

describe("profilePathForSiteRole", () => {
	it.each(["admin", "super_admin", "sub_org_admin", "operations_admin"] as const)(
		"sends %s to /admin/profile",
		role => {
			expect(profilePathForSiteRole(role)).toBe("/admin/profile")
		}
	)

	it.each(["client", "enp", "secretary", "warehouse", "witness", "attorney_enp"] as const)(
		"keeps %s on /profile",
		role => {
			expect(profilePathForSiteRole(role)).toBe("/profile")
		}
	)
})

describe("profilePath query options", () => {
	it("preserves focus and the KYC hash on the admin profile path", () => {
		expect(profilePath("sub_org_admin", { focus: "kyc", hashKyc: true })).toBe(
			"/admin/profile?focus=kyc#profile-kyc-verification"
		)
	})
})
