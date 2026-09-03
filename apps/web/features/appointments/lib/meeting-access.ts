import {
	CLIENT_NO_SHOW_CANCEL_REASON,
	sessionUsesVideoMeeting,
	type Appointment,
	type MeetingPaymentStatus,
} from "@repo/contracts"

/** `sessionStorage` key: client was redirected because the ENP ended the meeting (toast on appointments list). */
export const MEETING_ENDED_BY_NOTARY_STORAGE_KEY = "qlegal-meeting-ended-by-notary"

/**
 * True when the participant may open the lobby and join the LiveKit room.
 * Confirmed bookings always get a lobby path (ENP starts session from there); `canStart` is only a time-window hint from the API.
 * Pure in-person IEN appointments never use a LiveKit lobby.
 */
export function canAccessMeetingLobby(apt: Appointment): boolean {
	if (!sessionUsesVideoMeeting(apt.sessionMode)) return false
	return apt.status === "confirmed" || (apt.status === "in_session" && apt.canRejoin)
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

/** True when the appointment was auto-cancelled because the client never joined after session start. */
export function isClientNoShowCancellation(apt: Appointment): boolean {
	return (
		apt.status === "cancelled" &&
		apt.cancelReasonCode === "client_unresponsive" &&
		apt.declineReason === CLIENT_NO_SHOW_CANCEL_REASON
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
 * True when the meeting UI must block until the participant shares a tab/screen.
 * Gated by `NEXT_PUBLIC_MEETING_REQUIRE_SCREEN_SHARE=true`; consultation and in-person never require it.
 */
export function isMeetingScreenShareRequired(input: {
	requireScreenShareEnv: boolean
	kind: Appointment["kind"]
	sessionMode: Appointment["sessionMode"]
	appointmentPurpose: Appointment["appointmentPurpose"]
}): boolean {
	if (!input.requireScreenShareEnv) return false
	if (input.kind === "commission_hearing") return false
	if (input.sessionMode === "in_person") return false
	if ((input.appointmentPurpose ?? "notarization") === "consultation") return false
	return true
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
