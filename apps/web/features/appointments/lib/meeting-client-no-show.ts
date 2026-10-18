/**
 * Client no-show handling in the live meeting.
 *
 * Hybrid sessions never use the client no-show flow (banner, grace prompt, no-show cancel, fee):
 * the booking client may appear in person and never join the video room. The backend enforces
 * the same rule, so this only keeps the ENP UI consistent with it.
 */
export function clientNoShowAppliesToSession(sessionMode: string | null | undefined): boolean {
	return sessionMode !== "hybrid"
}

export type EndSessionConfirmVariant = "hybrid" | "without_client"

/**
 * Which confirmation (if any) the ENP sees before ending the session.
 * - hybrid: always a plain "End this session?" confirm, no no-show wording.
 * - non-hybrid, client absent: the existing "End session without the client?" confirm.
 * - non-hybrid, client joined: end directly (null).
 */
export function endSessionConfirmVariant(input: {
	sessionMode: string | null | undefined
	clientHasJoinedRoom: boolean
}): EndSessionConfirmVariant | null {
	if (!clientNoShowAppliesToSession(input.sessionMode)) return "hybrid"
	return input.clientHasJoinedRoom ? null : "without_client"
}

export const HYBRID_END_SESSION_CONFIRM_COPY = {
	title: "End this session?",
	description: "This ends the meeting for everyone.",
	body: "Ending now closes the session as completed. This can’t be undone.",
	cancelLabel: "Cancel",
	confirmLabel: "End session",
} as const
