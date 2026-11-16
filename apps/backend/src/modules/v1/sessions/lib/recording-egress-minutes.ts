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
