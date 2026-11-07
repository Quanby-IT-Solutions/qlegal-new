import { describe, expect, it } from "vitest"

import {
	normalizePersistedCancelReasonCode,
	resolveCancelReasonCodeFromStored,
	resolveConfirmedCancellationReason,
	validConfirmedCancellationReason,
} from "@repo/contracts"

describe("cancellation confirmation reasons", () => {
	it("stores actor-specific schedule reasons and accepts only their matching actor", () => {
		const client = resolveConfirmedCancellationReason("schedule_conflict", "", "client")
		const enp = resolveConfirmedCancellationReason("schedule_conflict", "", "enp")
		expect(client).toBe("Conflict of Time / Schedule — Client unavailable at the scheduled time.")
		expect(enp).toBe("Conflict of Time / Schedule — Notary unavailable at the scheduled time.")
		expect(validConfirmedCancellationReason("schedule_conflict", client!, "enp")).toBe(false)
		expect(validConfirmedCancellationReason("schedule_conflict", enp!, "enp")).toBe(true)
		expect(
			resolveCancelReasonCodeFromStored({
				cancelledBy: "enp",
				declineReason: enp,
				cancelReasonCode: null,
			})
		).toBe("schedule_conflict")
	})

	it("requires nonblank Other, recognizes Expensive, and preserves legacy stored codes", () => {
		expect(resolveConfirmedCancellationReason("other", "  ", "client")).toBeNull()
		expect(resolveConfirmedCancellationReason("other", "  <reason>  ", "client")).toBe("<reason>")
		expect(validConfirmedCancellationReason("expensive", "Expensive", "client")).toBe(true)
		expect(normalizePersistedCancelReasonCode("expensive", "enp")).toBe("expensive")
		expect(normalizePersistedCancelReasonCode("change_of_plans", "client")).toBe("change_of_plans")
	})
})
