import { describe, expect, it } from "vitest"

import { ENB_FACILITY_NAME } from "./enb-facility-name.js"

describe("ENB_FACILITY_NAME", () => {
	it("is the facility named on the Electronic Notarial Book", () => {
		expect(ENB_FACILITY_NAME).toBe("Quanby Legal operated by Quanby Solutions, Inc.")
		expect(ENB_FACILITY_NAME).not.toContain("Electronic Notarial Facility")
	})
})
