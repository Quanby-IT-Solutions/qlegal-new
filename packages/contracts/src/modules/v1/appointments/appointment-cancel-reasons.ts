/** Shared cancel / decline reason presets for QLegal + QLearn handoff analytics. */

export const APPOINTMENT_CANCEL_REASON_OTHER = "other" as const

/**
 * System declineReason when a started meeting auto-cancels because the client never joined LiveKit.
 * Distinct from a manual ENP cancel with reason code `client_unresponsive`.
 */
export const CLIENT_NO_SHOW_CANCEL_REASON =
	"Client unresponsive (no-show after session start)" as const

/**
 * System declineReason when the client cancels because the ENP never joined LiveKit after session start.
 */
export const ENP_NO_SHOW_CANCEL_REASON =
	"Notary unresponsive (no-show after session start)" as const

/** Legacy client cancel presets (analytics + historical rows). */
export const CLIENT_CANCEL_REASON_OPTIONS = [
	{ value: "schedule_conflict", label: "Schedule conflict" },
	{ value: "change_of_plans", label: "Change of plans" },
	{ value: "found_another_notary", label: "Found another notary" },
	{ value: "documents_not_ready", label: "Documents not ready" },
	{ value: "personal_emergency", label: "Personal emergency" },
	{ value: "enp_unresponsive", label: "Notary unresponsive" },
	{ value: APPOINTMENT_CANCEL_REASON_OTHER, label: "Other" },
] as const

/** Legacy ENP cancel presets (IEN cancel dialog + analytics + historical rows). */
export const ENP_CANCEL_REASON_OPTIONS = [
	{ value: "schedule_conflict", label: "Schedule conflict" },
	{ value: "client_unresponsive", label: "Client unresponsive" },
	{ value: "incomplete_documents", label: "Incomplete documents" },
	{ value: "cannot_notarize", label: "Cannot notarize this instrument" },
	{ value: "personal_emergency", label: "Personal emergency" },
	{ value: APPOINTMENT_CANCEL_REASON_OTHER, label: "Other" },
] as const

/**
 * Three-choice confirmation set for ENP + Client request-detail cancellation.
 * Persisted reason text for schedule conflict is actor-specific so both sides can read it.
 */
export const CONFIRM_CANCEL_REASON_OPTIONS = [
	{ value: "expensive", label: "Expensive" },
	{ value: "schedule_conflict", label: "Conflict of Time / Schedule" },
	{ value: APPOINTMENT_CANCEL_REASON_OTHER, label: "Other" },
] as const

export const ENP_DECLINE_REASON_OPTIONS = [
	{ value: "schedule_conflict", label: "Schedule conflict" },
	{ value: "incomplete_documents", label: "Incomplete documents" },
	{ value: "outside_scope", label: "Outside scope of service" },
	{ value: "client_unresponsive", label: "Client unresponsive" },
	{ value: APPOINTMENT_CANCEL_REASON_OTHER, label: "Other" },
] as const

export type ClientCancelReasonCode = (typeof CLIENT_CANCEL_REASON_OPTIONS)[number]["value"]
export type EnpCancelReasonCode = (typeof ENP_CANCEL_REASON_OPTIONS)[number]["value"]
export type EnpDeclineReasonCode = (typeof ENP_DECLINE_REASON_OPTIONS)[number]["value"]
export type ConfirmCancelReasonCode = (typeof CONFIRM_CANCEL_REASON_OPTIONS)[number]["value"]

type ReasonOption = { readonly value: string; readonly label: string }

/** Actor-readable schedule-conflict text stored on cancel (no literal "User"). */
export function confirmedScheduleConflictReason(actor: "client" | "enp"): string {
	const who = actor === "client" ? "Client" : "Notary"
	return `Conflict of Time / Schedule — ${who} unavailable at the scheduled time.`
}

/** Resolve the persisted reason string for the request-detail confirmation modal. */
export function resolveConfirmedCancellationReason(
	selectedValue: string,
	otherText: string,
	actor: "client" | "enp"
): string | null {
	const selected = selectedValue.trim()
	if (!CONFIRM_CANCEL_REASON_OPTIONS.some(option => option.value === selected)) return null
	if (selected === APPOINTMENT_CANCEL_REASON_OTHER) {
		const custom = otherText.trim()
		return custom.length > 0 ? custom : null
	}
	if (selected === "expensive") return "Expensive"
	if (selected === "schedule_conflict") return confirmedScheduleConflictReason(actor)
	return null
}

