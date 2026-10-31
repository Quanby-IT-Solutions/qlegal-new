import { describe, expect, it } from "vitest"

import { assignedEnpRoleLabel, clientMustDecideAssignedEnp } from "./client-enp-decision"

describe("clientMustDecideAssignedEnp", () => {
	const pending = {
		status: "pending" as const,
		initiatedBy: "client" as const,
		clientAcceptedEnpAt: null,
		enpId: "enp_1",
		appointmentPurpose: "notarization" as const,
	}

	it("never asks the client to accept or deny, including a legacy pending assignment", () => {
		expect(clientMustDecideAssignedEnp(pending)).toBe(false)
		expect(
			clientMustDecideAssignedEnp({ ...pending, clientAcceptedEnpAt: "2026-10-24T00:00:00.000Z" })
		).toBe(false)
		expect(clientMustDecideAssignedEnp({ ...pending, initiatedBy: "enp" })).toBe(false)
		expect(clientMustDecideAssignedEnp({ ...pending, status: "quote_sent" })).toBe(false)
		expect(clientMustDecideAssignedEnp({ ...pending, status: "approved" })).toBe(false)
		expect(clientMustDecideAssignedEnp({ ...pending, enpId: null })).toBe(false)
	})

	it("names consultations as a lawyer", () => {
		expect(assignedEnpRoleLabel({ appointmentPurpose: "consultation" })).toBe("lawyer")
		expect(assignedEnpRoleLabel({ appointmentPurpose: "notarization" })).toBe("notary")
	})
})
