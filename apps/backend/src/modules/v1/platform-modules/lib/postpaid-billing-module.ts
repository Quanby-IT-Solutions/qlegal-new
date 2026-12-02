import { eq } from "drizzle-orm"

import { platformModuleFlags } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { PLATFORM_MODULE_FLAGS_ROW_ID } from "./commission-applications-module"

export const POSTPAID_STATEMENT_PAYMENT_DISABLED_MESSAGE =
	"Pay this statement using the billing statement sent separately. You can still view your usage."

function isMissingRelationError(error: unknown): boolean {
	const msg = error instanceof Error ? error.message : String(error)
	return (
		msg.includes("platform_module_flags") ||
		msg.includes("postpaid_billing_enabled") ||
		msg.includes("postpaid_statement_payment_enabled") ||
		msg.includes("does not exist") ||
		msg.includes("42P01") ||
		msg.includes("42703")
	)
}

export const POSTPAID_DEFAULT_CREDIT_LIMIT_TOKENS = 1000

export async function loadPostpaidDefaultCreditLimitTokens(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- db or drizzle tx
	executor: any = db
): Promise<number> {
	try {
		const [row] = await executor
			.select({ limit: platformModuleFlags.postpaidDefaultCreditLimitTokens })
			.from(platformModuleFlags)
			.where(eq(platformModuleFlags.id, PLATFORM_MODULE_FLAGS_ROW_ID))
			.limit(1)
		return row?.limit ?? POSTPAID_DEFAULT_CREDIT_LIMIT_TOKENS
	} catch (error) {
		if (isMissingRelationError(error)) return POSTPAID_DEFAULT_CREDIT_LIMIT_TOKENS
		throw error
	}
}

export async function isPostpaidBillingModuleEnabled(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- db or drizzle tx
	executor: any = db
): Promise<boolean> {
	try {
		const [row] = await executor
			.select({ enabled: platformModuleFlags.postpaidBillingEnabled })
			.from(platformModuleFlags)
			.where(eq(platformModuleFlags.id, PLATFORM_MODULE_FLAGS_ROW_ID))
			.limit(1)
		return row?.enabled ?? true
	} catch (error) {
		if (isMissingRelationError(error)) return true
		throw error
	}
}

/** Platform-wide: ENPs may start paying open monthly statements when true. */
export async function isPostpaidStatementPaymentEnabled(): Promise<boolean> {
	try {
		const [row] = await db
			.select({ enabled: platformModuleFlags.postpaidStatementPaymentEnabled })
			.from(platformModuleFlags)
			.where(eq(platformModuleFlags.id, PLATFORM_MODULE_FLAGS_ROW_ID))
			.limit(1)
		return row?.enabled ?? false
	} catch (error) {
		if (isMissingRelationError(error)) return false
		throw error
	}
}

export async function assertPostpaidStatementPaymentEnabled(): Promise<void> {
	if (!(await isPostpaidStatementPaymentEnabled())) {
		const { ORPCError } = await import("@orpc/server")
		throw new ORPCError("FORBIDDEN", {
			message: POSTPAID_STATEMENT_PAYMENT_DISABLED_MESSAGE,
		})
	}
}
