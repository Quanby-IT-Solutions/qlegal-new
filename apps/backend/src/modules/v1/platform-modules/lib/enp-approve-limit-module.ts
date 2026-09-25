import { eq } from "drizzle-orm"

import { platformModuleFlags } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { PLATFORM_MODULE_FLAGS_ROW_ID } from "./commission-applications-module"

function isMissingRelationError(error: unknown): boolean {
	const msg = error instanceof Error ? error.message : String(error)
	return (
		msg.includes("platform_module_flags") ||
		msg.includes("enp_approve_limit_enabled") ||
		msg.includes("does not exist") ||
		msg.includes("42P01") ||
		msg.includes("42703")
	)
}

/** True when super_admin has enabled the ENP 3-concurrent open-pool approve limit. */
export async function isEnpApproveLimitEnabled(): Promise<boolean> {
	try {
		const [row] = await db
			.select({ enabled: platformModuleFlags.enpApproveLimitEnabled })
			.from(platformModuleFlags)
			.where(eq(platformModuleFlags.id, PLATFORM_MODULE_FLAGS_ROW_ID))
			.limit(1)
		return row?.enabled ?? false
	} catch (error) {
		if (isMissingRelationError(error)) return false
		throw error
	}
}
