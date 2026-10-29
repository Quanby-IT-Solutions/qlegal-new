import { Injectable, Logger, Optional } from "@nestjs/common"
import { and, eq, lt } from "drizzle-orm"

import { clientProfiles, enpProfiles, userWorkspacePresence } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { RedisService } from "@/common/redis/redis.service"
import { resolveUserWorkspace, type ActiveWorkspace } from "@/common/session/resolve-user-workspace"

import {
	ENP_ONLINE_TTL_MS,
	ENP_PRESENCE_HEARTBEAT_MIN_INTERVAL_MS,
	livePresenceKey,
	presenceWorkspaceToStamp,
} from "./lib/enp-presence"

type LivePresence = {
	workspaceId: string
	expiresAt: number
}

/**
 * Online means a live `/events` socket in a workspace, refreshed while that
 * socket stays open. The DB row is the shared copy directory queries join;
 * Redis (or this process, when Redis is unset) is the copy that does not
 * depend on the timestamp round-trip.
 */
@Injectable()
export class EnpPresenceService {
	private readonly log = new Logger(EnpPresenceService.name)
	private readonly live = new Map<string, LivePresence>()

	constructor(@Optional() private readonly redis?: RedisService) {}

	/**
	 * Stamp the workspace the directory and chat already read, and drop the
	 * previous workspace so a switch goes offline there immediately.
	 */
	async touchFromSession(
		userId: string,
		sessionActive: ActiveWorkspace | null
	): Promise<void> {
		const id = userId.trim()
		if (!id) return
		const workspaceId = await this.resolveStampWorkspaceId(id, sessionActive)
		if (!workspaceId) return

		const previous = await this.readLiveWorkspace(id)
		if (previous && previous !== workspaceId) {
			await this.clearWorkspacePresence(id, previous)
		}
		await this.touchHeartbeat(id, workspaceId)
	}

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

			// Publish before the throttled DB write. A skipped update must not
			// expire the live key, and a failed insert must not hide a connection
			// this process (or Redis) can already see.
			this.rememberLive(id, workspaceId)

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

	/** Workspace ids for users who have a live socket right now. */
	async liveWorkspaceByUser(userIds: string[]): Promise<Map<string, string>> {
		const ids = [...new Set(userIds.map(id => id.trim()).filter(Boolean))]
		const out = new Map<string, string>()
		const now = Date.now()
		for (const id of ids) {
			const local = this.live.get(id)
			if (local && local.expiresAt > now) out.set(id, local.workspaceId)
			else this.live.delete(id)
		}

		const client = this.redis?.getClient()
		if (!client || ids.length === 0) return out

		try {
			for (let offset = 0; offset < ids.length; offset += 200) {
				const chunk = ids.slice(offset, offset + 200)
				const values = await client.mget(chunk.map(id => livePresenceKey(id)))
				chunk.forEach((id, index) => {
					const workspaceId = values[index]?.trim()
					if (workspaceId) out.set(id, workspaceId)
				})
			}
		} catch (error) {
			this.log.warn(
				`Live presence read failed: ${error instanceof Error ? error.message : String(error)}`
			)
		}
		return out
	}

	/** Drop presence for a workspace so the user appears offline there immediately. */
	async clearWorkspacePresence(userId: string, workspaceSubOrgId: string): Promise<void> {
		const id = userId.trim()
		const workspaceId = workspaceSubOrgId.trim()
		if (!id || !workspaceId) return

		const local = this.live.get(id)
		if (local?.workspaceId === workspaceId) this.live.delete(id)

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

	private async resolveStampWorkspaceId(
		userId: string,
		sessionActive: ActiveWorkspace | null
	): Promise<string | null> {
		const workspace = await resolveUserWorkspace(userId, sessionActive)
		const [enp] = await db
			.select({ subOrgId: enpProfiles.subOrgId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)

		return presenceWorkspaceToStamp({
			activeContext: workspace.activeContext,
			activeSubOrgId: workspace.activeSubOrgId,
			enpSubOrgId: enp?.subOrgId ?? null,
			firmSubOrgId: workspace.firmSubOrgId,
		})
	}

	private async readLiveWorkspace(userId: string): Promise<string | null> {
		const local = this.live.get(userId)
		if (local && local.expiresAt > Date.now()) return local.workspaceId
		const client = this.redis?.getClient()
		if (!client) return null
		try {
			return (await client.get(livePresenceKey(userId)))?.trim() || null
		} catch {
			return null
		}
	}

	private rememberLive(userId: string, workspaceId: string): void {
		this.live.set(userId, {
			workspaceId,
			expiresAt: Date.now() + ENP_ONLINE_TTL_MS,
		})
		const client = this.redis?.getClient()
		if (!client) return
		void client
			.set(livePresenceKey(userId), workspaceId, "EX", Math.ceil(ENP_ONLINE_TTL_MS / 1000))
			.catch(error => {
				this.log.warn(
					`Live presence write failed for ${userId}: ${error instanceof Error ? error.message : String(error)}`
				)
			})
	}
}
