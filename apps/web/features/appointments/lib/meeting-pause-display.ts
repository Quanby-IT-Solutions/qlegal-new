/**
 * After ENP resume, join-token `meetingPausedAt` can still be set until remint.
 * Display must use the live pause flag only so `null` (resumed) is not overridden.
 */
export function resolveMeetingPausedAtForDisplay(liveMeetingPausedAt: string | null): string | null {
	return liveMeetingPausedAt
}

/** Clears pause on the cached join payload and applies the resumed end time when present. */
export function joinPayloadAfterEnpResume<
	T extends { meetingPausedAt?: string | null; meetingEndsAt?: string | null },
>(payload: T, resumed: { meetingEndsAt?: string | null } | null): T {
	return {
		...payload,
		meetingPausedAt: null,
		meetingEndsAt: resumed?.meetingEndsAt ?? payload.meetingEndsAt ?? null,
	}
}
