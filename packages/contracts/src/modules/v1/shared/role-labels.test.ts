import { describe, expect, it } from "vitest"

import { UserRoleEnum } from "./enums.js"
import {
	PLATFORM_ROLES,
	ROLE_LABEL,
	ROLE_LABEL_LONG,
	ROLE_URL_SLUG,
	roleFromUrlSlug,
	roleLabel,
} from "./role-labels.js"

describe("role labels (T-008 §3.4, AC-21)", () => {
	it("shows the internal Operations Admin value only as its label", () => {
		expect(roleLabel("maxwell")).toBe("Operations Admin")
		expect(roleLabel("maxwell", true)).toBe("Operations Admin")
		expect(ROLE_URL_SLUG.maxwell).toBe("operations-admin")
		expect(roleFromUrlSlug("operations-admin")).toBe("maxwell")
	})

	it("never renders a raw or internal value", () => {
		for (const map of [ROLE_LABEL, ROLE_LABEL_LONG, ROLE_URL_SLUG]) {
			for (const value of Object.values(map)) expect(value.toLowerCase()).not.toContain("maxwell")
		}
		expect(roleLabel("something_new")).toBe("Staff")
		expect(roleLabel(null)).toBe("Staff")
		expect(roleLabel("__proto__")).toBe("Staff")
	})

	it("labels every platform and user role", () => {
		for (const role of [...PLATFORM_ROLES, ...UserRoleEnum.options, "lawyer"]) {
			expect(roleLabel(role)).not.toBe("Staff")
		}
		expect(roleLabel("admin", true)).toBe("Admin")
		expect(roleLabel("enp", true)).toBe("Electronic Notary Public")
	})
})
