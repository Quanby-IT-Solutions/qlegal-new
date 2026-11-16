import { sql } from "drizzle-orm"

import { sessionRooms } from "@repo/db/schema"

/**
 * SQL for `session_rooms.recording_prior_egress_minutes` when the current recording segment is
 * about to be cleared: the minutes banked so far, plus this segment's egress minutes (rounded up)
 * if it has both a start and a stop. A segment that never stopped, or one already cleared (no
 * start), adds 0, so running it twice never counts a segment twice.
 *
 * Use it in the same UPDATE that nulls the recording_* columns: Postgres evaluates every SET
 * expression against the row as it was before the update.
 */
export function priorEgressMinutesAfterClosingSegment() {
	return sql`${sessionRooms.recordingPriorEgressMinutes} + case when ${sessionRooms.recordingStartedAt} is not null and ${sessionRooms.recordingStoppedAt} is not null and ${sessionRooms.recordingStoppedAt} > ${sessionRooms.recordingStartedAt} then ceil(extract(epoch from (${sessionRooms.recordingStoppedAt} - ${sessionRooms.recordingStartedAt})) / 60)::int else 0 end`
}

/**
 * When a LiveKit egress really ended, from its info (`endedAt` is nanoseconds since the epoch).
 * Clamped to [startedAt, now] so a clock skew or a zero/garbage value can never produce a
 * negative or future segment. Falls back to `now` only when the info carries no end time.
 */
export function egressEndedAt(
	info: { endedAt?: bigint | number | null } | null | undefined,
	startedAt: Date | null | undefined,
	now: Date = new Date()
): Date {
	const raw = info?.endedAt
	const ns = typeof raw === "bigint" ? raw : typeof raw === "number" ? BigInt(Math.trunc(raw)) : 0n
	if (ns <= 0n) return now
	let ms = Number(ns / 1_000_000n)
	if (!Number.isFinite(ms)) return now
	if (ms > now.getTime()) ms = now.getTime()
	if (startedAt && ms < startedAt.getTime()) ms = startedAt.getTime()
	return new Date(ms)
}

/** True when the info carries a usable end time (so callers can tell "known" from "fallback"). */
export function egressHasEndedAt(info: { endedAt?: bigint | number | null } | null | undefined) {
	const raw = info?.endedAt
	return typeof raw === "bigint" ? raw > 0n : typeof raw === "number" ? raw > 0 : false
}
