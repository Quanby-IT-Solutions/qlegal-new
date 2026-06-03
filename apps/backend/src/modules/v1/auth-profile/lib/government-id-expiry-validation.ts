import { calendarYmdFromDate } from "@/utils/safe-timestamp"

import {
	COMMISSION_EXPIRY_REMIND_SNOOZE_HOURS,
	COMMISSION_WARNING_DAYS,
	commissionWarningDismissKey,
	daysUntilCommissionExpiry,
	pickCommissionWarningTier,
	type CommissionWarningDay,
} from "./enp-commission-validation"

export {
	COMMISSION_WARNING_DAYS as GOVERNMENT_ID_WARNING_DAYS,
	COMMISSION_EXPIRY_REMIND_SNOOZE_HOURS as GOVERNMENT_ID_EXPIRY_REMIND_SNOOZE_HOURS,
}

export type GovernmentIdWarningDay = CommissionWarningDay

export type GovernmentIdValidationStatus = "active" | "expiring" | "blocked"

export type GovernmentIdValidationInput = {
	governmentIdValidUntil: Date | null
	governmentIdExpiryNoticeDismissals: string[]
	governmentIdExpiryNoticeSnoozeUntil: Date | null
}

export type GovernmentIdValidation = {
	status: GovernmentIdValidationStatus
	daysRemaining: number | null
	warningTier: GovernmentIdWarningDay | null
	blocked: boolean
	blockReason: string | null
	governmentIdExpiry: string | null
}

export function governmentIdWarningDismissKey(
	expiryYmd: string,
	tier: GovernmentIdWarningDay
): string {
	return commissionWarningDismissKey(expiryYmd, tier)
}

function blockReasonExpired(): string {
	return "Your government-issued ID has expired. Update your profile with a valid ID before participating in notarial acts."
}

export function deriveGovernmentIdValidation(
	row: GovernmentIdValidationInput,
	now = new Date()
): GovernmentIdValidation {
	const governmentIdExpiry = calendarYmdFromDate(row.governmentIdValidUntil ?? undefined)
	const daysRemaining = daysUntilCommissionExpiry(row.governmentIdValidUntil, now)

	if (!row.governmentIdValidUntil) {
		return {
			status: "active",
			daysRemaining: null,
			warningTier: null,
			blocked: false,
			blockReason: null,
			governmentIdExpiry: null,
		}
	}

	if (daysRemaining === null || daysRemaining <= 0) {
		return {
			status: "blocked",
			daysRemaining: daysRemaining !== null ? Math.min(daysRemaining, 0) : null,
			warningTier: null,
			blocked: true,
			blockReason: blockReasonExpired(),
			governmentIdExpiry,
		}
	}

	const tier = pickCommissionWarningTier(daysRemaining)
	const snoozed =
		row.governmentIdExpiryNoticeSnoozeUntil !== null &&
		row.governmentIdExpiryNoticeSnoozeUntil.getTime() > now.getTime()
	const dismissed =
		tier !== null &&
		governmentIdExpiry !== null &&
		row.governmentIdExpiryNoticeDismissals.includes(
			governmentIdWarningDismissKey(governmentIdExpiry, tier)
		)

	if (tier !== null && !dismissed && !snoozed) {
		return {
			status: "expiring",
			daysRemaining,
			warningTier: tier,
			blocked: false,
			blockReason: null,
			governmentIdExpiry,
		}
	}

	return {
		status: "active",
		daysRemaining,
		warningTier: null,
		blocked: false,
		blockReason: null,
		governmentIdExpiry,
	}
}
