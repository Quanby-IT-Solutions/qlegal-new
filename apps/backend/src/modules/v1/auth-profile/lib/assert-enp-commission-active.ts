import { and, eq } from "drizzle-orm"

import { enpCommissionApplications, enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import {
	applyPendingHearingCommissionBlock,
	deriveEnpCommissionValidation,
	type EnpCommissionValidation,
	type EnpCommissionValidationInput,
} from "./enp-commission-validation"

/** True while an application is `hearing_scheduled` (pending hearing or pending decision). */
export async function hasHearingScheduledCommissionApplication(userId: string): Promise<boolean> {
	const [row] = await db
		.select({ id: enpCommissionApplications.id })
		.from(enpCommissionApplications)
		.where(
			and(
				eq(enpCommissionApplications.applicantUserId, userId),
				eq(enpCommissionApplications.status, "hearing_scheduled")
			)
		)
		.limit(1)
	return Boolean(row)
}

export async function resolveEnpCommissionValidation(
	userId: string,
	enp: EnpCommissionValidationInput,
	now = new Date()
): Promise<EnpCommissionValidation> {
	const base = deriveEnpCommissionValidation(enp, now)
	const pendingHearing = await hasHearingScheduledCommissionApplication(userId)
	return applyPendingHearingCommissionBlock(base, pendingHearing)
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
