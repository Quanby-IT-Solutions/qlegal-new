import { HYBRID_MODE_LABEL } from "@repo/contracts"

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

/** Principal-facing REN / IEN / Hybrid choice for document review uploads. */
export const REVIEW_SESSION_MODES = [
	{
		value: "remote" as const,
		label: "Remote (REN)",
		description:
			"A notary validates your document, sends a quote, and schedules a video session. After you accept, you join the lobby for remote notarization (live signing or pre-signed confirmation).",
	},
	{
		value: "in_person" as const,
		label: "In-person (IEN)",
		description:
			"A notary validates your document and approves it for in-person electronic notarization. Signing continues in the IEN session at the notary's office.",
	},
	{
		value: "hybrid" as const,
		label: "Hybrid",
		description:
			"One session mixing IEN and REN. Choose whether you appear in person (signing link) or on video (meeting). Additional signers are each assigned IEN or REN later.",
	},
] satisfies { value: WizardSessionMode; label: string; description: string }[]

/** How the booking principal appears when session mode is hybrid. */
export const HYBRID_CLIENT_APPEARANCE_OPTIONS = [
	{
		value: "in_person" as const,
		label: "IEN — I appear in person",
		description:
			"You go to the notary's office and receive a document signing link. You do not join the video meeting.",
	},
	{
		value: "remote" as const,
		label: "REN — I appear on video",
		description:
			"You join the hybrid session on video. Other signers may still appear in person at the office.",
	},
] as const

export type WizardClientAppearanceMode = (typeof HYBRID_CLIENT_APPEARANCE_OPTIONS)[number]["value"]

/** Principal-facing session delivery for consultation uploads — remote (REN) only. */
export const REVIEW_CONSULTATION_SESSION_MODES = [
	{
		value: "remote" as const,
		label: "Remote (REN)",
		description:
			"Schedule a video consultation. You and the lawyer review documents together in a live session. Consultations are remote only — in-person (IEN) is not available.",
	},
] satisfies { value: WizardSessionMode; label: string; description: string }[]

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

/** Hybrid shows how the client chose to take part, e.g. "Hybrid - IEN" or "Hybrid - REN". */
export function sessionModeLabel(
	value: string,
	clientAppearanceMode?: "in_person" | "remote" | null
): string {
	const base = SESSION_MODE_OPTIONS.find(o => o.value === value)?.label ?? value
	if (value !== "hybrid" || !clientAppearanceMode) return base
	return HYBRID_MODE_LABEL[clientAppearanceMode]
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
	notarizationComplete?: boolean,
	/** Consultations wait on a lawyer; only a notarization waits on a notary. */
	appointmentPurpose?: string | null
): string {
	const isConsultation = (appointmentPurpose ?? "notarization") === "consultation"
	switch (status) {
		case "open":
			return isConsultation ? "Awaiting lawyer" : "Awaiting notary"
		case "pending":
			return "Awaiting review"
		case "quote_sent":
			return "Quote sent"
		case "approved":
			if (notarizationComplete) return "Completed"
			return approvedPath === "meeting" ? "Scheduled" : "Approved"
		// One word for every way an upload stops. `rejected` (the notary turned it down) and
		// `declined` (the client turned the quote down) have not been written since uploads
		// started returning to the open pool; the rows that still carry them read as what
		// they are to anyone looking now — cancelled. The reason is on the card.
		case "rejected":
		case "declined":
			return "Cancelled"
		case "cancelled":
			return "Cancelled"
	}
}

/**
 * Colour overrides on top of `REVIEW_STATUS_VARIANT`: "Awaiting notary" soft blue,
 * "Awaiting review" orange, "Approved" green.
 */
export function reviewStatusBadgeClass(
	status: ReviewRequestStatus,
	approvedPath?: ReviewApprovedPath,
	notarizationComplete?: boolean
): string | undefined {
	if (status === "open") {
		return "border-transparent bg-blue-500/10 text-blue-700 dark:bg-blue-400/15 dark:text-blue-300"
	}
	if (status === "pending") return "border-transparent bg-orange-500 text-white"
	if (status === "approved" && !notarizationComplete && approvedPath !== "meeting") {
		return "border-transparent bg-green-600 text-white"
	}
	return undefined
}

export const REVIEW_STATUS_VARIANT: Record<
	ReviewRequestStatus,
	"default" | "secondary" | "outline" | "destructive"
> = {
	open: "secondary",
	pending: "outline",
	quote_sent: "secondary",
	approved: "default",
	rejected: "outline",
	declined: "outline",
	cancelled: "outline",
}
