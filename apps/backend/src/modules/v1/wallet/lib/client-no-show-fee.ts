/** Matches `CLIENT_NO_SHOW_CANCEL_REASON` from @repo/contracts (kept local for unit tests). */
export const CLIENT_NO_SHOW_CANCEL_REASON =
	"Client unresponsive (no-show after session start)" as const

export const HYBRID_CLIENT_NO_SHOW_UNAVAILABLE_REASON =
	"Client no-show cancel is not available for hybrid sessions. The client may appear in person instead of joining the video room, so end the session instead." as const

/**
 * Hybrid sessions never use client no-show cancel: the booking client may appear in person
 * (IEN) and never join the video room.
 */
export function clientNoShowCancelAllowed(input: {
	sessionMode: string | null | undefined
}): boolean {
	return input.sessionMode !== "hybrid"
}

/** Why the ENP client no-show cancel is refused for this appointment, or null when allowed. */
export function clientNoShowCancelBlockedReason(input: {
	sessionMode: string | null | undefined
}): string | null {
	return clientNoShowCancelAllowed(input) ? null : HYBRID_CLIENT_NO_SHOW_UNAVAILABLE_REASON
}
