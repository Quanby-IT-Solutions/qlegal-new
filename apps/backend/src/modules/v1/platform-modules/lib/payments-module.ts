import { eq } from "drizzle-orm"

import { platformModuleFlags } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

import { PLATFORM_MODULE_FLAGS_ROW_ID } from "./commission-applications-module"

export const PAYMENTS_MODULE_DISABLED_MESSAGE =
	"Online payments will be available soon. Thanks for your patience — we'll open checkout shortly."

function isMissingRelationError(error: unknown): boolean {
	const msg = error instanceof Error ? error.message : String(error)
	return (
		msg.includes("platform_module_flags") ||
		msg.includes("payments_enabled") ||
		msg.includes("does not exist") ||
		msg.includes("42P01") ||
		msg.includes("42703")
	)
}

export async function isPaymentsModuleEnabled(): Promise<boolean> {
	if (
		env.LOAD_TEST_MODE === "true" ||
		(env.NODE_ENV === "development" && env.MEETING_PAYMENT_DEV_SKIP === "true")
	) {
		return true
	}

	try {
		const [row] = await db
			.select({ enabled: platformModuleFlags.paymentsEnabled })
			.from(platformModuleFlags)
			.where(eq(platformModuleFlags.id, PLATFORM_MODULE_FLAGS_ROW_ID))
			.limit(1)
		return row?.enabled ?? false
	} catch (error) {
		if (isMissingRelationError(error)) return false
		throw error
	}
}

export async function assertPaymentsModuleEnabled(): Promise<void> {
	if (!(await isPaymentsModuleEnabled())) {
		const { ORPCError } = await import("@orpc/server")
		throw new ORPCError("SERVICE_UNAVAILABLE", {
			message: PAYMENTS_MODULE_DISABLED_MESSAGE,
		})
	}
}
