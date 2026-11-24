import { describe, expect, it } from "vitest"

import {
	APPOINTMENT_CANCEL_REASON_OTHER,
	CLIENT_CANCEL_REASON_OPTIONS,
	CLIENT_NO_SHOW_CANCEL_REASON,
	CONFIRM_CANCEL_REASON_OPTIONS,
	confirmedScheduleConflictReason,
	ENP_CANCEL_REASON_OPTIONS,
	ENP_NO_SHOW_CANCEL_REASON,
	labelForCancelReasonCode,
	normalizeAppointmentCancelReasonCode,
	normalizePersistedCancelReasonCode,
	resolveAppointmentCancelReason,
	resolveCancelReasonCodeFromStored,
	resolveConfirmedCancellationReason,
	showsGenericOtherCancellationNote,
	validAppointmentCancellationReason,
	validConfirmedCancellationReason,
	validLegacyEnpCancellationReason,
} from "./appointment-cancel-reasons.js"

describe("CLIENT_NO_SHOW_CANCEL_REASON", () => {
	it("is a distinct system no-show decline reason", () => {
		expect(CLIENT_NO_SHOW_CANCEL_REASON).toContain("no-show")
		expect(CLIENT_NO_SHOW_CANCEL_REASON).not.toBe("client_unresponsive")
	})
})

describe("ENP_NO_SHOW_CANCEL_REASON", () => {
	it("is a distinct system notary no-show decline reason", () => {
		expect(ENP_NO_SHOW_CANCEL_REASON).toContain("no-show")
		expect(ENP_NO_SHOW_CANCEL_REASON).not.toBe("enp_unresponsive")
	})
})

describe("normalizeAppointmentCancelReasonCode enp_unresponsive", () => {
	it("keeps enp_unresponsive on client cancel options", () => {
		expect(
			normalizeAppointmentCancelReasonCode("enp_unresponsive", CLIENT_CANCEL_REASON_OPTIONS)
		).toBe("enp_unresponsive")
	})
})

describe("resolveAppointmentCancelReason", () => {
	it("returns null for empty selection", () => {
		expect(resolveAppointmentCancelReason("", "", CLIENT_CANCEL_REASON_OPTIONS)).toBeNull()
		expect(resolveAppointmentCancelReason("   ", "x", CLIENT_CANCEL_REASON_OPTIONS)).toBeNull()
	})

	it("returns custom other text when Other is selected", () => {
		expect(
			resolveAppointmentCancelReason(
				APPOINTMENT_CANCEL_REASON_OTHER,
				"  Flight delayed  ",
				CLIENT_CANCEL_REASON_OPTIONS
			)
		).toBe("Flight delayed")
	})

	it("returns null when Other is selected without custom text", () => {
		expect(
			resolveAppointmentCancelReason(
				APPOINTMENT_CANCEL_REASON_OTHER,
				"   ",
				CLIENT_CANCEL_REASON_OPTIONS
			)
		).toBeNull()
	})

	it("returns the preset label for a known code", () => {
		expect(
			resolveAppointmentCancelReason("schedule_conflict", "", CLIENT_CANCEL_REASON_OPTIONS)
		).toBe("Schedule conflict")
		expect(
			resolveAppointmentCancelReason("client_unresponsive", "", ENP_CANCEL_REASON_OPTIONS)
		).toBe("Client unresponsive")
	})

	it("returns null for an unknown code", () => {
		expect(
			resolveAppointmentCancelReason("not_a_real_code", "", CLIENT_CANCEL_REASON_OPTIONS)
		).toBeNull()
	})
})

