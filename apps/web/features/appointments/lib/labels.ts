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
		appointment.rescheduledAt !== null &&
		appointment.rescheduledAt !== undefined &&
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

/** Header, menu, and dialog CTA to open ENB signing. Static for every act type. */
export const ENB_SIGN_ACTION_LABEL = "Sign ENB"

export function enbSignActionLabel(
	_notarizationType: Appointment["notarizationType"] = "acknowledgment"
): string {
	return ENB_SIGN_ACTION_LABEL
}

/** Presigned IEN / REN demo flows use the same ENB signing CTA. */
export const PRESIGNED_ENB_SIGN_BUTTON_LABEL = ENB_SIGN_ACTION_LABEL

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
