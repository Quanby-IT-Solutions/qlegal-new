import { Injectable, Logger, OnModuleInit } from "@nestjs/common"
import { hashPassword } from "better-auth/crypto"
import { eq } from "drizzle-orm"

import { accounts, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

import {
	DEV_ADMIN_EMAIL,
	DEV_ADMIN_NAME,
	DEV_ADMIN_PASSWORD,
	DEV_SECRETARY_EMAIL,
	DEV_SECRETARY_NAME,
	DEV_SECRETARY_PASSWORD,
	DEV_SUPER_ADMIN_EMAIL,
	DEV_SUPER_ADMIN_NAME,
	DEV_SUPER_ADMIN_PASSWORD,
} from "./dev-admin.constants"

type DevOperatorAccount = {
	email: string
	password: string
	name: string
	platformRole: "admin" | "super_admin" | "secretary"
}

const DEV_OPERATOR_ACCOUNTS: DevOperatorAccount[] = [
	{
		email: DEV_ADMIN_EMAIL,
		password: DEV_ADMIN_PASSWORD,
		name: DEV_ADMIN_NAME,
		platformRole: "admin",
	},
	{
		email: DEV_SUPER_ADMIN_EMAIL,
		password: DEV_SUPER_ADMIN_PASSWORD,
		name: DEV_SUPER_ADMIN_NAME,
		platformRole: "super_admin",
	},
	{
		email: DEV_SECRETARY_EMAIL,
		password: DEV_SECRETARY_PASSWORD,
		name: DEV_SECRETARY_NAME,
		platformRole: "secretary",
	},
]

/**
 * Ensures dev operator accounts exist (email/password) with the correct platform_role.
 * Skipped in production.
 *
 * Inserts via DB (same as seed) so Nest does not depend on the web proxy or on HTTP
 * being listen()-ready during `onModuleInit`.
 */
@Injectable()
export class DevAdminBootstrapService implements OnModuleInit {
	private readonly logger = new Logger(DevAdminBootstrapService.name)

	async onModuleInit(): Promise<void> {
		if (env.NODE_ENV === "production") return

		for (const account of DEV_OPERATOR_ACCOUNTS) {
			try {
				const [existing] = await db
					.select({ id: users.id })
					.from(users)
					.where(eq(users.email, account.email))
					.limit(1)

				if (!existing) {
					const now = new Date()
					const userId = crypto.randomUUID()
					await db.insert(users).values({
						id: userId,
						name: account.name,
						email: account.email,
						emailVerified: true,
						image: null,
						platformRole: account.platformRole,
						deletedAt: null,
						createdAt: now,
						updatedAt: now,
					})
					await db.insert(accounts).values({
						id: crypto.randomUUID(),
						accountId: userId,
						providerId: "credential",
						userId,
						password: await hashPassword(account.password),
						createdAt: now,
						updatedAt: now,
					})
					this.logger.log(`Dev operator account ready (${account.email})`)
				} else {
					await db
						.update(users)
						.set({ platformRole: account.platformRole, updatedAt: new Date() })
						.where(eq(users.id, existing.id))
				}
			} catch (error: unknown) {
				this.logger.warn(
					`Dev operator bootstrap skipped for ${account.email}: ${(error as Error | undefined)?.message ?? String(error)}`
				)
			}
		}
	}
}
