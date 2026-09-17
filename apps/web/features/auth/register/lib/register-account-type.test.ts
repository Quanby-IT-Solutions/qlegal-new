import { describe, expect, it } from "vitest"

import {
	buildEnterpriseFirmInterestDetails,
	ENTERPRISE_FIRM_INTEREST_MARKER,
	isEnterpriseFirmInterestLead,
	parseRegisterAccountType,
} from "./register-account-type"

describe("register-account-type", () => {
	it("parses account type query values", () => {
		expect(parseRegisterAccountType("basic")).toBe("basic")
		expect(parseRegisterAccountType("enterprise")).toBe("enterprise")
		expect(parseRegisterAccountType("other")).toBeNull()
		expect(parseRegisterAccountType(null)).toBeNull()
	})

	it("builds enterprise help details for sales ops", () => {
		const details = buildEnterpriseFirmInterestDetails({
			address: "123 Main St, Makati",
			approxEnps: "5",
			notes: "Need Document Vault",
		})
		expect(details).toContain(ENTERPRISE_FIRM_INTEREST_MARKER)
		expect(details).toContain("Firm address: 123 Main St, Makati")
		expect(details).toContain("Approx. ENPs / notaries: 5")
		expect(details).toContain("Notes: Need Document Vault")
	})

	it("detects enterprise firm-interest leads", () => {
		expect(isEnterpriseFirmInterestLead({ helpTopic: "enterprise", helpDetails: null })).toBe(
			true
		)
		expect(
			isEnterpriseFirmInterestLead({
				helpTopic: "other",
				helpDetails: `${ENTERPRISE_FIRM_INTEREST_MARKER}\nFirm address: x`,
			})
		).toBe(true)
		expect(isEnterpriseFirmInterestLead({ helpTopic: "demo", helpDetails: "hello" })).toBe(false)
	})
})
