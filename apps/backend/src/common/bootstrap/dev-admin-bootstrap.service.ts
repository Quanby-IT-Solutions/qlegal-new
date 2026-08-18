import { Injectable, Logger, OnModuleInit } from "@nestjs/common"
import { hashPassword } from "better-auth/crypto"
import { and, eq } from "drizzle-orm"

import { AUTH_BASE_PATH } from "@repo/auth"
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

		const origin = process.env.BETTER_AUTH_URL?.replace(/\/$/, "") ?? "http://localhost:3001"
		const signUpUrl = `${origin}${AUTH_BASE_PATH}/sign-up/email`

		for (const account of operatorAccounts) {
			try {
				const [existing] = await db
					.select({ id: users.id })
					.from(users)
					.where(eq(users.email, account.email))
					.limit(1)

				if (!existing) {
					const res = await fetch(signUpUrl, {
						method: "POST",
						headers: {
							"Content-Type": "application/json",
							"Origin": origin,
						},
						body: JSON.stringify({
							email: account.email,
							password: account.password,
							name: account.name,
						}),
					})
					if (!res.ok) {
						const body = await res.text().catch(() => "")
						this.logger.warn(
							`Operator sign-up failed for ${account.email} (${res.status}): ${body || "no body"}`
						)
					} else {
						this.logger.log(`Operator account ready (${account.email})`)
					}
				} else {
					// Keep local password in sync with env (no committed literals).
					const passwordHash = await hashPassword(account.password)
					const [credential] = await db
						.select({ userId: accounts.userId })
						.from(accounts)
						.where(and(eq(accounts.userId, existing.id), eq(accounts.providerId, "credential")))
						.limit(1)

					if (credential) {
						await db
							.update(accounts)
							.set({ password: passwordHash, updatedAt: new Date() })
							.where(and(eq(accounts.userId, existing.id), eq(accounts.providerId, "credential")))
					} else {
						await db.insert(accounts).values({
							id: crypto.randomUUID(),
							accountId: existing.id,
							providerId: "credential",
							userId: existing.id,
							password: passwordHash,
							createdAt: new Date(),
							updatedAt: new Date(),
						})
					}
				}

				await db
					.update(users)
					.set({
						platformRole: account.platformRole,
						emailMfaEnabled: false,
						deletedAt: null,
						updatedAt: new Date(),
					})
					.where(eq(users.email, account.email))
			} catch (error: unknown) {
				this.logger.warn(
					`Operator bootstrap skipped for ${account.email}: ${(error as Error | undefined)?.message ?? String(error)}`
				)
			}
		}
	}
}
