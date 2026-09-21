import { Injectable, Logger } from "@nestjs/common"
import { and, eq, isNull, lt, or } from "drizzle-orm"

import { enpProfiles, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { ENP_PRESENCE_HEARTBEAT_MIN_INTERVAL_MS } from "./lib/enp-presence"

/**
 * Updates ENP users.lastSeenAt from WebSocket connect / ping.
 * Throttled in DB so multi-instance deploys stay cheap.
 */
@Injectable()
export class EnpPresenceService {
	private readonly log = new Logger(EnpPresenceService.name)

	async touchHeartbeat(userId: string): Promise<void> {
		const id = userId.trim()
		if (!id) return

		const now = new Date()
		const throttleBefore = new Date(now.getTime() - ENP_PRESENCE_HEARTBEAT_MIN_INTERVAL_MS)

		try {
			const [enp] = await db
				.select({ userId: enpProfiles.userId })
				.from(enpProfiles)
				.where(eq(enpProfiles.userId, id))
				.limit(1)
			if (!enp) return

			await db
				.update(users)
				.set({ lastSeenAt: now, updatedAt: now })
				.where(
					and(
						eq(users.id, id),
						isNull(users.deletedAt),
						or(isNull(users.lastSeenAt), lt(users.lastSeenAt, throttleBefore))
					)
				)
		} catch (error) {
			this.log.warn(
				`ENP presence heartbeat failed for ${id}: ${error instanceof Error ? error.message : String(error)}`
			)
		}
	}
}
