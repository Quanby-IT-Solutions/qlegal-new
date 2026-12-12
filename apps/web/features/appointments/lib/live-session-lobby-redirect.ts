import { sessionUsesVideoMeeting, type Appointment } from "@repo/contracts"

import {
	viewerIsHybridIenBookingClient,
	viewerIsIenGuestInvitee,
	viewerIsInPersonIenBookingClient,
} from "./meeting-access"

type AppointmentForLobbyRedirect = Pick<
	Appointment,
	| "status"
	| "sessionMode"
	| "appointmentPurpose"
	| "kind"
	| "clientId"
	| "enpId"
	| "canRejoin"
	| "clientAppearanceMode"
	| "viewerIsGuestInvitee"
	| "viewerAppearanceMode"
>

/**
 * Whether `/appointments/:id` should send a live remote participant to the lobby
 * until their location check for this appointment is complete.
 *
 * Rules:
 * - Only `in_session` remote or hybrid (REN / video) appointments.
 * - Only the assigned ENP, the booking client, or a video guest signer who must join.
 * - Skip confirmed-but-not-started, completed/ended/cancelled, consultations
 *   (location is not required), in-person IEN, hybrid in-person seats, and
 *   admins or other non-participants.
 * - Skip when the lobby location check is already done, still loading, or the
 *   person arrived from the lobby via `?from=lobby` (so Back can show details).
 * - Skip when the lobby is not joinable (`canRejoin` is false).
 * - Skip when the assigned ENP still needs eDST / View Details on this page
 *   (`edstStartBlocked`) so a live session cannot bounce them past the receipt card.
 * - `locationStatusReady` must be true only after a successful getLobbyStatus
 *   fetch for this mount — not a stale React Query cache from an earlier visit.
 */
export function shouldRedirectAppointmentDetailToLobby(input: {
	appointment: AppointmentForLobbyRedirect | null | undefined
	viewerUserId: string | null | undefined
	locationVerified: boolean
	locationStatusReady: boolean
	escapedFromLobby: boolean
	/** Assigned ENP still blocked by incomplete/loading eDST — keep them on details. */
	edstStartBlocked?: boolean
}): boolean {
	if (input.escapedFromLobby) return false

	const apt = input.appointment
	if (!apt) return false
	if (apt.status !== "in_session") return false
	if ((apt.appointmentPurpose ?? "notarization") === "consultation") return false
	if (!sessionUsesVideoMeeting(apt.sessionMode)) return false

	const viewerUserId = input.viewerUserId
	if (!viewerUserId) return false

	if (viewerIsHybridIenBookingClient(apt, viewerUserId)) return false
	if (viewerIsInPersonIenBookingClient(apt, viewerUserId)) return false
	if (viewerIsIenGuestInvitee(apt)) return false

	const isEnp = viewerUserId === apt.enpId
	const isClient = viewerUserId === apt.clientId
	const isVideoGuest = apt.viewerIsGuestInvitee === true && sessionUsesVideoMeeting(apt.sessionMode)
	if (!isEnp && !isClient && !isVideoGuest) return false

	// Incomplete eDST must be finished on the appointment detail page, not the lobby.
	if (isEnp && input.edstStartBlocked) return false

	if (!apt.canRejoin) return false
	if (!input.locationStatusReady) return false
	if (input.locationVerified) return false
	return true
}

/**
 * Whether `/appointments/:id/meeting` should bounce to the lobby because the
 * viewer has no recent allowed location verification.
 *
 * Guest invitees stay on `/meeting` (the lobby route immediately sends `?guest=`
 * links back here). Consultations skip the location gate. Cancelled or otherwise
 * unjoinable appointments keep their existing unavailable panel.
 *
 * `locationStatusReady` must mean a successful getLobbyStatus result for this
 * mount (not a stale React Query cache from the first bounce). A valid join
 * payload means the lobby already passed the server location gate, so do not
 * kick them out while status is still refetching or if the TTL later expires
 * mid-call.
 */
export function shouldRedirectMeetingToLobby(input: {
	isGuestInvite: boolean
	isConsultation: boolean
	canOpenMeeting: boolean
	locationStatusReady: boolean
	locationVerified: boolean
	issueJoinLocationFailed: boolean
	hasValidJoinPayload?: boolean
}): boolean {
	if (input.isGuestInvite) return false
	if (input.isConsultation) return false
	if (!input.canOpenMeeting) return false
	if (input.issueJoinLocationFailed) return true
	if (input.hasValidJoinPayload) return false
	if (!input.locationStatusReady) return false
	return !input.locationVerified
}

/**
 * Ready for a lobby redirect decision only after a successful getLobbyStatus
 * fetch for this mount. Stale `{verified:false}` left from the first bounce to
 * the lobby must not kick someone who just finished checks and re-entered.
 * Query errors also stay "not ready" so a flaky status call cannot loop them.
 */
export function isLobbyLocationStatusReadyForRedirect(query: {
	isFetchedAfterMount: boolean
	isSuccess: boolean
}): boolean {
	return query.isFetchedAfterMount && query.isSuccess
}
