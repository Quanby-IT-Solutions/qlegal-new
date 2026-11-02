/**
 * SE-5: at-most-once, in-order application of realtime events.
 *
 * The backend stamps every user-targeted emit with `eventId` (unique per emit)
 * and `emittedAtMs` (a per-resource version). A duplicate delivery repeats the
 * eventId; an out-of-order delivery carries an older version than one already
 * applied for the same resource. Both are dropped. Events without stamps
 * (older backend) always apply — a redundant refetch is harmless.
 */
type StampedRealtimeEvent = {
	eventId?: string | null
	emittedAtMs?: number | null
}

const SEEN_EVENT_TTL_MS = 5 * 60_000

const seenEventIds = new Map<string, number>()
const lastVersionByResource = new Map<string, number>()

function pruneSeenEventIds(now: number): void {
	for (const [eventId, expiresAt] of seenEventIds) {
		if (expiresAt <= now) seenEventIds.delete(eventId)
	}
}

export function shouldApplyRealtimeEvent(
	resourceKey: string,
	event: StampedRealtimeEvent
): boolean {
	const now = Date.now()
	pruneSeenEventIds(now)

	if (event.eventId) {
		if (seenEventIds.has(event.eventId)) return false
		seenEventIds.set(event.eventId, now + SEEN_EVENT_TTL_MS)
	}
	if (typeof event.emittedAtMs === "number") {
		const lastApplied = lastVersionByResource.get(resourceKey)
		if (lastApplied !== undefined && event.emittedAtMs < lastApplied) return false
		lastVersionByResource.set(resourceKey, event.emittedAtMs)
	}
	return true
}

/** Test seam: forget everything seen so far. */
export function resetRealtimeEventGuard(): void {
	seenEventIds.clear()
	lastVersionByResource.clear()
}
