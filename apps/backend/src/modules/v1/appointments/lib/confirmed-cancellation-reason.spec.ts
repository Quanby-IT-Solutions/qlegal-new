import {
	confirmedScheduleConflictReason,
	normalizePersistedCancelReasonCode,
	validConfirmedCancellationReason,
} from "@repo/contracts"

describe("confirmed cancellation reason (service gate)", () => {
	it("accepts the three confirmation payloads for both actors", () => {
		expect(validConfirmedCancellationReason("expensive", "Expensive", "client")).toBe(true)
		expect(validConfirmedCancellationReason("expensive", "Expensive", "enp")).toBe(true)
		expect(
			validConfirmedCancellationReason(
				"schedule_conflict",
				confirmedScheduleConflictReason("client"),
				"client"
			)
		).toBe(true)
		expect(
			validConfirmedCancellationReason(
				"schedule_conflict",
				confirmedScheduleConflictReason("enp"),
				"enp"
			)
		).toBe(true)
		expect(validConfirmedCancellationReason("other", "Need to reschedule papers", "enp")).toBe(true)
	})

	it("rejects blank Other and mismatched schedule copy", () => {
		expect(validConfirmedCancellationReason("other", "   ", "client")).toBe(false)
		expect(
			validConfirmedCancellationReason(
				"schedule_conflict",
				confirmedScheduleConflictReason("client"),
				"enp"
			)
		).toBe(false)
		expect(validConfirmedCancellationReason("change_of_plans", "Change of plans", "client")).toBe(
			false
		)
	})

	it("persists expensive without collapsing to other", () => {
		expect(normalizePersistedCancelReasonCode("expensive", "client")).toBe("expensive")
		expect(normalizePersistedCancelReasonCode("expensive", "enp")).toBe("expensive")
		expect(normalizePersistedCancelReasonCode("personal_emergency", "enp")).toBe(
			"personal_emergency"
		)
	})
})
