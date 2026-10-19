import { Injectable } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { eq } from "drizzle-orm"

import type { MarkNotificationReadInput, NotificationReadState } from "@repo/contracts"
import { notificationReadStates } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

import { nextReadIds } from "./lib/next-read-ids"

function requireUserId(ctx: QlegalSessionContext | null): string {
	if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return ctx.userId
}

function shape(row: typeof notificationReadStates.$inferSelect | undefined): NotificationReadState {
	return {
		readAllAt: row?.readAllAt ? row.readAllAt.getTime() : 0,
		readIds: row?.readIds ?? [],
	}
}

@Injectable()
export class NotificationReadStateService {
	async getMine(ctx: QlegalSessionContext | null): Promise<NotificationReadState> {
		const userId = requireUserId(ctx)
		const [row] = await db
			.select()
			.from(notificationReadStates)
			.where(eq(notificationReadStates.userId, userId))
			.limit(1)
		return shape(row)
	}

	async markAllRead(ctx: QlegalSessionContext | null): Promise<NotificationReadState> {
		const userId = requireUserId(ctx)
		const now = new Date()
		const [row] = await db
			.insert(notificationReadStates)
			.values({ userId, readAllAt: now, readIds: [], updatedAt: now })
			.onConflictDoUpdate({
				target: notificationReadStates.userId,
				set: { readAllAt: now, readIds: [], updatedAt: now },
			})
			.returning()
		return shape(row)
	}

	async markRead(
		ctx: QlegalSessionContext | null,
		input: MarkNotificationReadInput
	): Promise<NotificationReadState> {
		const userId = requireUserId(ctx)
		const now = new Date()
		return db.transaction(async tx => {
			const [existing] = await tx
				.select()
				.from(notificationReadStates)
				.where(eq(notificationReadStates.userId, userId))
				.for("update")
				.limit(1)
			const readIds = nextReadIds(existing?.readIds ?? [], input.id, input.currentIds)
			const [row] = await tx
				.insert(notificationReadStates)
				.values({ userId, readIds, updatedAt: now })
				.onConflictDoUpdate({
					target: notificationReadStates.userId,
					set: { readIds, updatedAt: now },
				})
				.returning()
			return shape(row)
		})
	}
}