export function validConfirmedCancellationReason(
	reasonCode: string | undefined,
	reason: string | undefined,
	actor: "client" | "enp"
): boolean {
	const code = reasonCode?.trim() ?? ""
	const expected = resolveConfirmedCancellationReason(code, reason ?? "", actor)
	if (!expected) return false
	if (code === APPOINTMENT_CANCEL_REASON_OTHER) {
		return Boolean((reason ?? "").trim())
	}
	return (reason ?? "").trim() === expected
}

/** Resolves the stored/submitted reason string from a preset or custom “Other” text. */
export function resolveAppointmentCancelReason(
	selectedValue: string,
	otherText: string,
	options: readonly ReasonOption[]
): string | null {
	const selected = selectedValue.trim()
	if (!selected) return null
	if (selected === APPOINTMENT_CANCEL_REASON_OTHER) {
		const custom = otherText.trim()
		return custom.length > 0 ? custom : null
	}
	const match = options.find(opt => opt.value === selected)
	return match?.label ?? null
}

/** Normalize a selected code for persistence (`other` when unknown). */
export function normalizeAppointmentCancelReasonCode(
	selectedValue: string,
	options: readonly ReasonOption[]
): string {
	const selected = selectedValue.trim()
	if (!selected) return APPOINTMENT_CANCEL_REASON_OTHER
	if (selected === APPOINTMENT_CANCEL_REASON_OTHER) return APPOINTMENT_CANCEL_REASON_OTHER
	const match = options.find(opt => opt.value === selected)
	return match?.value ?? APPOINTMENT_CANCEL_REASON_OTHER
}

/**
 * Prefer confirmation codes when present so `expensive` is not collapsed to `other`
 * by legacy CLIENT/ENP option lists in finalizeCancellation.
 */
export function normalizePersistedCancelReasonCode(
	selectedValue: string | undefined,
	cancelledBy: "client" | "enp"
): string {
	const raw = (selectedValue ?? "other").trim() || APPOINTMENT_CANCEL_REASON_OTHER
	if (CONFIRM_CANCEL_REASON_OPTIONS.some(option => option.value === raw)) {
		return raw
	}
	const legacy = cancelledBy === "enp" ? ENP_CANCEL_REASON_OPTIONS : CLIENT_CANCEL_REASON_OPTIONS
	return normalizeAppointmentCancelReasonCode(raw, legacy)
}

/**
 * Map a stored row to a stable analytics code.
 * Prefers `cancelReasonCode`; falls back to matching known labels; else `other`.
 */
export function resolveCancelReasonCodeFromStored(input: {
	cancelledBy: "client" | "enp" | null | undefined
	declineReason: string | null | undefined
	cancelReasonCode: string | null | undefined
}): string {
	const stored = input.cancelReasonCode?.trim()
	if (stored) return stored

	const reason = input.declineReason?.trim()
	if (!reason) return APPOINTMENT_CANCEL_REASON_OTHER

	if (reason === "Expensive") return "expensive"
	if (reason.startsWith("Conflict of Time / Schedule")) return "schedule_conflict"

	const options =
		input.cancelledBy === "enp" ? ENP_CANCEL_REASON_OPTIONS : CLIENT_CANCEL_REASON_OPTIONS
	const byLabel = options.find(opt => opt.label === reason)
	if (byLabel) return byLabel.value

	return APPOINTMENT_CANCEL_REASON_OTHER
}

export function labelForCancelReasonCode(code: string, cancelledBy: "client" | "enp"): string {
	const confirm = CONFIRM_CANCEL_REASON_OPTIONS.find(opt => opt.value === code)
	if (confirm) return confirm.label
	const options = cancelledBy === "enp" ? ENP_CANCEL_REASON_OPTIONS : CLIENT_CANCEL_REASON_OPTIONS
	const match = options.find(opt => opt.value === code)
	if (match) return match.label
	if (code === APPOINTMENT_CANCEL_REASON_OTHER) return "Other"
	return code
}
