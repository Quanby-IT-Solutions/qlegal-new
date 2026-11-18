import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, gt, ne } from "drizzle-orm"

import type { AccountSession } from "@repo/contracts"
import { auditEvents, sessions } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { describeUserAgent, maskIp } from "./lib/describe-session"

type Caller = { userId: string; sessionId: string; role?: string | null }

/**
 * T-008 design §4A.3: the caller's own sessions. Every query is scoped to `caller.userId`;
 * there is no user id input. Revocations are audited (awaited) in the same transaction.
 */
@Injectable()
export class AccountSessionsService {
	private readonly log = new Logger(AccountSessionsService.name)

	async list(caller: Caller): Promise<{ items: AccountSession[] }> {
		const rows = await db
			.select({
				id: sessions.id,
				ipAddress: sessions.ipAddress,
				userAgent: sessions.userAgent,
				createdAt: sessions.createdAt,
				updatedAt: sessions.updatedAt,
			})
			.from(sessions)
			.where(and(eq(sessions.userId, caller.userId), gt(sessions.expiresAt, new Date())))
			.orderBy(desc(sessions.updatedAt))

		const items = rows.map(row => {
			const { device, kind } = describeUserAgent(row.userAgent)
			return {
				id: row.id,
				current: row.id === caller.sessionId,
				device,
				kind,
				ipMasked: maskIp(row.ipAddress),
				location: null,
				createdAt: row.createdAt.toISOString(),
				lastActiveAt: row.updatedAt.toISOString(),
			}
		})
		items.sort((a, b) => Number(b.current) - Number(a.current))
		return { items }
	}

	async revoke(caller: Caller, sessionId: string): Promise<{ ok: true }> {
		if (sessionId === caller.sessionId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This is your current session. Use Sign out instead.",
			})
		}
		await db.transaction(async tx => {
			const [row] = await tx
				.delete(sessions)
				.where(and(eq(sessions.id, sessionId), eq(sessions.userId, caller.userId)))
				.returning({ id: sessions.id, userAgent: sessions.userAgent })
			if (!row) throw new ORPCError("NOT_FOUND", { message: "That session has already ended." })
			await tx.insert(auditEvents).values({
				actorUserId: caller.userId,
				subOrgId: null,
				eventType: "account_session_revoked",
				targetTable: "sessions",
				targetId: row.id,
				payload: {
					actorRole: caller.role ?? null,
					device: describeUserAgent(row.userAgent).device,
				},
			})
		})
		return { ok: true }
	}

	async revokeOthers(caller: Caller): Promise<{ revoked: number }> {
		const revoked = await db.transaction(async tx => {
			const rows = await tx
				.delete(sessions)
				.where(and(eq(sessions.userId, caller.userId), ne(sessions.id, caller.sessionId)))
				.returning({ id: sessions.id })
			await tx.insert(auditEvents).values({
				actorUserId: caller.userId,
				subOrgId: null,
				eventType: "account_sessions_revoked_others",
				targetTable: "users",
				targetId: caller.userId,
				payload: { actorRole: caller.role ?? null, revoked: rows.length },
			})
			return rows.length
		})
		this.log.log(`Signed out ${revoked} other session(s) for user ${caller.userId}`)
		return { revoked }
	}
}
