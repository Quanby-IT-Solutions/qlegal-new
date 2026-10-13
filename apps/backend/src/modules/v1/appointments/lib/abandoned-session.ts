import { scheduledSessionEnd } from "./compute-can-start"

/**
 * PAL-127: an `in_session` appointment ends on its own this long after its scheduled end,
 * provided nobody is connected. Product rule, decided by the product owner.
 */
export const ABANDONED_SESSION_GRACE_MINUTES = 60

/** Recorded on the `audit_events` row written when the job ends a session. */
export const ABANDONED_SESSION_REASON = "auto-ended: abandoned"
export const ABANDONED_SESSION_AUDIT_EVENT = "appointment.session_auto_ended"

/** Sessions examined per cron run; the rest are picked up on the next run. */
export const ABANDONED_SESSION_BATCH_LIMIT = 50

export type AbandonedSessionCandidate = {
	appointmentId: string
	/** LiveKit rooms of this appointment that are not marked ended. */
	liveRoomNames: string[]
	/** Open `livekit_participant_sessions` rows (webhook-fed); the fallback presence signal. */
	openParticipantSessions: number
}

/** A session whose scheduled end is before this instant is past the abandonment limit. */
export function abandonedSessionCutoff(now: Date): Date {
	return new Date(now.getTime() - ABANDONED_SESSION_GRACE_MINUTES * 60_000)
}

export function isPastAbandonedLimit(
	args: { scheduledAt: Date; durationMinutes: number | null | undefined },
	now: Date
): boolean {
	return (
		scheduledSessionEnd(args.scheduledAt, args.durationMinutes).getTime() <
		abandonedSessionCutoff(now).getTime()
	)
}
