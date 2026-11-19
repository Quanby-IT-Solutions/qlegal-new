import { describe, expect, it } from "vitest"

import { OPERATIONS_ADMIN_HOME, operationsAdminRedirectFor } from "./operations-admin-path"

describe("operationsAdminRedirectFor (T-008 review M4)", () => {
	it.each([
		"/admin/messages",
		"/admin/messages/c1",
		"/admin/users",
		"/admin/postpaid-statements",
		"/admin/commission-certificates",
		"/admin/professionals/u1",
		"/admin/profile",
		"/admin/security",
	])("allows %s", path => {
		expect(operationsAdminRedirectFor(path)).toBeNull()
	})

	it.each(["/admin", "/admin/payments", "/admin/settings", "/admin/messagesx", "/admin/tokens/x"])(
		"sends %s to the QChat inbox",
		path => {
			expect(operationsAdminRedirectFor(path)).toBe(OPERATIONS_ADMIN_HOME)
		}
	)

	it("fails closed when the proxy did not supply the path", () => {
		expect(operationsAdminRedirectFor(null)).toBe(OPERATIONS_ADMIN_HOME)
		expect(operationsAdminRedirectFor("")).toBe(OPERATIONS_ADMIN_HOME)
	})
})
