export type MeetingDocumentTypePreset = "SIGNATURE_WITNESSING" | "JURAT" | "AFFIRMATION"

export const MEETING_DOCUMENT_TYPE_PRESETS: {
	value: MeetingDocumentTypePreset
	label: string
}[] = [
	{ value: "SIGNATURE_WITNESSING", label: "Signature Witnessing" },
	{ value: "JURAT", label: "Jurat" },
	{ value: "AFFIRMATION", label: "Affirmation" },
]

const PRESET_LABELS: Record<MeetingDocumentTypePreset, string> = {
	SIGNATURE_WITNESSING: "Signature Witnessing",
	JURAT: "Jurat",
	AFFIRMATION: "Affirmation",
}

export function formatMeetingDocumentType(value: string | undefined): string {
	if (!value?.trim()) return "—"
	const preset = value.trim() as MeetingDocumentTypePreset
	return PRESET_LABELS[preset] ?? value.trim()
}
