import {
	CLIENT_NO_SHOW_CANCEL_REASON,
	ENP_NO_SHOW_CANCEL_REASON,
	sessionUsesVideoMeeting,
	signerUsesIenSigningPath,
	type Appointment,
	type MeetingPaymentStatus,
} from "@repo/contracts"

/** `sessionStorage` key: client was redirected because the ENP ended the meeting (toast on appointments list). */
export const MEETING_ENDED_BY_NOTARY_STORAGE_KEY = "qlegal-meeting-ended-by-notary"

/**
 * True when the participant may open the lobby and join the LiveKit room.
 * Confirmed bookings always get a lobby path (ENP starts session from there); `canStart` is only a time-window hint from the API.
 * Pure in-person IEN appointments never use a LiveKit lobby.
 * Hybrid booking clients who chose IEN also skip the lobby (they use `/ien-sign`), and so do
 * hybrid guest invitees whose seat is in-person.
 */
export function canAccessMeetingLobby(
	apt: Appointment,
	opts?: { viewerUserId?: string | null }
): boolean {
	if (!sessionUsesVideoMeeting(apt.sessionMode)) return false
	if (viewerIsHybridIenBookingClient(apt, opts?.viewerUserId)) return false
	if (viewerIsHybridIenGuestInvitee(apt)) return false
	return apt.status === "confirmed" || (apt.status === "in_session" && apt.canRejoin)
}

/**
 * Invited guest principal or witness on a hybrid session whose seat is in-person (IEN). They
 * sign at `/ien-sign` and are never admitted to the LiveKit room, so the lobby would only
 * answer "You do not have access to this session."
 */
export function viewerIsHybridIenGuestInvitee(
	apt: Pick<Appointment, "sessionMode" | "viewerIsGuestInvitee" | "viewerAppearanceMode">
): boolean {
	return (
		apt.sessionMode === "hybrid" &&
		apt.viewerIsGuestInvitee === true &&
		signerUsesIenSigningPath(apt.sessionMode, apt.viewerAppearanceMode)
	)
}

/**
 * Invited guest principal or witness who signs on `/ien-sign`: any guest on a pure in-person
 * (IEN) booking, or a hybrid guest whose seat is in-person.
 */
