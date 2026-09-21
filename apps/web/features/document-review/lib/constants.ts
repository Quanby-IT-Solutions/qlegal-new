import {
	PRINCIPAL_SELECTABLE_SESSION_MODES,
	isPrincipalSelectableSessionMode,
} from "@repo/contracts"

export const NOTARIZATION_TYPE_OPTIONS = [
	{ value: "acknowledgment", label: "Acknowledgment" },
	{ value: "jurat", label: "Jurat" },
	{ value: "oath_affirmation", label: "Oath / Affirmation" },
	{ value: "copy_certification", label: "Copy Certification" },
	{ value: "signature_witnessing", label: "Signature Witnessing" },
] as const

export const SESSION_MODE_OPTIONS = [
	{ value: "remote", label: "Remote (Online)" },
	{ value: "in_person", label: "In-Person" },
	{ value: "hybrid", label: "Hybrid" },
] as const

export type WizardNotarizationType = (typeof NOTARIZATION_TYPE_OPTIONS)[number]["value"]
export type WizardSessionMode = (typeof SESSION_MODE_OPTIONS)[number]["value"]

/** Principal-facing choice: notarization vs consultation for upload / booking. */
export const APPOINTMENT_PURPOSE_OPTIONS = [
	{ value: "notarization", label: "Notarization" },
	{ value: "consultation", label: "Consultation" },
] as const

export type WizardAppointmentPurpose = (typeof APPOINTMENT_PURPOSE_OPTIONS)[number]["value"]

/**
 * Copy for every session mode, including the ones a principal may not currently pick.
 *
 * Which of these are actually offered is not decided here: the contract's
 * `PRINCIPAL_SELECTABLE_SESSION_MODES` is the single authority, so web and mobile cannot
 * drift apart on it. Hybrid keeps its copy ready for the day that list includes it again.
 */
const SESSION_MODE_COPY = {
	remote: {
		label: "Remote (REN)",
		description:
			"A notary validates your document, sends a quote, and schedules a video session. After you accept, you join the lobby for remote notarization (live signing or pre-signed confirmation).",
	},
	in_person: {
		label: "In-person (IEN)",
		description:
			"A notary validates your document and approves it for in-person electronic notarization. Signing continues in the IEN session at the notary's office.",
	},
	hybrid: {
		label: "Hybrid",
		description:
			"One notarization session where some principals or witnesses appear in person at the notary's office and others join on video. The notary assigns each signer's appearance during the session.",
	},
} satisfies Record<WizardSessionMode, { label: string; description: string }>

const CONSULTATION_SESSION_MODE_COPY = {
	remote: {
		label: "Remote",
		description:
			"Schedule a video consultation. You and the lawyer review documents together in a live session.",
	},
	in_person: {
		label: "In-person",
		description: "Meet at the office for a document review consultation with your lawyer.",
	},
	hybrid: {
		label: "Hybrid",
		description: "Some participants join the consultation in person and others on video.",
	},
} satisfies Record<WizardSessionMode, { label: string; description: string }>

function principalSessionModes(
	copy: Record<WizardSessionMode, { label: string; description: string }>
): { value: WizardSessionMode; label: string; description: string }[] {
	return PRINCIPAL_SELECTABLE_SESSION_MODES.map(value => ({ value, ...copy[value] }))
}

/** Principal-facing session mode choice for document review uploads. */
export const REVIEW_SESSION_MODES = principalSessionModes(SESSION_MODE_COPY)

/** Principal-facing session delivery for consultation uploads. */
export const REVIEW_CONSULTATION_SESSION_MODES = principalSessionModes(
	CONSULTATION_SESSION_MODE_COPY
)

/** Whether a mode arriving from a link or a restored draft may still be offered. */
export function isPrincipalUploadSessionMode(value: string): value is WizardSessionMode {
	return (
		SESSION_MODE_OPTIONS.some(option => option.value === value) &&
		isPrincipalSelectableSessionMode(value as WizardSessionMode)
	)
}

export function reviewSessionModesForPurpose(
	purpose: WizardAppointmentPurpose
): { value: WizardSessionMode; label: string; description: string }[] {
	return purpose === "consultation" ? REVIEW_CONSULTATION_SESSION_MODES : REVIEW_SESSION_MODES
}

export const MAX_PROPOSED_SLOTS = 3

export function formatBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function notarizationLabel(value: string | null | undefined): string {
	if (!value) return "—"
	return NOTARIZATION_TYPE_OPTIONS.find(o => o.value === value)?.label ?? value
}

export function sessionModeLabel(value: string): string {
	return SESSION_MODE_OPTIONS.find(o => o.value === value)?.label ?? value
}

export function appointmentPurposeLabel(value: string | null | undefined): string {
	if (!value) return "Notarization"
	return APPOINTMENT_PURPOSE_OPTIONS.find(o => o.value === value)?.label ?? value
}

export function formatSlotIso(iso: string): string {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso
	return d.toLocaleString(undefined, {
		dateStyle: "medium",
		timeStyle: "short",
	})
}

export type ReviewRequestStatus =
	| "open"
	| "pending"
	| "quote_sent"
	| "approved"
	| "rejected"
	| "declined"
	| "cancelled"

export type ReviewApprovedPath = "meeting" | "quicksign" | null

export function reviewStatusLabel(
	status: ReviewRequestStatus,
	approvedPath?: ReviewApprovedPath,
	notarizationComplete?: boolean
): string {
	switch (status) {
		case "open":
			return "Awaiting notary"
		case "pending":
			return "Awaiting review"
		case "quote_sent":
			return "Quote sent"
		case "approved":
			if (notarizationComplete) return "Completed"
			return approvedPath === "meeting" ? "Scheduled" : "Approved"
		case "rejected":
			return "Rejected"
		case "declined":
			return "Quote declined"
		case "cancelled":
			return "Cancelled"
	}
}

export const REVIEW_STATUS_VARIANT: Record<
	ReviewRequestStatus,
	"default" | "secondary" | "outline" | "destructive"
> = {
	open: "secondary",
	pending: "outline",
	quote_sent: "secondary",
	approved: "default",
	rejected: "destructive",
	declined: "destructive",
	cancelled: "outline",
}
