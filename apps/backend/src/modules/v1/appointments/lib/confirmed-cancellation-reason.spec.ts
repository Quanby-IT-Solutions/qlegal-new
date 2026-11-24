import {
	confirmedScheduleConflictReason,
	ENP_CANCEL_REASON_OPTIONS,
	labelForCancelReasonCode,
	normalizePersistedCancelReasonCode,
	showsGenericOtherCancellationNote,
	validAppointmentCancellationReason,
	validConfirmedCancellationReason,
} from "@repo/contracts"

describe("confirmed cancellation reason (service gate)", () => {
	it("accepts client confirm triad and ENP-specific confirm reasons", () => {
		expect(validConfirmedCancellationReason("expensive", "Expensive", "client")).toBe(true)
		expect(validConfirmedCancellationReason("expensive", "Expensive", "enp")).toBe(false)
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
				"Schedule Conflict / Unavailable",
				"enp"
			)
		).toBe(true)
		expect(
			validConfirmedCancellationReason(
				"unable_to_proceed",
				"Unable to Proceed with Notarization",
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

	it("persists expensive for clients and ENP confirm codes without collapsing to other", () => {
		expect(normalizePersistedCancelReasonCode("expensive", "client")).toBe("expensive")
		expect(normalizePersistedCancelReasonCode("expensive", "enp")).toBe("expensive")
		expect(normalizePersistedCancelReasonCode("technical_issues", "enp")).toBe("technical_issues")
		expect(normalizePersistedCancelReasonCode("personal_emergency", "enp")).toBe(
			"personal_emergency"
		)
	})

	it("accepts legacy ENP preset codes and does not render them as generic Other", () => {
		for (const option of ENP_CANCEL_REASON_OPTIONS) {
			if (option.value === "other") continue
			expect(validAppointmentCancellationReason(option.value, option.label, "enp")).toBe(true)
			expect(normalizePersistedCancelReasonCode(option.value, "enp")).toBe(option.value)
			expect(labelForCancelReasonCode(option.value, "enp")).not.toBe("Other")
			expect(showsGenericOtherCancellationNote(option.value, option.label)).toBe(false)
		}
		expect(
			validConfirmedCancellationReason("client_unresponsive", "Client unresponsive", "enp")
		).toBe(false)
		expect(validAppointmentCancellationReason("change_of_plans", "Change of plans", "client")).toBe(
			false
		)
	})
})
