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
			isValidMcleComplianceNote("MCLE Exempt — Admitted to the Bar on 24 January 2025asdasdasd")
		).toBe(false)
	})

	it("accepts seal examples", () => {
		expect(isValidIbpDate("Dec 18, 2024 (for 2025)")).toBe(true)
		expect(isValidIbpDate("January 5, 2024")).toBe(true)
		expect(isValidMcleComplianceNote("MCLE Exempt — Admitted to the Bar on 24 January 2025")).toBe(
			true
		)
		expect(isValidMcleComplianceNote("Valid until 12/30/2026")).toBe(true)
		expect(isValidMcleComplianceNote("Valid until 2026-12-30")).toBe(true)
	})

	it("rejects invalid IBP dates", () => {
		expect(isValidIbpDate("")).toBe(false)
		expect(isValidIbpDate("not a date")).toBe(false)
		expect(isValidIbpDate("Foo 18, 2024")).toBe(false)
		expect(isValidIbpDate("Dec 32, 2024")).toBe(false)
		expect(isValidIbpDate("Dec 18, 2024 (for 2023)")).toBe(false)
	})

	it("rejects invalid MCLE notes", () => {
		expect(isValidMcleComplianceNote("")).toBe(false)
		expect(isValidMcleComplianceNote("random text")).toBe(false)
		expect(isValidMcleComplianceNote("Valid until 13/40/2026")).toBe(false)
		expect(isValidMcleComplianceNote("Valid until 2026-13-40")).toBe(false)
		expect(isValidMcleComplianceNote("MCLE Exempt — Admitted to the Bar on 24 Fooember 2025")).toBe(
			false
		)
		expect(isValidMcleComplianceNote("MCLE Exempt — Admitted to the Bar on 32 January 2025")).toBe(
			false
		)
	})

	it("surfaces field issues for invalid values", () => {
		expect(collectNotarialCredentialIssues({ ibpDate: "Dec 18, 2024 (for 2025)24353" })).toEqual([
			{
				field: "ibpDate",
				message: "Enter a valid IBP date (e.g. Dec 18, 2024 (for 2025)).",
			},
		])
	})

	it("collects issues across credential fields", () => {
		const issues = collectNotarialCredentialIssues({
			rollNumber: "abc",
			rollDate: "2026-13-01",
			commissionNumber: "bad",
			commissionExpiry: "not-a-date",
			ptrNumber: "12",
			ptrLocation: "X",
			ptrDate: "not-a-date",
			ibpNumber: "1",
			ibpDate: "bad",
			mclePeriod: "nope",
			mcleNumber: "1",
			mcleDate: "2026-02-30",
			officeAddress: "ab",
			commissionArea: "Z",
		})

		const fields = issues.map(issue => issue.field)
		expect(fields).toEqual(
			expect.arrayContaining([
				"rollNumber",
				"rollDate",
				"commissionNumber",
				"commissionExpiry",
				"ptrNumber",
				"ptrLocation",
				"ptrDate",
				"ibpNumber",
				"ibpDate",
				"mclePeriod",
				"mcleNumber",
				"mcleDate",
				"officeAddress",
				"commissionArea",
			])
		)
	})

	it("flags commission expiry before commission start date", () => {
		expect(
			collectNotarialCredentialIssues({
				rollDate: "2024-06-01",
				commissionExpiry: "2023-01-01",
			})
		).toContainEqual({
			field: "commissionExpiry",
			message: "Commission valid until must be on or after the commission start date.",
		})
	})

	it("accepts a complete valid credential set", () => {
		expect(
			collectNotarialCredentialIssues({
				rollNumber: "29395",
				rollDate: "2020-01-15",
				commissionNumber: "NPN-2026-00013",
				commissionExpiry: "2027-12-31",
				ptrNumber: "6034312",
				ptrLocation: "Mandaluyong City",
				ptrDate: "2026-01-10",
				ibpNumber: "583375",
				ibpDate: "Dec 18, 2024 (for 2025)",
				ibpChapter: "Albay Chapter",
				mcleStatus: "practicing",
				mclePeriod: "Valid until 12/30/2026",
				mcleNumber: "VIII-0012345",
				mcleDate: "2026-01-05",
				officeAddress: "123 Example Street, Makati",
				commissionArea: "Legazpi Albay",
				ulasCompliance: "N/A",
			})
		).toEqual([])
	})

	it("requires a Roman-numeral compliance period on the MCLE number", () => {
		const fieldsFor = (mcleNumber: string) =>
			collectNotarialCredentialIssues({ mcleNumber }).map(issue => issue.field)
		expect(fieldsFor("VIII-0012345")).toEqual([])
		expect(fieldsFor("VII-1234567")).toEqual([])
		expect(fieldsFor("VIII-CED0012345")).toEqual([])
		expect(fieldsFor("viii-ced0012345")).toEqual([])
		expect(fieldsFor("1234567")).toEqual(["mcleNumber"])
		expect(fieldsFor("IIII-1234567")).toEqual(["mcleNumber"])
		expect(fieldsFor("VIII-")).toEqual(["mcleNumber"])
		// The mistake the profile now warns about before it is made: the period written as a
		// number. `8-0012345` is the same compliance period and the certificate must not
		// print it that way.
		expect(fieldsFor("8-0012345")).toEqual(["mcleNumber"])
	})

	it("rejects unknown MCLE status", () => {
		expect(
			collectNotarialCredentialIssues({ mcleStatus: "retired" }).map(issue => issue.field)
		).toEqual(["mcleStatus"])
	})

	it("ignores empty optional fields", () => {
		expect(collectNotarialCredentialIssues({})).toEqual([])
		expect(
			collectNotarialCredentialIssues({
				rollNumber: "  ",
				ptrLocation: undefined,
			})
		).toEqual([])
	})
})