export function viewerIsIenGuestInvitee(
	apt: Pick<Appointment, "sessionMode" | "viewerIsGuestInvitee" | "viewerAppearanceMode">
): boolean {
	return (
		apt.viewerIsGuestInvitee === true &&
		signerUsesIenSigningPath(apt.sessionMode, apt.viewerAppearanceMode)
	)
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

/**
 * Booking principal of a pure in-person (IEN) notarization. Like the hybrid in-person client,
 * they sign on `/ien-sign` as the principal and never use a LiveKit lobby.
 */
export function viewerIsInPersonIenBookingClient(
	apt: Pick<Appointment, "kind" | "sessionMode" | "appointmentPurpose" | "clientId">,
	viewerUserId: string | null | undefined
): boolean {
	return (
		isInPersonIenNotarizationAppointment(apt) &&
		Boolean(viewerUserId) &&
		viewerUserId === apt.clientId
	)
}

/** Booking principal who signs on `/ien-sign`: hybrid in-person, or pure in-person (IEN). */
export function viewerSignsOnIenAsBookingClient(
	apt: Pick<
		Appointment,
		"kind" | "sessionMode" | "appointmentPurpose" | "clientAppearanceMode" | "clientId"
	>,
	viewerUserId: string | null | undefined
): boolean {
	return (
		viewerIsHybridIenBookingClient(apt, viewerUserId) ||
		viewerIsInPersonIenBookingClient(apt, viewerUserId)
	)
}

/** In-person QuickSign (IEN) — signing uses `/ien-sign`, not a LiveKit lobby. */
export function isInPersonQuicksignAppointment(
	apt: Pick<Appointment, "kind" | "sessionMode">
): boolean {
	return apt.kind === "quicksign" && apt.sessionMode === "in_person"
}

/**
 * ENP "Open IEN session" target: live quicksign IEN, or the paid in-person quote shell.
 * Quote payment keeps `kind: "standard"` until Open IEN upgrades the appointment to
 * quicksign + in_session — without this, the detail page shows "Start session" with no CTA.
 */
export function isInPersonIenNotarizationAppointment(
	apt: Pick<Appointment, "kind" | "sessionMode" | "appointmentPurpose">
): boolean {
	if (apt.sessionMode !== "in_person") return false
	if ((apt.appointmentPurpose ?? "notarization") === "consultation") return false
	return apt.kind === "quicksign" || apt.kind === "standard"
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

/**
 * `/appointments/{id}/ien-sign` link. `documentFileId` is optional: without it the sign page
 * resolves a default document itself (see `resolveDefaultIenSignDocumentFileId`).
 */
export function buildIenSignHref(args: {
	appointmentId: string
	role: "enp" | "principal" | "witness"
	documentFileId?: string | null
}): string {
	const params = new URLSearchParams()
	const documentFileId = args.documentFileId?.trim()
	if (documentFileId) params.set("documentFileId", documentFileId)
	params.set("role", args.role)
	return `/appointments/${args.appointmentId}/ien-sign?${params.toString()}`
}

/**
 * Where an in-person QuickSign (IEN) participant should land instead of the LiveKit
 * meeting URL, which has no lobby and would otherwise show "Outside time window".
 * The ENP returns to the IEN session workspace; others to the appointment page.
 */
export function ienInPersonReturnPath(args: { isEnp: boolean; appointmentId: string }): string {
	return args.isEnp ? "/ien-session" : `/appointments/${args.appointmentId}`
}

/**
 * Post-sign / "back" target from IEN sign (and qsign-sign fallback when the tab cannot close).
 *
 * Anyone finishing `/ien-sign` (pure IEN or hybrid in-person) goes to the appointment
 * detail page (ENP → `/ien-session`) — never `/meeting`, which is LiveKit-only.
 * Hybrid booking clients who chose IEN also skip `/meeting` even if they landed on
 * `/qsign-sign`. Remote video parties still return to `/meeting`.
 */
export function appointmentSessionReturnPath(args: {
	appointmentId: string
	appointment?: Pick<
		Appointment,
		"kind" | "sessionMode" | "clientAppearanceMode" | "clientId"
	> | null
	isEnp: boolean
	/** Set when leaving `/ien-sign` (includes hybrid in-person principals/witnesses). */
	fromIenSign?: boolean
	viewerUserId?: string | null
}): string {
	if (
		args.fromIenSign ||
		(args.appointment && isInPersonQuicksignAppointment(args.appointment)) ||
		(args.appointment &&
			viewerIsHybridIenBookingClient(args.appointment, args.viewerUserId ?? null))
	) {
		return ienInPersonReturnPath({ isEnp: args.isEnp, appointmentId: args.appointmentId })
	}
	return `/appointments/${args.appointmentId}/meeting`
}

/**
 * Pick the document an IEN signer should sign when the sign link has no `documentFileId`
 * (e.g. hybrid "Open signing" from Transactions).
 *
 * - A document assigned to the viewer wins (only when exactly one, unless appointment-document
 *   fallback is allowed, which takes the first assigned one).
 * - With fallback (the hybrid booking client), use the oldest appointment document when nothing
 *   is assigned yet — same idea as `sendHybridClientIenSigningLink`. The server treats the
 *   booking client as the principal before any assignment.
 * - Without fallback, `null` keeps the "Waiting for document assignment" card. Invited guests
 *   never get the fallback: the server refuses their attestation until the notary assigns them.
 */
export function resolveDefaultIenSignDocumentFileId(args: {
	isHybridIenBookingClient: boolean
	/**
	 * Opt another viewer into the appointment-document fallback. `/ien-sign` passes it for the
	 * hybrid booking client only; not for invited guests (see above).
	 */
	allowAppointmentDocumentFallback?: boolean
	/** Documents with a pending signature request for this viewer + role on this appointment. */
	assignedDocumentFileIds: readonly string[]
	/** Appointment documents (any order). */
	attachments: readonly { fileObjectId?: string | null; linkedAt?: string | null }[]
}): string | null {
	const allowFallback =
		args.isHybridIenBookingClient || args.allowAppointmentDocumentFallback === true
	const assigned = [...new Set(args.assignedDocumentFileIds.map(id => id.trim()).filter(Boolean))]
	if (assigned.length === 1) return assigned[0]!
	if (!allowFallback) return null
	if (assigned.length > 0) return assigned[0]!

	const docs = args.attachments
		.map((a, index) => ({
			id: a.fileObjectId?.trim() ?? "",
			time: a.linkedAt ? new Date(a.linkedAt).getTime() : Number.NaN,
			index,
		}))
		.filter(d => d.id)
	if (!docs.length) return null
	docs.sort((a, b) => {
		const at = Number.isNaN(a.time) ? Number.POSITIVE_INFINITY : a.time
		const bt = Number.isNaN(b.time) ? Number.POSITIVE_INFINITY : b.time
		return at === bt ? a.index - b.index : at - bt
	})
	return docs[0]!.id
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

/**
 * True when a live-meeting participant (booking client or invited guest principal/witness)
 * should leave the room after the ENP ends the session. ENP stays for the post-end panel.
 */
export function shouldExitLiveMeetingAfterSessionEnded(input: {
	appointmentStatus: Appointment["status"] | null | undefined
	isEnp: boolean
}): boolean {
	return input.appointmentStatus === "ended" && !input.isEnp
}

/**
 * Live room closed because the ENP rescheduled mid-session. Appointment stays confirmed —
 * do not show the notarization "Session complete" panel.
 */
export function isSessionEndedForReschedule(
	reason: "completed" | "rescheduled" | string | null | undefined
): boolean {
	return reason === "rescheduled"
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
 * ENP is never locked. Cash and billing-arrangement (`billed`) quotes settle outside the platform.
 */
export function isMeetingNotarizedPdfLocked(
	paymentStatus: MeetingPaymentStatus | null | undefined,
	isEnp: boolean
): boolean {
	if (isEnp) return false
	if (!paymentStatus?.required) return false
	if (
		paymentStatus.bookingPaymentMethod === "billed" ||
		paymentStatus.bookingPaymentMethod === "cash" ||
		paymentStatus.bookingPaymentMethod === "waived"
	) {
		return false
	}
	return !paymentStatus.paid
}
