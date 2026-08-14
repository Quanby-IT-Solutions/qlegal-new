import { eq } from "drizzle-orm"

import { platformModuleFlags } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { PLATFORM_MODULE_FLAGS_ROW_ID } from "./commission-applications-module"

export const APPOINTMENTS_MODULE_DISABLED_MESSAGE =
	"Appointments are temporarily paused and will resume once Electronic Notaries Public (ENPs) are accredited by the Supreme Court."

function isMissingRelationError(error: unknown): boolean {
	const msg = error instanceof Error ? error.message : String(error)
	return (
		msg.includes("platform_module_flags") ||
		msg.includes("appointments_enabled") ||
		msg.includes("does not exist") ||
		msg.includes("42P01") ||
		msg.includes("42703")
	)
}

/** True when super_admin has enabled the ENP Appointments module. */
export async function isAppointmentsModuleEnabled(): Promise<boolean> {
	try {
		const [row] = await db
			.select({ enabled: platformModuleFlags.appointmentsEnabled })
			.from(platformModuleFlags)
			.where(eq(platformModuleFlags.id, PLATFORM_MODULE_FLAGS_ROW_ID))
			.limit(1)
		return row?.enabled ?? false
	} catch (error) {
		if (isMissingRelationError(error)) return false
		throw error
	}
}

export async function assertAppointmentsModuleEnabled(): Promise<void> {
	if (!(await isAppointmentsModuleEnabled())) {
		const { ORPCError } = await import("@orpc/server")
		throw new ORPCError("BAD_REQUEST", {
			message: APPOINTMENTS_MODULE_DISABLED_MESSAGE,
		})
	}
}
