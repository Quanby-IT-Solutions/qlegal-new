import { describe, expect, it } from "vitest"

import {
	can,
	CAPABILITIES,
	capabilitiesFor,
	isOperationsAdminPathAllowed,
	isQchatStaffRole,
} from "./capabilities.js"

describe("capabilities (T-008 §3.1-3.2)", () => {
	it("gives Operations Admin exactly the plan allow-list", () => {
		expect(capabilitiesFor("maxwell").sort()).toEqual(
			[
				"account.security",
				"certificates.npnLookup",
				"certificates.reapproveRevoked",
				"certificates.review",
				"certificates.revoke",
				"postpaid.decideWaive",
				"postpaid.markPaid",
				"postpaid.view",
				"professionals.view",
				"qchat.archive",
				"qchat.staff",
				"users.changeRole",
				"users.view",
			].sort()
		)
		for (const denied of [
			"postpaid.void",
			"postpaid.limits",
			"postpaid.reload",
			"postpaid.liftSuspension",
			"postpaid.export",
			"admin.overview",
		] as const) {
			expect(can("maxwell", denied)).toBe(false)
		}
	})

	it("keeps the T-007 three away from ordinary admin", () => {
		for (const cap of [
			"certificates.revoke",
			"certificates.reapproveRevoked",
			"certificates.npnLookup",
		] as const) {
			expect(can("admin", cap)).toBe(false)
			expect(can("super_admin", cap)).toBe(true)
			expect(can("maxwell", cap)).toBe(true)
		}
	})

	it("fails closed for unknown and non-staff roles", () => {
		for (const role of [undefined, null, "", "enp", "client", "lawyer", "nope", "__proto__"]) {
			expect(capabilitiesFor(role)).toEqual([])
		}
		expect(capabilitiesFor("super_admin")).toEqual([...CAPABILITIES])
	})

	it("limits staff QChat and the Operations Admin paths", () => {
		expect(isQchatStaffRole("maxwell")).toBe(true)
		expect(isQchatStaffRole("super_admin")).toBe(true)
		expect(isQchatStaffRole("admin")).toBe(false)
		expect(isOperationsAdminPathAllowed("/admin/messages")).toBe(true)
		expect(isOperationsAdminPathAllowed("/admin/professionals/u1")).toBe(true)
		expect(isOperationsAdminPathAllowed("/admin/security")).toBe(true)
		expect(isOperationsAdminPathAllowed("/admin")).toBe(false)
		expect(isOperationsAdminPathAllowed("/admin/payments")).toBe(false)
		expect(isOperationsAdminPathAllowed("/admin/messagesx")).toBe(false)
	})
})
