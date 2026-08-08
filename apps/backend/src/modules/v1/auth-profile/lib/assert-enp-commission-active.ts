import { and, desc, eq, gte } from "drizzle-orm"

import { enpCommissionApplications, enpCommissions, enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import {
	applyAccreditationCommissionBlock,
	deriveEnpCommissionValidation,
	type EnpCommissionValidation,
	type EnpCommissionValidationInput,
} from "./enp-commission-validation"
import { isCommissionApplicationsModuleEnabled } from "@/modules/v1/platform-modules/lib/commission-applications-module"

/** True when ENA has granted an active electronic notarial commission that has not ended. */
export async function hasActiveEnpCommissionGrant(
	userId: string,
	now = new Date()
): Promise<boolean> {
	const startOfToday = new Date(now)
	startOfToday.setUTCHours(0, 0, 0, 0)

	const [row] = await db
		.select({ id: enpCommissions.id })
		.from(enpCommissions)
		.where(
			and(
				eq(enpCommissions.enpUserId, userId),
				eq(enpCommissions.status, "active"),
				gte(enpCommissions.termEndDate, startOfToday)
			)
		)
		.orderBy(desc(enpCommissions.termEndDate))
		.limit(1)

	return Boolean(row)
}

export async function resolveAccreditationBlockCategory(
	userId: string
): Promise<"accreditation_pending" | "pending_hearing" | "application_rejected"> {
	const [app] = await db
		.select({ status: enpCommissionApplications.status })
		.from(enpCommissionApplications)
		.where(eq(enpCommissionApplications.applicantUserId, userId))
		.orderBy(desc(enpCommissionApplications.submittedAt))
		.limit(1)

	if (app?.status === "rejected") return "application_rejected"
	if (app?.status === "hearing_scheduled") return "pending_hearing"
	return "accreditation_pending"
}

export async function resolveEnpCommissionValidation(
	userId: string,
	enp: EnpCommissionValidationInput,
	now = new Date()
): Promise<EnpCommissionValidation> {
	const base = deriveEnpCommissionValidation(enp, now)
	const hasGrant = await hasActiveEnpCommissionGrant(userId, now)
	if (hasGrant) return base

	// When the Commission Applications module is off, do not require ENPs to apply /
	// finish a hearing — but still honour expiry / SC status from `base`.
	if (!(await isCommissionApplicationsModuleEnabled())) {
		return base
	}

	const category = await resolveAccreditationBlockCategory(userId)
	return applyAccreditationCommissionBlock(base, category)
}

export async function assertEnpCommissionAllowsNotarialActs(
	userId: string
): Promise<{ ok: true } | { ok: false; detail: string }> {
	const [enp] = await db
		.select({
			certificateStatus: enpProfiles.certificateStatus,
			commissionValidUntil: enpProfiles.commissionValidUntil,
			commissionExpiryNoticeDismissals: enpProfiles.commissionExpiryNoticeDismissals,
			commissionExpiryNoticeSnoozeUntil: enpProfiles.commissionExpiryNoticeSnoozeUntil,
			scCommissionStatus: enpProfiles.scCommissionStatus,
		})
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, userId))
		.limit(1)

	if (!enp) {
		return { ok: false, detail: "ENP profile is required." }
	}

	const validation = await resolveEnpCommissionValidation(
		userId,
		enp satisfies EnpCommissionValidationInput
	)
	if (validation.blocked) {
		return {
			ok: false,
			detail: validation.blockReason ?? "Your notarial commission is not active.",
		}
	}

	return { ok: true }
}
