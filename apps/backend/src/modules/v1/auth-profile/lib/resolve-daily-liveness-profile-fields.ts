import { and, eq } from "drizzle-orm"

import { dailyLivenessValidations } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { isDailyLivenessModuleEnabled } from "@/modules/v1/platform-modules/lib/daily-liveness-module"
import { isDevSessionLivenessBypass } from "@/modules/v1/sessions/lib/is-dev-session-liveness-bypass"
import { manilaCalendarDate } from "@/modules/v1/sessions/lib/manila-calendar-date"

export type DailyLivenessProfileFields = {
	dailyLivenessRequired: boolean
	dailyLivenessComplete: boolean
	dailyLivenessValidForDate: string | null
}

/**
 * ENP / client with verified identity must pass HyperVerge liveness once per
 * Asia/Manila calendar day when the daily-liveness platform module is on.
 * Other roles are not prompted.
 */
export async function resolveDailyLivenessProfileFields(params: {
	userId: string
	role: string
	identityStatus: string
}): Promise<DailyLivenessProfileFields> {
	const today = manilaCalendarDate()
	const roleEligible =
		(params.role === "enp" || params.role === "client") && params.identityStatus === "verified"

	if (!roleEligible || !(await isDailyLivenessModuleEnabled())) {
		return {
			dailyLivenessRequired: false,
			dailyLivenessComplete: true,
			dailyLivenessValidForDate: null,
		}
	}

	if (await isDevSessionLivenessBypass(params.userId)) {
		return {
			dailyLivenessRequired: true,
			dailyLivenessComplete: true,
			dailyLivenessValidForDate: today,
		}
	}

	const [row] = await db
		.select({ id: dailyLivenessValidations.id })
		.from(dailyLivenessValidations)
		.where(
			and(
				eq(dailyLivenessValidations.userId, params.userId),
				eq(dailyLivenessValidations.validForDate, today),
				eq(dailyLivenessValidations.status, "pass")
			)
		)
		.limit(1)

	const complete = Boolean(row)
	return {
		dailyLivenessRequired: true,
		dailyLivenessComplete: complete,
		dailyLivenessValidForDate: complete ? today : null,
	}
}
