import { describe, expect, it } from "vitest"

import { matchOperatorPortalGate } from "./navigate-after-auth"

describe("matchOperatorPortalGate", () => {
	it("matches operator portal homes and nested paths", () => {
		expect(matchOperatorPortalGate("/accounting")?.signIn).toBe("/accounting/signin")
		expect(matchOperatorPortalGate("/accounting/payments")?.home).toBe("/accounting")
		expect(matchOperatorPortalGate("/sales")?.signIn).toBe("/sales/signin")
		expect(matchOperatorPortalGate("/admin/messages")?.home).toBe("/admin")
	})

	it("ignores client app paths", () => {
		expect(matchOperatorPortalGate("/dashboard")).toBeNull()
		expect(matchOperatorPortalGate("/login")).toBeNull()
		expect(matchOperatorPortalGate("/messages")).toBeNull()
	})

	it("allows only the matching operator role", () => {
		const accounting = matchOperatorPortalGate("/accounting")
		expect(accounting?.allowed("accounting")).toBe(true)
		expect(accounting?.allowed("client")).toBe(false)
		expect(accounting?.allowed("sales")).toBe(false)

		const sales = matchOperatorPortalGate("/sales")
		expect(sales?.allowed("sales")).toBe(true)
		expect(sales?.allowed("accounting")).toBe(false)
	})
})
