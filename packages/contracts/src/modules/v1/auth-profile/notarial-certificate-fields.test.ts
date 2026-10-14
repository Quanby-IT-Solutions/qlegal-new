import { describe, expect, it } from "vitest"

import {
	hasCompleteNotarialCertificateFields,
	missingNotarialCertificateFields,
} from "./notarial-certificate-fields.js"

const complete = {
	rollNumber: "29395",
	rollDate: "2026-10-10",
	commissionNumber: "NPN-2026-00013",
	commissionExpiry: "2027-06-05",
	ptrNumber: "6034312",
	ptrLocation: "Mandaluyong City",
	ptrDate: "2026-09-30",
	ibpNumber: "583375",
	ibpDate: "Dec 18, 2024 (for 2025)",
	ibpChapter: "Albay Chapter",
	mcleStatus: "practicing",
	mclePeriod: "Valid until 12/30/2026",
	mcleNumber: "VIII-0012345",
	mcleDate: "2025-04-14",
	officeAddress: "Notarial Office, Makati City",
	commissionArea: "Makati City, Metro Manila",
	ulasCompliance: "N/A",
}

/**
 * One list, two enforcers: the profile says what is missing, and the server refuses a
 * notarial act while any of it is blank. They must not disagree about what complete means.
 */
describe("the credentials a notarial certificate prints", () => {
	it("accepts a full set", () => {
		expect(hasCompleteNotarialCertificateFields(complete)).toBe(true)
	})

	it("counts N/A as a ULAS answer, because the certificate prints it", () => {
		expect(hasCompleteNotarialCertificateFields({ ...complete, ulasCompliance: "N/A" })).toBe(true)
		expect(
			missingNotarialCertificateFields({ ...complete, ulasCompliance: "   " }).map(f => f.label)
		).toEqual(["ULAS compliance"])
	})

	it("asks a newly admitted lawyer for an admission date, not a compliance number", () => {
		const newlyAdmitted = { ...complete, mcleStatus: "newly_admitted", mcleNumber: null }

		expect(hasCompleteNotarialCertificateFields(newlyAdmitted)).toBe(true)
		expect(
			missingNotarialCertificateFields({ ...newlyAdmitted, mcleDate: null }).map(f => f.label)
		).toEqual(["Date of admission"])
	})

	it("names every blank field, so the fix does not need guessing", () => {
		const labels = missingNotarialCertificateFields({
			...complete,
			ibpChapter: null,
			commissionArea: "",
		}).map(field => field.label)

		expect(labels).toEqual(["Member of IBP chapter", "Commission area"])
	})
})
