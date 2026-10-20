import { ORPCError } from "@orpc/server"
import { eq } from "drizzle-orm"

import { platformModuleFlags } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { PLATFORM_MODULE_FLAGS_ROW_ID } from "./commission-applications-module"

export const ALTPAYNET_DISABLED_MESSAGE =
	"AltPayNet checkout is turned off. Use another payment method."

function isMissingRelationError(error: unknown): boolean {
	const msg = error instanceof Error ? error.message : String(error)
	return (
		msg.includes("platform_module_flags") ||
		msg.includes("altpaynet_enabled") ||
		msg.includes("does not exist") ||
		msg.includes("42P01") ||
		msg.includes("42703")
	)
}

/** Missing row or an unmigrated column stays on, matching the column default. */
export async function isAltPayNetEnabled(): Promise<boolean> {
	try {
		const [row] = await db
			.select({ enabled: platformModuleFlags.altpaynetEnabled })
			.from(platformModuleFlags)
			.where(eq(platformModuleFlags.id, PLATFORM_MODULE_FLAGS_ROW_ID))
			.limit(1)
		return row?.enabled ?? true
	} catch (error) {
		if (isMissingRelationError(error)) return true
		throw error
	}
}

export async function assertAltPayNetEnabled(): Promise<void> {
	if (!(await isAltPayNetEnabled())) {
		throw new ORPCError("SERVICE_UNAVAILABLE", {
			message: ALTPAYNET_DISABLED_MESSAGE,
		})
	}
}
