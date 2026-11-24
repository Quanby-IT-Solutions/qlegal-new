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
 * Client request-detail confirmation cancel reasons.
 * Persisted schedule-conflict text is actor-specific so both sides can read it.
 */
export const CONFIRM_CANCEL_REASON_OPTIONS = [
	{ value: "expensive", label: "Expensive" },
	{ value: "schedule_conflict", label: "Conflict of Time / Schedule" },
	{ value: APPOINTMENT_CANCEL_REASON_OTHER, label: "Other" },
] as const

/** ENP request-detail / ongoing-session confirmation cancel reasons. */
export const ENP_CONFIRM_CANCEL_REASON_OPTIONS = [
	{ value: "schedule_conflict", label: "Schedule Conflict / Unavailable" },
	{ value: "incomplete_or_invalid_documents", label: "Incomplete or Invalid Documents" },
	{ value: "client_failed_requirements", label: "Client Failed to Meet Requirements" },
	{ value: "technical_issues", label: "Technical Issues" },
	{ value: "unable_to_proceed", label: "Unable to Proceed with Notarization" },
	{ value: APPOINTMENT_CANCEL_REASON_OTHER, label: "Other (Please Specify)" },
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
export type EnpConfirmCancelReasonCode = (typeof ENP_CONFIRM_CANCEL_REASON_OPTIONS)[number]["value"]

type ReasonOption = { readonly value: string; readonly label: string }

export function confirmCancelReasonOptionsFor(
	actor: "client" | "enp"
): readonly ReasonOption[] {
	return actor === "enp" ? ENP_CONFIRM_CANCEL_REASON_OPTIONS : CONFIRM_CANCEL_REASON_OPTIONS
}

/** Actor-readable schedule-conflict text stored on client confirm cancel (no literal "User"). */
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
	const options = confirmCancelReasonOptionsFor(actor)
	if (!options.some(option => option.value === selected)) return null
	if (selected === APPOINTMENT_CANCEL_REASON_OTHER) {
		const custom = otherText.trim()
		return custom.length > 0 ? custom : null
	}
	if (actor === "client") {
		if (selected === "expensive") return "Expensive"
		if (selected === "schedule_conflict") return confirmedScheduleConflictReason("client")
	}
	return options.find(option => option.value === selected)?.label ?? null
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

/**
 * Existing IEN / quicksign / ENP-list cancels still submit ENP_CANCEL_REASON_OPTIONS.
 * Accept only when the text matches that preset's label (or nonblank Other), the same
 * rule `resolveAppointmentCancelReason` used before the request-detail triad.
 */
export function validLegacyEnpCancellationReason(
	reasonCode: string | undefined,
	reason: string | undefined
): boolean {
	const expected = resolveAppointmentCancelReason(
		reasonCode ?? "",
		reason ?? "",
		ENP_CANCEL_REASON_OPTIONS
	)
	if (!expected) return false
	return (reason ?? "").trim() === expected
}

/**
 * Request-detail confirmation requires the actor-specific confirmation payload.
 * Authorized ENP callers may also send a legacy preset that still normalizes to itself.
 */
export function validAppointmentCancellationReason(
	reasonCode: string | undefined,
	reason: string | undefined,
	actor: "client" | "enp"
): boolean {
	if (validConfirmedCancellationReason(reasonCode, reason, actor)) return true
	return actor === "enp" && validLegacyEnpCancellationReason(reasonCode, reason)
}

const PRESET_CANCEL_REASON_LABELS = new Set<string>(
	[
		...CLIENT_CANCEL_REASON_OPTIONS,
		...ENP_CANCEL_REASON_OPTIONS,
		...ENP_DECLINE_REASON_OPTIONS,
		...CONFIRM_CANCEL_REASON_OPTIONS,
		...ENP_CONFIRM_CANCEL_REASON_OPTIONS,
	]
		.filter(option => option.value !== APPOINTMENT_CANCEL_REASON_OTHER)
		.map(option => option.label)
)

/**
 * The "Other — explanation" caption is only for a real free-text Other.
 * Legacy preset labels and the standardized Expensive / schedule sentences are not generic Other.
 */
export function showsGenericOtherCancellationNote(
	cancelReasonCode: string | null | undefined,
	declineReason: string | null | undefined
): boolean {
	const code = cancelReasonCode?.trim() ?? ""
	if (!code || code !== APPOINTMENT_CANCEL_REASON_OTHER) return false
	const text = declineReason?.trim() ?? ""
	if (!text) return false
	if (PRESET_CANCEL_REASON_LABELS.has(text)) return false
	if (text === "Expensive" || text.startsWith("Conflict of Time / Schedule")) return false
	return true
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
 * Prefer confirmation codes when present so `expensive` / ENP confirm codes are not
 * collapsed to `other` by legacy CLIENT/ENP option lists in finalizeCancellation.
 */
export function normalizePersistedCancelReasonCode(
	selectedValue: string | undefined,
	cancelledBy: "client" | "enp"
): string {
	const raw = (selectedValue ?? "other").trim() || APPOINTMENT_CANCEL_REASON_OTHER
	const confirmOptions = confirmCancelReasonOptionsFor(cancelledBy)
	if (confirmOptions.some(option => option.value === raw)) {
		return raw
	}
	// Historical client confirm code still valid when reading old ENP rows.
	if (CONFIRM_CANCEL_REASON_OPTIONS.some(option => option.value === raw)) {
		return raw
	}
	if (ENP_CONFIRM_CANCEL_REASON_OPTIONS.some(option => option.value === raw)) {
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

	const confirmOptions =
		input.cancelledBy === "enp" ? ENP_CONFIRM_CANCEL_REASON_OPTIONS : CONFIRM_CANCEL_REASON_OPTIONS
	const confirmByLabel = confirmOptions.find(opt => opt.label === reason)
	if (confirmByLabel) return confirmByLabel.value

	const options =
		input.cancelledBy === "enp" ? ENP_CANCEL_REASON_OPTIONS : CLIENT_CANCEL_REASON_OPTIONS
	const byLabel = options.find(opt => opt.label === reason)
	if (byLabel) return byLabel.value

	return APPOINTMENT_CANCEL_REASON_OTHER
}

export function labelForCancelReasonCode(code: string, cancelledBy: "client" | "enp"): string {
	const trimmed = code.trim()
	const options = cancelledBy === "enp" ? ENP_CANCEL_REASON_OPTIONS : CLIENT_CANCEL_REASON_OPTIONS
	const legacy = options.find(opt => opt.value === trimmed)
	// Legacy-only presets keep their own labels. Never relabel them as generic Other.
	if (
		legacy &&
		legacy.value !== APPOINTMENT_CANCEL_REASON_OTHER &&
		legacy.value !== "schedule_conflict"
	) {
		return legacy.label
	}
	const confirm = confirmCancelReasonOptionsFor(cancelledBy).find(opt => opt.value === trimmed)
	if (confirm) return confirm.label
	const otherConfirm =
		cancelledBy === "enp"
			? CONFIRM_CANCEL_REASON_OPTIONS.find(opt => opt.value === trimmed)
			: ENP_CONFIRM_CANCEL_REASON_OPTIONS.find(opt => opt.value === trimmed)
	if (otherConfirm) return otherConfirm.label
	if (legacy) return legacy.label
	if (trimmed === APPOINTMENT_CANCEL_REASON_OTHER) return "Other"
	return trimmed
}
