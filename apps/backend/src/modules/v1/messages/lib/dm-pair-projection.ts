import { inArray } from "drizzle-orm"

import { users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { buildDmViewerProjection, type DmViewerProjection } from "./staff-projection"

/** Each participant of a 1:1 conversation with the projection their own copy must use. */
export type DmAudience = {
	viewerUserId: string
	otherUserId: string
	projection: DmViewerProjection
}

/**
 * T-009 Fix A: live DM events are sent per audience (one copy per participant, built with that
 * participant's projection) so a client never receives the staff copy of a frame.
 */
export async function loadDmAudiences(conv: {
	lowUserId: string
	highUserId: string
}): Promise<DmAudience[]> {
	const rows = await db
		.select({ id: users.id, platformRole: users.platformRole })
		.from(users)
		.where(inArray(users.id, [conv.lowUserId, conv.highUserId]))
	const roles = new Map(rows.map(row => [row.id, row.platformRole] as const))
	return [
		[conv.lowUserId, conv.highUserId],
		[conv.highUserId, conv.lowUserId],
	].map(([viewerUserId, otherUserId]) => ({
		viewerUserId: viewerUserId!,
		otherUserId: otherUserId!,
		projection: buildDmViewerProjection(viewerUserId!, roles),
	}))
}

/** Who `viewerUserId` is, and which of `otherUserIds` are super admins. */
export async function loadDmViewerProjection(
	viewerUserId: string,
	otherUserIds: string[]
): Promise<DmViewerProjection> {
	const ids = [...new Set([viewerUserId, ...otherUserIds])]
	const rows = await db
		.select({ id: users.id, platformRole: users.platformRole })
		.from(users)
		.where(inArray(users.id, ids))
	return buildDmViewerProjection(
		viewerUserId,
		new Map(rows.map(row => [row.id, row.platformRole] as const))
	)
}

/** One user's platform role (null when unknown). */
export async function loadPlatformRole(
	userId: string
): Promise<(typeof users.$inferSelect)["platformRole"] | null> {
	const [row] = await db
		.select({ platformRole: users.platformRole })
		.from(users)
		.where(inArray(users.id, [userId]))
		.limit(1)
	return row?.platformRole ?? null
}
