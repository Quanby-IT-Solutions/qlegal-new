import { Injectable, Logger } from "@nestjs/common"
import { and, eq, lt } from "drizzle-orm"

import { clientProfiles, enpProfiles, userWorkspacePresence } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { ENP_PRESENCE_HEARTBEAT_MIN_INTERVAL_MS } from "./lib/enp-presence"

/**
 * Per-workspace presence from WebSocket connect / ping.
 * Online is evaluated per (userId, workspaceSubOrgId); throttled DB writes.
 */
@Injectable()
export class EnpPresenceService {
	private readonly log = new Logger(EnpPresenceService.name)

	async touchHeartbeat(userId: string, workspaceSubOrgId: string): Promise<void> {
		const id = userId.trim()
		const workspaceId = workspaceSubOrgId.trim()
		if (!id || !workspaceId) return

		const now = new Date()
		const throttleBefore = new Date(now.getTime() - ENP_PRESENCE_HEARTBEAT_MIN_INTERVAL_MS)

		try {
			const [[enp], [client]] = await Promise.all([
				db
					.select({ userId: enpProfiles.userId })
					.from(enpProfiles)
					.where(eq(enpProfiles.userId, id))
					.limit(1),
				db
					.select({ userId: clientProfiles.userId })
					.from(clientProfiles)
					.where(eq(clientProfiles.userId, id))
					.limit(1),
			])
			if (!enp && !client) return

			await db
				.insert(userWorkspacePresence)
				.values({
					userId: id,
					workspaceSubOrgId: workspaceId,
					lastSeenAt: now,
					updatedAt: now,
				})
				.onConflictDoUpdate({
					target: [userWorkspacePresence.userId, userWorkspacePresence.workspaceSubOrgId],
					set: {
						lastSeenAt: now,
						updatedAt: now,
					},
					setWhere: lt(userWorkspacePresence.lastSeenAt, throttleBefore),
				})
		} catch (error) {
			this.log.warn(
				`Workspace presence heartbeat failed for ${id}@${workspaceId}: ${error instanceof Error ? error.message : String(error)}`
			)
		}
	}

	/** Drop presence for a workspace so the user appears offline there immediately. */
	async clearWorkspacePresence(userId: string, workspaceSubOrgId: string): Promise<void> {
		const id = userId.trim()
		const workspaceId = workspaceSubOrgId.trim()
		if (!id || !workspaceId) return

		try {
			await db
				.delete(userWorkspacePresence)
				.where(
					and(
						eq(userWorkspacePresence.userId, id),
						eq(userWorkspacePresence.workspaceSubOrgId, workspaceId)
					)
				)
		} catch (error) {
			this.log.warn(
				`Clear workspace presence failed for ${id}@${workspaceId}: ${error instanceof Error ? error.message : String(error)}`
			)
		}
	}
}
