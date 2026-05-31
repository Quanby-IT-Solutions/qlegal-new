import { Controller, ForbiddenException, Post, Req } from "@nestjs/common"
import { eq } from "drizzle-orm"
import type { Request } from "express"

import { sessions, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { SessionContextService } from "@/common/session/session-context.service"
import { env } from "@/config/env.config"

import { DEV_ADMIN_EMAIL } from "./dev-admin.constants"

/**
 * Development-only: promote the seeded admin email to platform_role admin after sign-up.
 */
@Controller({ path: "dev", version: "1" })
export class DevAdminController {
	constructor(private readonly sessionContext: SessionContextService) {}

	@Post("sync-admin-role")
	async syncAdminRole(@Req() req: Request): Promise<{ ok: true; role: "admin" }> {
		if (env.NODE_ENV === "production") {
			throw new ForbiddenException("Not available in production")
		}

		const ctx = await this.sessionContext.resolveForRequest(req)
		if (!ctx?.userId) {
			throw new ForbiddenException("Sign in required")
		}

		const [userRow] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, ctx.userId))
			.limit(1)

		if (userRow?.email !== DEV_ADMIN_EMAIL) {
			throw new ForbiddenException("Not an admin account")
		}

		const now = new Date()
		await db
			.update(users)
			.set({ platformRole: "admin", updatedAt: now })
			.where(eq(users.id, ctx.userId))

		// Email/password sign-in marks MFA required; skip it for local admin bootstrap.
		if (ctx.sessionId) {
			await db
				.update(sessions)
				.set({ mfaVerifiedAt: now, updatedAt: now })
				.where(eq(sessions.id, ctx.sessionId))
		}

		return { ok: true, role: "admin" }
	}
}
