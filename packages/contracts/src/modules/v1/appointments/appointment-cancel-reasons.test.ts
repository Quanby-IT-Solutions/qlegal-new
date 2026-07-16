import { describe, expect, it } from "vitest"

import {
	labelForCancelReasonCode,
	resolveCancelReasonCodeFromStored,
} from "./appointment-cancel-reasons.js"

describe("resolveCancelReasonCodeFromStored", () => {
	it("prefers stored cancelReasonCode", () => {
		expect(
			resolveCancelReasonCodeFromStored({
				cancelledBy: "client",
				declineReason: "Schedule conflict",
				cancelReasonCode: "change_of_plans",
			})
		).toBe("change_of_plans")
	})

	it("maps known labels when code is missing", () => {
		expect(
			resolveCancelReasonCodeFromStored({
				cancelledBy: "enp",
				declineReason: "Client unresponsive",
				cancelReasonCode: null,
			})
		).toBe("client_unresponsive")
	})

	it("buckets custom text as other", () => {
		expect(
			resolveCancelReasonCodeFromStored({
				cancelledBy: "client",
				declineReason: "My flight was delayed",
				cancelReasonCode: null,
			})
		).toBe("other")
	})
})

describe("labelForCancelReasonCode", () => {
	it("returns the preset label", () => {
		expect(labelForCancelReasonCode("schedule_conflict", "client")).toBe("Schedule conflict")
	})
})
