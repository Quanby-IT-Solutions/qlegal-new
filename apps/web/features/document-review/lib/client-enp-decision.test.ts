import { describe, expect, it } from "vitest"

import { assignedEnpRoleLabel } from "./client-enp-decision"

describe("assignedEnpRoleLabel", () => {
	it("names consultations as a lawyer", () => {
		expect(assignedEnpRoleLabel({ appointmentPurpose: "consultation" })).toBe("lawyer")
		expect(assignedEnpRoleLabel({ appointmentPurpose: "notarization" })).toBe("notary")
	})
})
