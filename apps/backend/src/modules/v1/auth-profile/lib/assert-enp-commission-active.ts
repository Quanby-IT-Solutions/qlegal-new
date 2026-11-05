import { and, desc, eq, gte } from "drizzle-orm"

import { missingNotarialCertificateFields } from "@repo/contracts"
import { enpCommissionApplications, enpCommissions, enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { isCommissionApplicationsModuleEnabled } from "@/modules/v1/platform-modules/lib/commission-applications-module"

import {
	applyAccreditationCommissionBlock,
	deriveEnpCommissionValidation,
	type EnpCommissionValidation,
	type EnpCommissionValidationInput,
} from "./enp-commission-validation"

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

/** A timestamp column reads as "filled in" only when it holds a date. */
function isoOrNull(value: Date | null | undefined): string | null {
	return value ? value.toISOString() : null
}

export async function assertEnpCommissionAllowsNotarialActs(
	userId: string
): Promise<{ ok: true } | { ok: false; detail: string }> {
	const [enp] = await db
		.select({
			commissionCertificateStatus: enpProfiles.commissionCertificateStatus,
			certificateStatus: enpProfiles.certificateStatus,
			commissionValidUntil: enpProfiles.commissionValidUntil,
			commissionExpiryNoticeDismissals: enpProfiles.commissionExpiryNoticeDismissals,
			commissionExpiryNoticeSnoozeUntil: enpProfiles.commissionExpiryNoticeSnoozeUntil,
			scCommissionStatus: enpProfiles.scCommissionStatus,
			rollNo: enpProfiles.rollNo,
			rollDate: enpProfiles.rollDate,
			npnCommissionNo: enpProfiles.npnCommissionNo,
			ptrNo: enpProfiles.ptrNo,
			ptrLocation: enpProfiles.ptrLocation,
			ptrDate: enpProfiles.ptrDate,
			ibpNo: enpProfiles.ibpNo,
			ibpDate: enpProfiles.ibpDate,
			ibpChapter: enpProfiles.ibpChapter,
			mcleStatus: enpProfiles.mcleStatus,
			mclePeriod: enpProfiles.mclePeriod,
			mcleNo: enpProfiles.mcleNo,
			mcleDate: enpProfiles.mcleDate,
			notaryAddress: enpProfiles.notaryAddress,
			cityProvince: enpProfiles.cityProvince,
			ulasCompliance: enpProfiles.ulasCompliance,
		})
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, userId))
		.limit(1)

	if (!enp) {
		return { ok: false, detail: "ENP profile is required." }
	}

	const hasCommissionCertificate =
		enp.commissionCertificateStatus === "approved" || enp.certificateStatus === "certified"
	if (!hasCommissionCertificate) {
		return {
			ok: false,
			detail:
				"Upload your ENP Commission Certificate and wait for Superadmin approval before notarizing.",
		}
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

	/**
	 * Every field the certificate prints, before anything is printed.
	 *
	 * The profile has always listed what is missing; nothing stopped the act itself, so an
	 * ENP with no ULAS compliance and no IBP chapter could notarize and the gap appeared on
	 * the finished document. `N/A` is a filled-in ULAS answer — it prints, and it says the
	 * compliance does not exist yet.
	 *
	 * Consultation-only lawyers never reach here: the consultation paths do not call this.
	 */
	const missing = missingNotarialCertificateFields({
		rollNumber: enp.rollNo,
		rollDate: isoOrNull(enp.rollDate),
		commissionNumber: enp.npnCommissionNo,
		commissionExpiry: isoOrNull(enp.commissionValidUntil),
		ptrNumber: enp.ptrNo,
		ptrLocation: enp.ptrLocation,
		ptrDate: isoOrNull(enp.ptrDate),
		ibpNumber: enp.ibpNo,
		ibpDate: enp.ibpDate,
		ibpChapter: enp.ibpChapter,
		mcleStatus: enp.mcleStatus,
		mclePeriod: enp.mclePeriod,
		mcleNumber: enp.mcleNo,
		mcleDate: isoOrNull(enp.mcleDate),
		officeAddress: enp.notaryAddress,
		commissionArea: enp.cityProvince,
		ulasCompliance: enp.ulasCompliance,
	})
	if (missing.length > 0) {
		return {
			ok: false,
			detail: `Complete your notarial credentials before notarizing. Missing: ${missing
				.map(field => field.label)
				.join(", ")}.`,
		}
	}

	return { ok: true }
}
