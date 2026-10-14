import { describe, expect, it } from "vitest"

import { mcleCertificateLine } from "./mcle-certificate-line"

describe("the MCLE line on the notarial certificate", () => {
	/**
	 * The two options exist because they print differently. An ENP choosing between them is
	 * really choosing what their own certificate will say, so it says it.
	 */
	it("prints Newly Admitted with the date of admission", () => {
		expect(
			mcleCertificateLine({ status: "newly_admitted", number: "VIII-0012345", date: "2026-02-06" })
		).toBe("Newly Admitted | 02/06/2026")
	})

	it("prints the compliance number with the date of compliance", () => {
		expect(
			mcleCertificateLine({ status: "practicing", number: "viii-0012345", date: "2025-04-14" })
		).toBe("VIII-0012345 | 04/14/2025")
	})

	it("keeps the shape readable before anything is filled in", () => {
		expect(mcleCertificateLine({ status: "newly_admitted", number: "", date: "" })).toBe(
			"Newly Admitted | Date of admission"
		)
		expect(mcleCertificateLine({ status: "practicing", number: "", date: "" })).toBe(
			"MCLE Compliance No. | Date of MCLE compliance"
		)
	})

	it("says nothing until one is chosen", () => {
		expect(mcleCertificateLine({ status: "", number: "", date: "" })).toBeNull()
	})

	it("ignores a date the picker has not finished", () => {
		expect(mcleCertificateLine({ status: "practicing", number: "A-1", date: "2025-04" })).toBe(
			"A-1 | Date of MCLE compliance"
		)
	})
})
