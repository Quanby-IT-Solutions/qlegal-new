/** Minimum guest-invite TTL when no schedule is available (48 hours). */
export const GUEST_INVITE_MIN_TTL_MS = 48 * 3600_000

/** Keep the link valid for this long after the scheduled start. */
export const GUEST_INVITE_AFTER_SCHEDULE_MS = 7 * 24 * 3600_000

/**
 * Guest invite links must stay valid when the ENP notifies signers early —
 * including witnesses whose meeting is on a later split schedule.
 */
export function computeGuestInviteExpiresAt(args: {
	now?: Date
	scheduledAt?: Date | string | null
}): Date {
	const now = args.now ?? new Date()
	const minExpiry = new Date(now.getTime() + GUEST_INVITE_MIN_TTL_MS)
	if (!args.scheduledAt) return minExpiry

	const scheduled =
		args.scheduledAt instanceof Date ? args.scheduledAt : new Date(args.scheduledAt)
	if (Number.isNaN(scheduled.getTime())) return minExpiry

	const fromSchedule = new Date(scheduled.getTime() + GUEST_INVITE_AFTER_SCHEDULE_MS)
	return fromSchedule.getTime() > minExpiry.getTime() ? fromSchedule : minExpiry
}
