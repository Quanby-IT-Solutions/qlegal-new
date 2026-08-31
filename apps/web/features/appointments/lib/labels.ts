import type { Appointment } from "@repo/contracts"

export type AppointmentStatus = Appointment["status"]

export const STATUS_LABELS: Record<AppointmentStatus, string> = {
	pending: "Pending",
	quote_sent: "Quote sent",
	confirmed: "Confirmed",
	in_session: "In Session",
	ended: "Ended",
	declined: "Declined",
	cancelled: "Cancelled",
}

export const NOTARIZATION_TYPE_LABELS: Record<Appointment["notarizationType"], string> = {
	acknowledgment: "Acknowledgment",
	jurat: "Jurat",
	oath_affirmation: "Oath / Affirmation",
	copy_certification: "Copy Certification",
	signature_witnessing: "Signature Witnessing",
}

/** Header / menu CTA to open ENB signing in a live meeting. */
export const ENB_SIGN_ACTION_LABELS: Record<Appointment["notarizationType"], string> = {
	acknowledgment: "Sign Acknowledgement",
	jurat: "Sign Jurat",
	oath_affirmation: "Sign Oath / Affirmation",
	copy_certification: "Sign Copy Certification",
	signature_witnessing: "Sign Signature Witnessing",
}

export function enbSignActionLabel(
	notarizationType: Appointment["notarizationType"] = "acknowledgment"
): string {
	return ENB_SIGN_ACTION_LABELS[notarizationType]
}

/** Presigned IEN / REN demo flows default to acknowledgment ENB copy. */
export const PRESIGNED_ENB_SIGN_BUTTON_LABEL = ENB_SIGN_ACTION_LABELS.acknowledgment

export const SESSION_MODE_LABELS: Record<Appointment["sessionMode"], string> = {
	remote: "Remote",
	in_person: "In-Person",
	hybrid: "Hybrid",
}
