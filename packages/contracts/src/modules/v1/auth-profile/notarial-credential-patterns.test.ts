import { describe, expect, it } from "vitest"

import {
	collectNotarialCredentialIssues,
	isValidIbpDate,
	isValidMcleComplianceNote,
} from "./notarial-credential-patterns.js"

describe("notarial IBP date and MCLE note", () => {
	it("rejects trailing junk", () => {
		expect(isValidIbpDate("Dec 18, 2024 (for 2025)24353")).toBe(false)
		expect(
			isValidMcleComplianceNote(
				"MCLE Exempt — Admitted to the Bar on 24 January 2025asdasdasd"
			)
		).toBe(false)
	})

	it("accepts seal examples", () => {
		expect(isValidIbpDate("Dec 18, 2024 (for 2025)")).toBe(true)
		expect(
			isValidMcleComplianceNote("MCLE Exempt — Admitted to the Bar on 24 January 2025")
		).toBe(true)
		expect(isValidMcleComplianceNote("Valid until 12/30/2026")).toBe(true)
	})

	it("surfaces field issues for invalid values", () => {
		expect(
			collectNotarialCredentialIssues({ ibpDate: "Dec 18, 2024 (for 2025)24353" })
		).toEqual([
			{
				field: "ibpDate",
				message: "Enter a valid IBP date (e.g. Dec 18, 2024 (for 2025)).",
			},
		])
	})
})