describe("normalizeAppointmentCancelReasonCode", () => {
	it("returns other for empty selection", () => {
		expect(normalizeAppointmentCancelReasonCode("", CLIENT_CANCEL_REASON_OPTIONS)).toBe(
			APPOINTMENT_CANCEL_REASON_OTHER
		)
		expect(normalizeAppointmentCancelReasonCode("  ", ENP_CANCEL_REASON_OPTIONS)).toBe(
			APPOINTMENT_CANCEL_REASON_OTHER
		)
	})

	it("keeps other when Other is selected", () => {
		expect(
			normalizeAppointmentCancelReasonCode(
				APPOINTMENT_CANCEL_REASON_OTHER,
				CLIENT_CANCEL_REASON_OPTIONS
			)
		).toBe(APPOINTMENT_CANCEL_REASON_OTHER)
	})

	it("returns the matched preset value", () => {
		expect(
			normalizeAppointmentCancelReasonCode("change_of_plans", CLIENT_CANCEL_REASON_OPTIONS)
		).toBe("change_of_plans")
		expect(
			normalizeAppointmentCancelReasonCode("  cannot_notarize  ", ENP_CANCEL_REASON_OPTIONS)
		).toBe("cannot_notarize")
	})

	it("falls back to other for unknown codes", () => {
		expect(normalizeAppointmentCancelReasonCode("made_up", CLIENT_CANCEL_REASON_OPTIONS)).toBe(
			APPOINTMENT_CANCEL_REASON_OTHER
		)
	})
})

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

	it("maps known client labels when code is missing", () => {
		expect(
			resolveCancelReasonCodeFromStored({
				cancelledBy: "client",
				declineReason: "Documents not ready",
				cancelReasonCode: null,
			})
		).toBe("documents_not_ready")
	})

	it("maps known ENP labels when code is missing", () => {
		expect(
			resolveCancelReasonCodeFromStored({
				cancelledBy: "enp",
				declineReason: "Client unresponsive",
				cancelReasonCode: null,
			})
		).toBe("client_unresponsive")
	})

	it("uses client options when cancelledBy is null", () => {
		expect(
			resolveCancelReasonCodeFromStored({
				cancelledBy: null,
				declineReason: "Change of plans",
				cancelReasonCode: undefined,
			})
		).toBe("change_of_plans")
	})

	it("returns other when decline reason is empty", () => {
		expect(
			resolveCancelReasonCodeFromStored({
				cancelledBy: "client",
				declineReason: "   ",
				cancelReasonCode: null,
			})
		).toBe(APPOINTMENT_CANCEL_REASON_OTHER)
		expect(
			resolveCancelReasonCodeFromStored({
				cancelledBy: "enp",
				declineReason: null,
				cancelReasonCode: undefined,
			})
		).toBe(APPOINTMENT_CANCEL_REASON_OTHER)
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
	it("returns the preset label for client and ENP codes", () => {
		expect(labelForCancelReasonCode("schedule_conflict", "client")).toBe(
			"Conflict of Time / Schedule"
		)
		expect(labelForCancelReasonCode("cannot_notarize", "enp")).toBe(
			"Cannot notarize this instrument"
		)
	})

	it("returns Other for the other code", () => {
		expect(labelForCancelReasonCode(APPOINTMENT_CANCEL_REASON_OTHER, "client")).toBe("Other")
		expect(labelForCancelReasonCode(APPOINTMENT_CANCEL_REASON_OTHER, "enp")).toBe(
			"Other (Please Specify)"
		)
	})

	it("echoes unknown codes", () => {
		expect(labelForCancelReasonCode("custom_analytics_code", "client")).toBe(
			"custom_analytics_code"
		)
	})

	it("does not relabel legacy ENP presets as generic Other", () => {
		for (const option of ENP_CANCEL_REASON_OPTIONS) {
			if (option.value === "other") continue
			expect(labelForCancelReasonCode(option.value, "enp")).not.toBe("Other")
			expect(showsGenericOtherCancellationNote(option.value, option.label)).toBe(false)
		}
		expect(labelForCancelReasonCode("client_unresponsive", "enp")).toBe("Client unresponsive")
		expect(labelForCancelReasonCode("cannot_notarize", "enp")).toBe(
			"Cannot notarize this instrument"
		)
		expect(labelForCancelReasonCode("incomplete_documents", "enp")).toBe("Incomplete documents")
		expect(labelForCancelReasonCode("personal_emergency", "enp")).toBe("Personal emergency")
		expect(showsGenericOtherCancellationNote("other", "Client unresponsive")).toBe(false)
		expect(showsGenericOtherCancellationNote("other", "Need to travel")).toBe(true)
	})
})

describe("CONFIRM_CANCEL_REASON_OPTIONS", () => {
	it("exposes Expensive, Conflict of Time / Schedule, and Other", () => {
		expect(CONFIRM_CANCEL_REASON_OPTIONS.map(option => option.value)).toEqual([
			"expensive",
			"schedule_conflict",
			"other",
		])
	})
})

describe("resolveConfirmedCancellationReason", () => {
	it("returns Expensive for clients and ENP-specific confirm labels for notaries", () => {
		expect(resolveConfirmedCancellationReason("expensive", "", "client")).toBe("Expensive")
		expect(resolveConfirmedCancellationReason("schedule_conflict", "", "client")).toBe(
			confirmedScheduleConflictReason("client")
		)
		expect(resolveConfirmedCancellationReason("schedule_conflict", "", "enp")).toBe(
			"Schedule Conflict / Unavailable"
		)
		expect(resolveConfirmedCancellationReason("technical_issues", "", "enp")).toBe(
			"Technical Issues"
		)
		expect(resolveConfirmedCancellationReason("expensive", "", "enp")).toBeNull()
		expect(confirmedScheduleConflictReason("client")).toContain("Client unavailable")
		expect(confirmedScheduleConflictReason("enp")).toContain("Notary unavailable")
	})

	it("requires nonblank Other text", () => {
		expect(resolveConfirmedCancellationReason("other", "  ", "client")).toBeNull()
		expect(resolveConfirmedCancellationReason("other", " Need to travel ", "enp")).toBe(
			"Need to travel"
		)
	})
})

