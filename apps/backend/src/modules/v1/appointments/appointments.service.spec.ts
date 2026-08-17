import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("AppointmentsService source contract", () => {
	const source = readFileSync(join(__dirname, "appointments.service.ts"), "utf8")

	it("filters firm-only directory results by the configured ENP sub-org", () => {
		expect(source).toContain("env.ENTERPRISE_FIRM_BILLING_SUB_ORG_ID?.trim()")
		expect(source).toContain("eq(enpProfiles.subOrgId, firmSubOrgId)")
		expect(source).not.toContain(".from(auditEvents)")
	})
})
