/** The four stages a client sees on a scheduled REN / meeting upload (mobile progress strip). */
export const CLIENT_SESSION_PROGRESS_STEPS = [
	"Approved",
	"Session link via QChat",
	"Signing",
	"Completed",
] as const

export type ClientSessionProgressInput = {
	notarizationComplete: boolean
	/** Appointment status of the approved meeting (`confirmed`, `in_session`, `ended`, …). */
	meetingStatus: string | null | undefined
	/** The session is live and the client can rejoin it. */
	sessionLive: boolean
	/** The start window is open (the lobby link is available). */
	startWindowOpen: boolean
}

/**
 * Index of the step the client is on. Steps before it are done.
 * Returns {@link CLIENT_SESSION_PROGRESS_STEPS}.length when everything is complete.
 */
export function clientSessionProgressIndex(input: ClientSessionProgressInput): number {
	if (input.notarizationComplete || input.meetingStatus === "ended") {
		return CLIENT_SESSION_PROGRESS_STEPS.length
	}
	if (input.sessionLive || input.meetingStatus === "in_session" || input.startWindowOpen) return 2
	return 1
}
