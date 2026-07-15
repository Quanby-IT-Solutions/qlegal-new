export const CLIENT_CANCEL_REASON_OTHER = "other" as const

export const CLIENT_CANCEL_REASON_OPTIONS = [
	{ value: "schedule_conflict", label: "Schedule conflict" },
	{ value: "change_of_plans", label: "Change of plans" },
	{ value: "found_another_notary", label: "Found another notary" },
	{ value: "documents_not_ready", label: "Documents not ready" },
	{ value: "personal_emergency", label: "Personal emergency" },
	{ value: CLIENT_CANCEL_REASON_OTHER, label: "Other" },
] as const

export const ENP_CANCEL_REASON_OPTIONS = [
	{ value: "schedule_conflict", label: "Schedule conflict" },
	{ value: "client_unresponsive", label: "Client unresponsive" },
	{ value: "incomplete_documents", label: "Incomplete documents" },
	{ value: "cannot_notarize", label: "Cannot notarize this instrument" },
	{ value: "personal_emergency", label: "Personal emergency" },
	{ value: CLIENT_CANCEL_REASON_OTHER, label: "Other" },
] as const

export const ENP_DECLINE_REASON_OPTIONS = [
	{ value: "schedule_conflict", label: "Schedule conflict" },
	{ value: "incomplete_documents", label: "Incomplete documents" },
	{ value: "outside_scope", label: "Outside scope of service" },
	{ value: "client_unresponsive", label: "Client unresponsive" },
	{ value: CLIENT_CANCEL_REASON_OTHER, label: "Other" },
] as const

type ReasonOption = { value: string; label: string }

/** Resolves the stored/submitted reason string from a preset or custom “Other” text. */
export function resolveAppointmentCancelReason(
	selectedValue: string,
	otherText: string,
	options: readonly ReasonOption[]
): string | null {
	const selected = selectedValue.trim()
	if (!selected) return null
	if (selected === CLIENT_CANCEL_REASON_OTHER) {
		const custom = otherText.trim()
		return custom.length > 0 ? custom : null
	}
	const match = options.find(opt => opt.value === selected)
	return match?.label ?? null
}
