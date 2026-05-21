import { Injectable, Logger, OnModuleInit } from "@nestjs/common"
import { eq } from "drizzle-orm"

import { AUTH_BASE_PATH } from "@repo/auth"
import { users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

import {
	DEV_ADMIN_EMAIL,
	DEV_ADMIN_NAME,
	DEV_ADMIN_PASSWORD,
} from "./dev-admin.constants"

/**
 * Ensures the dev admin account exists (email/password) with platform_role admin.
 * Skipped in production.
 */
@Injectable()
export class DevAdminBootstrapService implements OnModuleInit {
	private readonly logger = new Logger(DevAdminBootstrapService.name)

	async onModuleInit(): Promise<void> {
		if (env.NODE_ENV === "production") return

		const origin =
			process.env.BETTER_AUTH_URL?.replace(/\/$/, "") ?? "http://localhost:3001"
		const signUpUrl = `${origin}${AUTH_BASE_PATH}/sign-up/email`

		try {
			const [existing] = await db
				.select({ id: users.id, platformRole: users.platformRole })
				.from(users)
				.where(eq(users.email, DEV_ADMIN_EMAIL))
				.limit(1)

			if (!existing) {
				const res = await fetch(signUpUrl, {
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						Origin: origin,
					},
					body: JSON.stringify({
						email: DEV_ADMIN_EMAIL,
						password: DEV_ADMIN_PASSWORD,
						name: DEV_ADMIN_NAME,
					}),
				})
				if (!res.ok) {
					const body = await res.text().catch(() => "")
					this.logger.warn(
						`Dev admin sign-up failed (${res.status}): ${body || "no body"}`
					)
				} else {
					this.logger.log(`Dev admin account ready (${DEV_ADMIN_EMAIL})`)
				}
			}

			await db
				.update(users)
				.set({ platformRole: "admin", updatedAt: new Date() })
				.where(eq(users.email, DEV_ADMIN_EMAIL))
		} catch (error: unknown) {
			this.logger.warn(
				`Dev admin bootstrap skipped: ${(error as Error | undefined)?.message ?? String(error)}`
			)
		}
	}
}
