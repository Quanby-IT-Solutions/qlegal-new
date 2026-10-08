import { Injectable, Logger, OnModuleInit } from "@nestjs/common"
import { hashPassword } from "better-auth/crypto"
import { and, eq, sql } from "drizzle-orm"

import { accounts, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

import {
	DEV_ACCOUNTING_EMAIL,
	DEV_ACCOUNTING_NAME,
	DEV_ADMIN_EMAIL,
	DEV_ADMIN_NAME,
	DEV_SALES_EMAIL,
	DEV_SALES_NAME,
	DEV_SUPER_ADMIN_EMAIL,
	DEV_SUPER_ADMIN_NAME,
	DEV_WAREHOUSE_EMAIL,
	DEV_WAREHOUSE_NAME,
} from "./dev-admin.constants"

type OperatorAccount = {
	email: string
	password: string
	name: string
	platformRole: "admin" | "super_admin" | "warehouse" | "accounting" | "sales"
}

const OPERATOR_PLATFORM_ID = "qlegal"

function operatorUserId(platformRole: OperatorAccount["platformRole"]): string {
	if (platformRole === "super_admin") return "dev-user-super-admin"
	if (platformRole === "warehouse") return "dev-user-warehouse"
	if (platformRole === "accounting") return "dev-user-accounting"
	if (platformRole === "sales") return "dev-user-sales"
	return "dev-user-admin"
}

function operatorAccountId(platformRole: OperatorAccount["platformRole"]): string {
	if (platformRole === "super_admin") return "dev-account-super-admin-credential"
	if (platformRole === "warehouse") return "dev-account-warehouse-credential"
	if (platformRole === "accounting") return "dev-account-accounting-credential"
	if (platformRole === "sales") return "dev-account-sales-credential"
	return "dev-account-admin-credential"
}

/**
 * Whether the database this process is pointed at is a local one.
 *
 * **The seeding guard, and it is about the database rather than the environment**
 * (`WN-171`). This service resets the password of every operator account it names. Its only
 * protection was that nobody sets `DEV_*_PASSWORD` outside development — a convention, not
 * a check — and `NODE_ENV` gated nothing but a warning. Pointing a development backend at
 * the production database therefore rewrote two live operator credentials to the values in
 * a developer's `.env`, which is what happened on 2026-09-01.
 *
 * `NODE_ENV` cannot answer this: it describes the *process*, and the incident is a
 * development process reaching a production database. The connection string is the only
 * thing that knows where the writes are going.
 */
function isLocalDatabase(): boolean {
	try {
		const host = new URL(env.DATABASE_URL).hostname.toLowerCase()
		return (
			host === "localhost" ||
			host === "127.0.0.1" ||
			host === "::1" ||
			host === "[::1]" ||
			// Docker Compose puts the database on a service name; both are the developer's
			// own stack rather than anything shared.
			host === "db" ||
			host === "postgres"
		)
	} catch {
		// An unparseable URL is not a database anyone can vouch for.
		return false
	}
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

	if (env.DEV_WAREHOUSE_PASSWORD) {
		operatorAccounts.push({
			email: DEV_WAREHOUSE_EMAIL,
			password: env.DEV_WAREHOUSE_PASSWORD,
			name: DEV_WAREHOUSE_NAME,
			platformRole: "warehouse",
		})
	}

	if (env.DEV_ACCOUNTING_PASSWORD) {
		operatorAccounts.push({
			email: DEV_ACCOUNTING_EMAIL,
			password: env.DEV_ACCOUNTING_PASSWORD,
			name: DEV_ACCOUNTING_NAME,
			platformRole: "accounting",
		})
	}

	if (env.DEV_SALES_PASSWORD) {
		operatorAccounts.push({
			email: DEV_SALES_EMAIL,
			password: env.DEV_SALES_PASSWORD,
			name: DEV_SALES_NAME,
			platformRole: "sales",
		})
	}

	return operatorAccounts
}

/**
 * Ensures operator accounts exist (email/password) with the correct platform_role.
 * Passwords come from `DEV_ADMIN_PASSWORD` / `DEV_SUPER_ADMIN_PASSWORD` /
 * `DEV_WAREHOUSE_PASSWORD`. The HTTP promo controller stays off in production;
 * this service may still run in staging when those env vars are set.
 */
@Injectable()
export class DevAdminBootstrapService implements OnModuleInit {
	private readonly logger = new Logger(DevAdminBootstrapService.name)

	async onModuleInit(): Promise<void> {
		// **Refuses on any non-local database, whatever the environment says.** This writes
		// credentials; a seed that reaches a shared database is a credential change nobody
		// asked for (`WN-171`).
		if (!isLocalDatabase()) {
			if (resolveOperatorAccounts().length > 0) {
				this.logger.warn(
					"Operator bootstrap REFUSED: DATABASE_URL is not a local database. " +
						"This service rewrites operator passwords and must never do so against " +
						"a shared or production database. Unset DEV_ADMIN_PASSWORD / " +
						"DEV_SUPER_ADMIN_PASSWORD / DEV_WAREHOUSE_PASSWORD, or point " +
						"DATABASE_URL at a local database."
				)
			}
			return
		}

		const operatorAccounts = resolveOperatorAccounts()
		if (operatorAccounts.length === 0) {
			if (env.NODE_ENV !== "production") {
				this.logger.warn(
					"Operator bootstrap skipped: set DEV_ADMIN_PASSWORD, DEV_SUPER_ADMIN_PASSWORD, DEV_WAREHOUSE_PASSWORD, DEV_ACCOUNTING_PASSWORD, and/or DEV_SALES_PASSWORD"
				)
			}
			return
		}

		for (const account of operatorAccounts) {
			try {
				const [existing] = await db
					.select({ id: users.id })
					.from(users)
					.where(
						and(
							eq(users.platformId, OPERATOR_PLATFORM_ID),
							sql`lower(${users.email}) = ${account.email.toLowerCase()}`
						)
					)
					.limit(1)
				const now = new Date()
				const userId = existing?.id ?? operatorUserId(account.platformRole)
				const passwordHash = await hashPassword(account.password)

				if (existing) {
					await db
						.update(users)
						.set({
							name: account.name,
							emailVerified: true,
							platformRole: account.platformRole,
							deletedAt: null,
							updatedAt: now,
						})
						.where(eq(users.id, userId))
				} else {
					await db.insert(users).values({
						id: userId,
						platformId: OPERATOR_PLATFORM_ID,
						name: account.name,
						email: account.email,
						emailVerified: true,
						image: null,
						platformRole: account.platformRole,
						deletedAt: null,
						createdAt: now,
						updatedAt: now,
					})
				}
				await db
					.insert(accounts)
					.values({
						id: operatorAccountId(account.platformRole),
						platformId: OPERATOR_PLATFORM_ID,
						accountId: userId,
						providerId: "credential",
						userId,
						password: passwordHash,
						createdAt: now,
						updatedAt: now,
					})
					.onConflictDoUpdate({
						target: [accounts.platformId, accounts.providerId, accounts.accountId],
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
