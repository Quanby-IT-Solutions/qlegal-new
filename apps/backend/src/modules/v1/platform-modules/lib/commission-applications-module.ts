import { eq } from "drizzle-orm"

import { platformModuleFlags } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

export const PLATFORM_MODULE_FLAGS_ROW_ID = "singleton"

export const COMMISSION_APPLICATIONS_MODULE_DISABLED_MESSAGE =
	"The Commission Applications module is currently disabled."

function isMissingRelationError(error: unknown): boolean {
	const msg = error instanceof Error ? error.message : String(error)
	return (
		msg.includes("platform_module_flags") ||
		msg.includes("does not exist") ||
		// Postgres undefined_table
		msg.includes("42P01")
	)
}

/** True when super_admin has enabled commission apply / hearing / accreditation gates. */
export async function isCommissionApplicationsModuleEnabled(): Promise<boolean> {
	try {
		const [row] = await db
			.select({ enabled: platformModuleFlags.commissionApplicationsEnabled })
			.from(platformModuleFlags)
			.where(eq(platformModuleFlags.id, PLATFORM_MODULE_FLAGS_ROW_ID))
			.limit(1)
		return row?.enabled ?? false
	} catch (error) {
		// Staging/prod may deploy app code before migrations; never take down profile/me.
		if (isMissingRelationError(error)) return false
		throw error
	}
}

/**
 * Reject mutating commission/hearing flows when the module is off.
 * ORPCError is loaded lazily so Jest specs that only need
 * {@link isCommissionApplicationsModuleEnabled} do not parse `@orpc/server` ESM.
 */
export async function assertCommissionApplicationsModuleEnabled(): Promise<void> {
	if (!(await isCommissionApplicationsModuleEnabled())) {
		const { ORPCError } = await import("@orpc/server")
		throw new ORPCError("BAD_REQUEST", {
			message: COMMISSION_APPLICATIONS_MODULE_DISABLED_MESSAGE,
		})
	}
}
