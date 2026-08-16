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

	it("accepts real emails for sub-org admins", () => {
		expect(resolveAdminUsernameEmail("lawyer@qlegal.local")).toBe("lawyer@qlegal.local")
		expect(resolveAdminUsernameEmail("  Branch.Admin@Firm.PH ")).toBe("branch.admin@firm.ph")
	})

	it("rejects non-admin usernames that are not emails", () => {
		expect(resolveAdminUsernameEmail("principal1")).toBeNull()
	})
})
