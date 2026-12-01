import { describe, expect, it } from "vitest"

import {
	collectNotarialCredentialIssues,
	formatIbpDate,
	formatNotarialCredentialDate,
	isValidIbpDate,
	isValidMcleComplianceNote,
	NOTARIAL_CREDENTIAL_PLACEHOLDERS,
	parseIbpDate,
} from "./notarial-credential-patterns.js"
import { FUTURE_MANILA_CALENDAR_DATE_ERROR } from "../../../utils/manila-time.js"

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

	it("allows a roll number longer than six digits and rejects letters", () => {
		expect(collectNotarialCredentialIssues({ rollNumber: "1234567" })).toEqual([])
		expect(collectNotarialCredentialIssues({ rollNumber: "0001" })).toEqual([])
		expect(
			collectNotarialCredentialIssues({ rollNumber: "ADMIN-ROLL-0001" }).map(issue => issue.field)
		).toEqual(["rollNumber"])
	})

	it("rejects PTR, IBP issuance, MCLE, and ULAS dates after today in Manila", () => {
		const future = "2099-01-15"
		expect(
			collectNotarialCredentialIssues({ ptrDate: future }).map(issue => issue.message)
		).toEqual([FUTURE_MANILA_CALENDAR_DATE_ERROR])
		expect(
			collectNotarialCredentialIssues({ ibpDate: "Jan 15, 2099" }).map(issue => issue.message)
		).toEqual([FUTURE_MANILA_CALENDAR_DATE_ERROR])
		expect(
			collectNotarialCredentialIssues({ mcleDate: future }).map(issue => issue.message)
		).toEqual([FUTURE_MANILA_CALENDAR_DATE_ERROR])
		expect(
			collectNotarialCredentialIssues({ ulasDate: future }).map(issue => issue.message)
		).toEqual([FUTURE_MANILA_CALENDAR_DATE_ERROR])
	})

	it("does not reject a future commission start or commission valid-until date", () => {
		expect(
			collectNotarialCredentialIssues({
				rollDate: "2099-01-15",
				commissionExpiry: "2099-12-31",
			})
		).toEqual([])
	})

	it("requires date of admission on or before the commission start date", () => {
		expect(
			collectNotarialCredentialIssues({
				mcleStatus: "newly_admitted",
				rollDate: "2026-11-02",
				mcleDate: "2026-12-01",
			})
		).toContainEqual({
			field: "mcleDate",
			message: "Date of admission must be on or before the commission start date.",
		})
		expect(
			collectNotarialCredentialIssues({
				mcleStatus: "newly_admitted",
				rollDate: "2026-11-02",
				mcleDate: "2026-11-02",
			})
		).toEqual([])
	})

	it("accepts promote and seed placeholders", () => {
		expect(
			collectNotarialCredentialIssues({
				rollNumber: NOTARIAL_CREDENTIAL_PLACEHOLDERS.rollNumber,
				commissionNumber: NOTARIAL_CREDENTIAL_PLACEHOLDERS.commissionNumber,
				ptrNumber: NOTARIAL_CREDENTIAL_PLACEHOLDERS.ptrNumber,
				ibpNumber: NOTARIAL_CREDENTIAL_PLACEHOLDERS.ibpNumber,
				ulasCompliance: NOTARIAL_CREDENTIAL_PLACEHOLDERS.ulasCompliance,
			})
		).toEqual([])
	})
})

describe("IBP date parse, format, and display", () => {
	it("parses long-form values and composes the stored text", () => {
		expect(parseIbpDate("December 18, 2024 (for 2025)")).toEqual({
			year: 2024,
			monthIndex: 11,
			day: 18,
			forYear: 2025,
		})
		expect(formatIbpDate("2024-12-18", 2025)).toBe("Dec 18, 2024 (for 2025)")
		expect(formatIbpDate("2024-12-18")).toBe("Dec 18, 2024")
	})

	it("formats ISO and IBP values the same way for view mode", () => {
		expect(formatNotarialCredentialDate("2026-12-01")).toBe("Dec 1, 2026")
		expect(formatNotarialCredentialDate("December 18, 2024 (for 2025)")).toBe(
			"Dec 18, 2024 (for 2025)"
		)
		expect(formatNotarialCredentialDate("")).toBe("")
		expect(formatNotarialCredentialDate("not a date")).toBe("not a date")
	})
})
