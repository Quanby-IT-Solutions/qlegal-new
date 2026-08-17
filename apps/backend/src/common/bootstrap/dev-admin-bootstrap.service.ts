import { Injectable, Logger, OnModuleInit } from "@nestjs/common"
import { hashPassword } from "better-auth/crypto"
import { eq } from "drizzle-orm"

import { accounts, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

import {
	DEV_ADMIN_EMAIL,
	DEV_ADMIN_NAME,
	DEV_SUPER_ADMIN_EMAIL,
	DEV_SUPER_ADMIN_NAME,
} from "./dev-admin.constants"

type OperatorAccount = {
	email: string
	password: string
	name: string
	platformRole: "admin" | "super_admin"
}

function operatorUserId(platformRole: OperatorAccount["platformRole"]): string {
	return platformRole === "super_admin" ? "dev-user-super-admin" : "dev-user-admin"
}

function operatorAccountId(platformRole: OperatorAccount["platformRole"]): string {
	return platformRole === "super_admin"
		? "dev-account-super-admin-credential"
		: "dev-account-admin-credential"
}

function resolveOperatorAccounts(): OperatorAccount[] {
	const operatorAccounts: OperatorAccount[] = []

	if (env.DEV_ADMIN_PASSWORD) {
		operatorAccounts.push({
			email: DEV_ADMIN_EMAIL,
			password: env.DEV_ADMIN_PASSWORD,
			name: DEV_ADMIN_NAME,
			platformRole: "admin",
		})
	}

	if (env.DEV_SUPER_ADMIN_PASSWORD) {
		operatorAccounts.push({
			email: DEV_SUPER_ADMIN_EMAIL,
			password: env.DEV_SUPER_ADMIN_PASSWORD,
			name: DEV_SUPER_ADMIN_NAME,
			platformRole: "super_admin",
		})
	}

	return operatorAccounts
}

/**
 * Ensures operator accounts exist (email/password) with the correct platform_role.
 * Dev-only: passwords come from `DEV_ADMIN_PASSWORD` / `DEV_SUPER_ADMIN_PASSWORD`.
 * Production never registers this provider (`BootstrapModule` module-graph gate).
 */
@Injectable()
export class DevAdminBootstrapService implements OnModuleInit {
	private readonly logger = new Logger(DevAdminBootstrapService.name)

	async onModuleInit(): Promise<void> {
		// Belt-and-suspenders: module gate should already exclude this in production.
		if (env.NODE_ENV === "production") {
			this.logger.warn("DevAdminBootstrapService loaded in production — skipping")
			return
		}

		const operatorAccounts = resolveOperatorAccounts()
		if (operatorAccounts.length === 0) {
			this.logger.warn(
				"Operator bootstrap skipped: set DEV_ADMIN_PASSWORD and/or DEV_SUPER_ADMIN_PASSWORD"
			)
			return
		}

		for (const account of operatorAccounts) {
			try {
				const [existing] = await db
					.select({ id: users.id })
					.from(users)
					.where(eq(users.email, account.email))
					.limit(1)
				const now = new Date()
				const userId = existing?.id ?? operatorUserId(account.platformRole)
				const passwordHash = await hashPassword(account.password)

				await db
					.insert(users)
					.values({
						id: userId,
						name: account.name,
						email: account.email,
						emailVerified: true,
						image: null,
						platformRole: account.platformRole,
						emailMfaEnabled: false,
						deletedAt: null,
						createdAt: now,
						updatedAt: now,
					})
					.onConflictDoUpdate({
						target: users.email,
						set: {
							name: account.name,
							emailVerified: true,
							platformRole: account.platformRole,
							emailMfaEnabled: false,
							deletedAt: null,
							updatedAt: now,
						},
					})
				await db
					.insert(accounts)
					.values({
						id: operatorAccountId(account.platformRole),
						accountId: userId,
						providerId: "credential",
						userId,
						password: passwordHash,
						createdAt: now,
						updatedAt: now,
					})
					.onConflictDoUpdate({
						target: [accounts.providerId, accounts.accountId],
						set: {
							id: operatorAccountId(account.platformRole),
							userId,
							password: passwordHash,
							updatedAt: now,
						},
					})
				this.logger.log(`Operator account synced (${account.email})`)
			} catch (error: unknown) {
				this.logger.warn(
					`Operator bootstrap skipped for ${account.email}: ${(error as Error | undefined)?.message ?? String(error)}`
				)
			}
		}
	}
}
