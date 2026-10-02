import {
	CLIENT_NO_SHOW_CANCEL_REASON,
	ENP_NO_SHOW_CANCEL_REASON,
	sessionUsesVideoMeeting,
	type Appointment,
	type MeetingPaymentStatus,
} from "@repo/contracts"

/** `sessionStorage` key: client was redirected because the ENP ended the meeting (toast on appointments list). */
export const MEETING_ENDED_BY_NOTARY_STORAGE_KEY = "qlegal-meeting-ended-by-notary"

/** `sessionStorage` key: appointment id the client just finished, so the rating prompt targets it first. */
export const RATE_ENP_AFTER_SESSION_STORAGE_KEY = "qlegal-rate-enp-after-session"

export function rememberEndedSessionForRating(appointmentId: string): void {
	try {
		sessionStorage.setItem(RATE_ENP_AFTER_SESSION_STORAGE_KEY, appointmentId)
	} catch {
		/* ignore quota / private mode */
	}
}

/**
 * True when the participant may open the lobby and join the LiveKit room.
 * Confirmed bookings always get a lobby path (ENP starts session from there); `canStart` is only a time-window hint from the API.
 * Pure in-person IEN appointments never use a LiveKit lobby.
 * Hybrid booking clients who chose IEN also skip the lobby (they use `/ien-sign`).
 */
export function canAccessMeetingLobby(
	apt: Appointment,
	opts?: { viewerUserId?: string | null }
): boolean {
	if (!sessionUsesVideoMeeting(apt.sessionMode)) return false
	if (viewerIsHybridIenBookingClient(apt, opts?.viewerUserId)) return false
	return apt.status === "confirmed" || (apt.status === "in_session" && apt.canRejoin)
}

/** Booking principal on a hybrid session who chose in-person (IEN) appearance. */
export function viewerIsHybridIenBookingClient(
	apt: Pick<Appointment, "sessionMode" | "clientAppearanceMode" | "clientId">,
	viewerUserId: string | null | undefined
): boolean {
	return (
		apt.sessionMode === "hybrid" &&
		apt.clientAppearanceMode === "in_person" &&
		Boolean(viewerUserId) &&
		viewerUserId === apt.clientId
	)
}

/** In-person QuickSign (IEN) — signing uses `/ien-sign`, not a LiveKit lobby. */
export function isInPersonQuicksignAppointment(
	apt: Pick<Appointment, "kind" | "sessionMode">
): boolean {
	return apt.kind === "quicksign" && apt.sessionMode === "in_person"
}

/**
 * Resolve the IEN sign path when someone opens the lobby URL for an in-person QuickSign appointment.
 * Role: ENP → enp, appointment client → principal, otherwise witness (invite guests).
 */
export function resolveIenSignPathFromLobby(args: {
	appointmentId: string
	documentFileId: string
	currentUserId: string | undefined
	enpId: string
	clientId: string
}): string {
	const role =
		args.currentUserId && args.currentUserId === args.enpId
			? "enp"
			: args.currentUserId && args.currentUserId === args.clientId
				? "principal"
				: "witness"
	const params = new URLSearchParams({
		documentFileId: args.documentFileId,
		role,
	})
	return `/appointments/${args.appointmentId}/ien-sign?${params.toString()}`
}

/** True when a principal hits a lobby URL after the ENP has ended the session. */
export function shouldRedirectEndedPrincipalLobby(
	apt: Appointment,
	currentUserId: string | undefined
): boolean {
	return apt.status === "ended" && Boolean(currentUserId && apt.clientId === currentUserId)
}

/** True when a principal hits a terminal session route that should return to appointments. */
export function shouldRedirectUnavailablePrincipalSessionRoute(
	apt: Appointment,
	currentUserId: string | undefined
): boolean {
	return shouldRedirectEndedPrincipalLobby(apt, currentUserId)
}

/** True when the appointment was cancelled because the client never joined after session start. */
export function isClientNoShowCancellation(apt: Appointment): boolean {
	return (
		apt.status === "cancelled" &&
		apt.cancelReasonCode === "client_unresponsive" &&
		apt.declineReason === CLIENT_NO_SHOW_CANCEL_REASON
	)
}

/** True when the appointment was cancelled because the ENP never joined after session start. */
export function isEnpNoShowCancellation(apt: Appointment): boolean {
	return (
		apt.status === "cancelled" &&
		apt.cancelReasonCode === "enp_unresponsive" &&
		apt.declineReason === ENP_NO_SHOW_CANCEL_REASON
	)
}

/** True when session fees were paid and no further meeting documents may be uploaded.
 * Consultation meetings keep uploads open after payment (mutual mid-session sharing).
 */
export function isMeetingDocumentUploadLocked(
	paymentStatus?: MeetingPaymentStatus | null,
	options?: { isConsultation?: boolean }
): boolean {
	if (options?.isConsultation) return false
	if (!paymentStatus?.required) return false
	return paymentStatus.paid === true && paymentStatus.status === "succeeded"
}

/**
 * True when clients/witnesses must not view or download notarized PDFs until session payment succeeds.
 * ENP is never locked.
 */
export function isMeetingNotarizedPdfLocked(
	paymentStatus: MeetingPaymentStatus | null | undefined,
	isEnp: boolean
): boolean {
	if (isEnp) return false
	if (!paymentStatus?.required) return false
	return !paymentStatus.paid
}
