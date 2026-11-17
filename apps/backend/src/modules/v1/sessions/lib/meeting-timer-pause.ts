/**
 * When the ENP leaves mid-session the meeting is paused. The booked end time
 * (`meetingEndsAt`) stays fixed until they rejoin; on resume it is pushed forward
 * by the pause duration so the countdown only burns while the notary is present.
 */
export function meetingEndsAtAfterPauseResume(input: {
	meetingEndsAt: Date | null
	pausedAt: Date
	resumedAt: Date
}): Date | null {
	if (!input.meetingEndsAt) return null
	const pauseMs = Math.max(0, input.resumedAt.getTime() - input.pausedAt.getTime())
	return new Date(input.meetingEndsAt.getTime() + pauseMs)
}

/** Wall-clock remaining ms; freezes at pause when `pausedAtMs` is set. */
export function meetingRemainingMs(input: {
	meetingEndsAtMs: number
	nowMs: number
	pausedAtMs: number | null
}): number {
	const referenceMs = input.pausedAtMs ?? input.nowMs
	return Math.max(0, input.meetingEndsAtMs - referenceMs)
}
