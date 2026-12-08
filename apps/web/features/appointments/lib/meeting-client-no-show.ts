/**
 * Client no-show handling in the live meeting.
 *
 * Hybrid sessions never use the client no-show flow (banner, grace prompt, no-show cancel, fee):
 * the booking client may appear in person and never join the video room. The backend enforces
 * the same rule, so this only keeps the ENP UI consistent with it.
 *
 * The same holds when the uploader ticked "I'm not a signer" (requester only): they are not
 * required to join, so the meeting never waits on them or offers a no-show cancel.
 *
 * Once notarization is complete (ENB signed), cancel / no-show is not offered — End session is
 * the close path. Consultations have no ENB book, so that gate does not apply to them.
 */
export function clientNoShowAppliesToSession(
	sessionMode: string | null | undefined,
	uploaderRequesterOnly?: boolean | null
): boolean {
	if (uploaderRequesterOnly) return false
	return sessionMode !== "hybrid"
}

/** Notarization appointments whose ENB book is done must not stay cancellable. */
export function notarizationCompleteBlocksCancel(input: {
	appointmentPurpose?: string | null
	enbSigningStatus?: string | null
}): boolean {
	if ((input.appointmentPurpose ?? "notarization") === "consultation") return false
	return input.enbSigningStatus === "completed"
}

/**
 * Whether the ENP should see client no-show UI (banner, grace prompt, Cancel appointment).
 * Requires an active non-hybrid session, an absent client, and incomplete notarization.
 */
export function clientNoShowUiEligible(input: {
	sessionMode: string | null | undefined
	status: string | null | undefined
	clientHasJoinedRoom: boolean
	appointmentPurpose?: string | null
	enbSigningStatus?: string | null
	uploaderRequesterOnly?: boolean | null
}): boolean {
	if (input.status !== "in_session") return false
	if (!clientNoShowAppliesToSession(input.sessionMode, input.uploaderRequesterOnly)) return false
	if (input.clientHasJoinedRoom) return false
	if (notarizationCompleteBlocksCancel(input)) return false
	return true
}

export type EndSessionConfirmVariant = "hybrid" | "without_client" | "standard"

/**
 * Which confirmation the ENP sees before ending the session. Ending is final for everyone, so it
 * never fires on a single tap.
 * - hybrid: a plain "End this session?" confirm, no no-show wording.
 * - non-hybrid, client absent: the existing "End session without the client?" confirm.
 * - non-hybrid, client joined: the standard "End this session?" confirm.
 */
export function endSessionConfirmVariant(input: {
	sessionMode: string | null | undefined
	clientHasJoinedRoom: boolean
	uploaderRequesterOnly?: boolean | null
}): EndSessionConfirmVariant {
	if (!clientNoShowAppliesToSession(input.sessionMode, input.uploaderRequesterOnly)) return "hybrid"
	return input.clientHasJoinedRoom ? "standard" : "without_client"
}

/** Confirm copy for the "standard" variant: non-hybrid session, client present. */
export const STANDARD_END_SESSION_CONFIRM_COPY = {
	title: "End this session?",
	description:
		"This ends the meeting for everyone and marks it completed. Clients can no longer rejoin. This can't be undone.",
	cancelLabel: "Cancel",
	confirmLabel: "End session",
} as const

export const HYBRID_END_SESSION_CONFIRM_COPY = {
	title: "End this session?",
	description: "This ends the meeting for everyone.",
	body: "Ending now closes the session as completed. This can’t be undone.",
	cancelLabel: "Cancel",
	confirmLabel: "End session",
} as const
