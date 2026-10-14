import { describe, expect, it } from "vitest"

import {
	getNotarialFormFieldErrors,
	type NotarialFormFields,
} from "./validate-notarial-credentials"

/** A profile with every credential filled in; each test empties the one it is about. */
function form(overrides: Partial<NotarialFormFields> = {}): NotarialFormFields {
	return {
		rollNumber: "29395",
		rollDate: "2026-10-10",
		npn: "NPN-2026-00013",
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
		ulasCompliance: "ULAS-2026-0001",
		ulasNote: "",
		ulasDate: "",
		...overrides,
	} as NotarialFormFields
}

describe("the credentials a notarial profile cannot be saved without", () => {
	it("accepts a complete set", () => {
		expect(getNotarialFormFieldErrors(form())).toEqual({})
	})

	/**
	 * The chapter prints beside the IBP number on the certificate, so a blank one is a gap on
	 * a notarized document rather than a detail someone can fill in later.
	 */
	it("requires the IBP chapter", () => {
		expect(getNotarialFormFieldErrors(form({ ibpChapter: "" })).ibpChapter).toContain("required")
		expect(getNotarialFormFieldErrors(form({ ibpChapter: "   " })).ibpChapter).toContain("required")
	})

	it("requires the MCLE compliance no. of a practising lawyer, in Roman numerals", () => {
		expect(getNotarialFormFieldErrors(form({ mcleNumber: "" })).mcleNumber).toContain("required")
		expect(getNotarialFormFieldErrors(form({ mcleNumber: "8-0012345" })).mcleNumber).toContain(
			"Roman"
		)
	})

	it("asks a newly admitted lawyer for no compliance number at all", () => {
		const errors = getNotarialFormFieldErrors(
			form({ mcleStatus: "newly_admitted", mcleNumber: "", mcleDate: "2026-02-06" })
		)

		expect(errors.mcleNumber).toBeUndefined()
	})

	it("requires ULAS compliance only where it gates notarization", () => {
		expect(getNotarialFormFieldErrors(form({ ulasCompliance: "" }))).toEqual({})
		expect(
			getNotarialFormFieldErrors(form({ ulasCompliance: "" }), { requireUlas: true }).ulasCompliance
		).toContain("required")
	})
})
