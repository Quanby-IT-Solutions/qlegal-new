/**
 * Booked consultation end time from session start + prepaid duration.
 * Display-only — not persisted as session_rooms.meetingEndsAt.
 */
export function consultationMeetingEndsAt(
	sessionStartedAt: string | null | undefined,
	durationMinutes: number | null | undefined
): string | null {
	if (!sessionStartedAt || durationMinutes == null) return null
	if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) return null
	const startedMs = Date.parse(sessionStartedAt)
	if (!Number.isFinite(startedMs)) return null
	return new Date(startedMs + durationMinutes * 60_000).toISOString()
}
