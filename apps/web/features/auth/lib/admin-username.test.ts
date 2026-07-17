import { describe, expect, it } from "vitest"

import { resolveAdminUsernameEmail } from "./admin-username"

describe("resolveAdminUsernameEmail", () => {
	it("maps reserved admin usernames to their Better Auth emails", () => {
		expect(resolveAdminUsernameEmail("admin")).toBe("admin@qlegal.local")
		expect(resolveAdminUsernameEmail("superadmin")).toBe("superadmin@qlegal.local")
	})

	it("normalizes whitespace and casing", () => {
		expect(resolveAdminUsernameEmail(" ADMIN ")).toBe("admin@qlegal.local")
		expect(resolveAdminUsernameEmail(" SuperAdmin ")).toBe("superadmin@qlegal.local")
	})

	it("accepts the reserved internal admin emails", () => {
		expect(resolveAdminUsernameEmail("admin@qlegal.local")).toBe("admin@qlegal.local")
		expect(resolveAdminUsernameEmail("superadmin@qlegal.local")).toBe("superadmin@qlegal.local")
	})

	it("rejects non-admin usernames", () => {
		expect(resolveAdminUsernameEmail("principal1")).toBeNull()
		expect(resolveAdminUsernameEmail("lawyer@qlegal.local")).toBeNull()
	})
})
