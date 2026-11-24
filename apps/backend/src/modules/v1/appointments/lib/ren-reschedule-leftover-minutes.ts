/**
 * Remaining REN meeting minutes to bank onto the next Start meeting after a
 * mid-session ENP reschedule ends the live room.
 */
export function renRescheduleLeftoverMinutes(args: {
	meetingEndsAt: Date | string | null | undefined
	now: Date
	fallbackDurationMinutes: number
}): number {
	const fallback = Math.max(1, Math.floor(args.fallbackDurationMinutes || 1))
	if (!args.meetingEndsAt) return fallback

	const endsAt =
		args.meetingEndsAt instanceof Date ? args.meetingEndsAt : new Date(args.meetingEndsAt)
	if (Number.isNaN(endsAt.getTime())) return fallback

	const remainingMs = endsAt.getTime() - args.now.getTime()
	if (remainingMs <= 0) return 1
	return Math.max(1, Math.ceil(remainingMs / 60_000))
}