describe("validConfirmedCancellationReason", () => {
	it("accepts matching confirm payloads only", () => {
		expect(validConfirmedCancellationReason("expensive", "Expensive", "client")).toBe(true)
		expect(
			validConfirmedCancellationReason(
				"schedule_conflict",
				"Schedule Conflict / Unavailable",
				"enp"
			)
		).toBe(true)
		expect(validConfirmedCancellationReason("other", "Custom", "client")).toBe(true)
		expect(validConfirmedCancellationReason("expensive", "too pricey", "client")).toBe(false)
		expect(validConfirmedCancellationReason("expensive", "Expensive", "enp")).toBe(false)
		expect(validConfirmedCancellationReason("other", "  ", "enp")).toBe(false)
		expect(validConfirmedCancellationReason("change_of_plans", "Change of plans", "client")).toBe(
			false
		)
	})
})

describe("validAppointmentCancellationReason", () => {
	it("accepts authorized legacy ENP presets and persists their codes", () => {
		for (const option of ENP_CANCEL_REASON_OPTIONS) {
			const reason = option.value === "other" ? "Need to travel" : option.label
			expect(validLegacyEnpCancellationReason(option.value, reason)).toBe(true)
			expect(validAppointmentCancellationReason(option.value, reason, "enp")).toBe(true)
			expect(normalizePersistedCancelReasonCode(option.value, "enp")).toBe(option.value)
			expect(labelForCancelReasonCode(option.value, "enp")).not.toBe(
				option.value === "other" ? "Client unresponsive" : "Other"
			)
		}
	})

	it("keeps client confirm triad and ENP confirm reasons; rejects mismatched payloads", () => {
		expect(validAppointmentCancellationReason("expensive", "Expensive", "client")).toBe(true)
		expect(validAppointmentCancellationReason("expensive", "Expensive", "enp")).toBe(false)
		expect(
			validAppointmentCancellationReason(
				"schedule_conflict",
				"Schedule Conflict / Unavailable",
				"enp"
			)
		).toBe(true)
		expect(
			validAppointmentCancellationReason(
				"unable_to_proceed",
				"Unable to Proceed with Notarization",
				"enp"
			)
		).toBe(true)
		expect(validAppointmentCancellationReason("other", "  ", "client")).toBe(false)
		expect(validAppointmentCancellationReason("other", "  ", "enp")).toBe(false)
		expect(validAppointmentCancellationReason("change_of_plans", "Change of plans", "client")).toBe(
			false
		)
		expect(
			validAppointmentCancellationReason(
				"cannot_notarize",
				"Cannot notarize this instrument",
				"client"
			)
		).toBe(false)
		expect(validLegacyEnpCancellationReason("client_unresponsive", "Schedule conflict")).toBe(false)
		expect(validAppointmentCancellationReason("made_up", "Schedule conflict", "enp")).toBe(false)
		expect(
			validAppointmentCancellationReason(
				"schedule_conflict",
				confirmedScheduleConflictReason("client"),
				"enp"
			)
		).toBe(false)
	})
})

describe("normalizePersistedCancelReasonCode", () => {
	it("keeps expensive instead of collapsing to other", () => {
		expect(normalizePersistedCancelReasonCode("expensive", "client")).toBe("expensive")
		expect(normalizePersistedCancelReasonCode("schedule_conflict", "enp")).toBe("schedule_conflict")
		expect(normalizePersistedCancelReasonCode("change_of_plans", "client")).toBe("change_of_plans")
		expect(normalizePersistedCancelReasonCode("cannot_notarize", "enp")).toBe("cannot_notarize")
	})
})

describe("resolveCancelReasonCodeFromStored confirm texts", () => {
	it("maps Expensive and Conflict of Time texts", () => {
		expect(
			resolveCancelReasonCodeFromStored({
				cancelledBy: "client",
				declineReason: "Expensive",
				cancelReasonCode: null,
			})
		).toBe("expensive")
		expect(
			resolveCancelReasonCodeFromStored({
				cancelledBy: "enp",
				declineReason: confirmedScheduleConflictReason("enp"),
				cancelReasonCode: null,
			})
		).toBe("schedule_conflict")
	})
})

describe("labelForCancelReasonCode confirm codes", () => {
	it("labels expensive for both actors", () => {
		expect(labelForCancelReasonCode("expensive", "client")).toBe("Expensive")
		expect(labelForCancelReasonCode("expensive", "enp")).toBe("Expensive")
		expect(labelForCancelReasonCode("schedule_conflict", "client")).toBe(
			"Conflict of Time / Schedule"
		)
	})
})
