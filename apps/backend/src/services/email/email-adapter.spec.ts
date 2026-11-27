import { brandById } from "@/common/brand/brand"
import { runWithBrand } from "@/common/brand/brand-context"

import { transactionalSubject } from "./email-adapter"

describe("transactionalSubject (T-009 firm admin invite)", () => {
	it("builds the firm admin invite subject from the brand short name", () => {
		const qlegal = brandById("qlegal")
		const notarioph = brandById("notarioph")
		expect(runWithBrand(qlegal, () => transactionalSubject("sub_org_admin_invite"))).toBe(
			`Your ${qlegal.shortName} firm admin invite`
		)
		expect(runWithBrand(notarioph, () => transactionalSubject("sub_org_admin_invite"))).toBe(
			`Your ${notarioph.shortName} firm admin invite`
		)
		expect(
			transactionalSubject("sub_org_admin_invite", { name: "Long Name", shortName: "Short" })
		).toBe("Your Short firm admin invite")
	})

	it("brands the firm client invite subject fallback (T-014)", () => {
		const notarioph = brandById("notarioph")
		expect(runWithBrand(notarioph, () => transactionalSubject("firm_client_invite"))).toBe(
			"Join your law firm on Notario.PH"
		)
		expect(
			runWithBrand(brandById("qlegal"), () => transactionalSubject("firm_client_invite"))
		).toBe(`Join your law firm on ${brandById("qlegal").shortName}`)
	})

	it("leaves no placeholder in any subject", () => {
		for (const template of ["welcome", "sub_org_admin_invite", "password_reset"] as const) {
			expect(transactionalSubject(template)).not.toMatch(/\{brand/)
		}
	})
})
