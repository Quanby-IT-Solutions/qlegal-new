import { Injectable, Logger, OnModuleInit } from "@nestjs/common"

import { provisionOperator, type OperatorRole } from "@repo/db/operator-provisioning"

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
	platformRole: OperatorRole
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
 * Local/test convenience bootstrap only.
 * Production and staging must use `pnpm operator:provision` and
 * `pnpm operator:rotate-password` so privileged credentials are explicit DB operations.
 */
@Injectable()
export class DevAdminBootstrapService implements OnModuleInit {
	private readonly logger = new Logger(DevAdminBootstrapService.name)

	async onModuleInit(): Promise<void> {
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
				await provisionOperator(db, {
					role: account.platformRole,
					email: account.email,
					password: account.password,
					name: account.name,
					rotatePassword: false,
					// T-009 L4: boot only creates missing operator accounts. It never re-sets the
					// role (or anything else) on an account that already exists.
					existingUser: "createOnly",
				})
				this.logger.log(`Operator account ensured (${account.email})`)
			} catch (error: unknown) {
				this.logger.warn(
					`Operator bootstrap skipped for ${account.email}: ${(error as Error | undefined)?.message ?? String(error)}`
				)
			}
		}
	}
}
