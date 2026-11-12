import { describe, expect, it } from "vitest"

import {
	ENB_FACILITY_NAME,
	enbFacilityNameForBrand,
	NOTARIOPH_ENB_FACILITY_NAME,
} from "./enb-facility-name.js"

describe("ENB_FACILITY_NAME", () => {
	it("is the facility named on the Electronic Notarial Book", () => {
		expect(ENB_FACILITY_NAME).toBe("Quanby Legal operated by Quanby Solutions, Inc.")
		expect(ENB_FACILITY_NAME).not.toContain("Electronic Notarial Facility")
	})

	it("uses the Notario.PH lockup only on that brand's notarial book", () => {
		expect(NOTARIOPH_ENB_FACILITY_NAME).toBe("Notario.PH by QLegal")
		expect(enbFacilityNameForBrand("notarioph")).toBe("Notario.PH by QLegal")
		expect(enbFacilityNameForBrand("qlegal")).toBe(ENB_FACILITY_NAME)
	})
})
