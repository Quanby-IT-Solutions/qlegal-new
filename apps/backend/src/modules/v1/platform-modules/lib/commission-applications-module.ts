import { eq } from "drizzle-orm"

import { platformModuleFlags } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

export const PLATFORM_MODULE_FLAGS_ROW_ID = "singleton"

export const COMMISSION_APPLICATIONS_MODULE_DISABLED_MESSAGE =
	"The Commission Applications module is currently disabled."

/** True when super_admin has enabled commission apply / hearing / accreditation gates. */
export async function isCommissionApplicationsModuleEnabled(): Promise<boolean> {
	const [row] = await db
		.select({ enabled: platformModuleFlags.commissionApplicationsEnabled })
		.from(platformModuleFlags)
		.where(eq(platformModuleFlags.id, PLATFORM_MODULE_FLAGS_ROW_ID))
		.limit(1)
	return row?.enabled ?? false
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
