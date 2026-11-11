import { HYBRID_MODE_LABEL, type Appointment, type SignerAppearanceMode } from "@repo/contracts"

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

/** Confirmed after a reschedule, waiting for the new start window to open. */
export function isAppointmentRescheduledWaiting(
	appointment: Pick<Appointment, "status" | "rescheduledAt" | "canStart">
): boolean {
	return (
		appointment.status === "confirmed" &&
		appointment.rescheduledAt != null &&
		appointment.canStart === false
	)
}

export function appointmentStatusDisplayLabel(
	appointment: Pick<Appointment, "status" | "rescheduledAt" | "canStart">
): string {
	if (isAppointmentRescheduledWaiting(appointment)) return "Rescheduled"
	return STATUS_LABELS[appointment.status]
}

/** Amber chip classes when the appointment is waiting on a new reschedule slot. */
export const RESCHEDULED_STATUS_BADGE_CLASSNAME =
	"border-transparent bg-orange-100 text-orange-950 dark:bg-orange-500/20 dark:text-orange-100"

export const NOTARIZATION_TYPE_LABELS: Record<Appointment["notarizationType"], string> = {
	acknowledgment: "Acknowledgment",
	jurat: "Jurat",
	oath_affirmation: "Oath / Affirmation",
	signature_witnessing: "Signature Witnessing",
	copy_certification: "Certified True Copy",
	inspection_request: "Inspection Request",
	reproduction_request: "Reproduction Request",
}

/** Header / menu CTA to open ENB signing in a live meeting. */
export const ENB_SIGN_ACTION_LABELS: Record<Appointment["notarizationType"], string> = {
	acknowledgment: "Sign Acknowledgement",
	jurat: "Sign Jurat",
	oath_affirmation: "Sign Oath / Affirmation",
	signature_witnessing: "Sign Signature Witnessing",
	copy_certification: "Sign Certified True Copy",
	inspection_request: "Sign Inspection Request",
	reproduction_request: "Sign Reproduction Request",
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
 * Invited participants see the mode assigned to them when it is passed in, otherwise "Hybrid".
 */
export function sessionModeDisplayLabel(
	appointment: Pick<Appointment, "sessionMode" | "clientAppearanceMode">,
	viewer: SessionModeViewer = "other",
	/** An invited participant's assigned mode; they see it but never choose it. */
	participantAppearanceMode?: SignerAppearanceMode | null
): string {
	if (appointment.sessionMode !== "hybrid") return SESSION_MODE_LABELS[appointment.sessionMode]
	if (viewer === "enp") return HYBRID_MODE_LABEL.remote
	if (viewer === "client" && appointment.clientAppearanceMode) {
		return HYBRID_MODE_LABEL[appointment.clientAppearanceMode]
	}
	if (viewer === "other" && participantAppearanceMode) {
		return HYBRID_MODE_LABEL[participantAppearanceMode]
	}
	return SESSION_MODE_LABELS.hybrid
}
