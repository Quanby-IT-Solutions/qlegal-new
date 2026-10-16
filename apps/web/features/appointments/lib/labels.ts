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

export type SessionModeViewer = "client" | "enp" | "other"

/**
 * Hybrid sessions mix video (REN) and in-person (IEN) signers, so the label says how the viewer
 * takes part: the notary always joins by video; the booking client follows their own choice.
 * Other participants only see "Hybrid" because their mode is not part of the appointment.
 */
export function sessionModeDisplayLabel(
	appointment: Pick<Appointment, "sessionMode" | "clientAppearanceMode">,
	viewer: SessionModeViewer = "other"
): string {
	if (appointment.sessionMode !== "hybrid") return SESSION_MODE_LABELS[appointment.sessionMode]
	if (viewer === "enp") return "Hybrid - REN"
	if (viewer === "client" && appointment.clientAppearanceMode) {
		return appointment.clientAppearanceMode === "in_person" ? "Hybrid - IEN" : "Hybrid - REN"
	}
	return SESSION_MODE_LABELS.hybrid
}
