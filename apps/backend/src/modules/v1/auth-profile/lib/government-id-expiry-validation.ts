import {
	addCalendarDays,
	calendarDaysBetween,
	manilaCalendarDate,
} from "@/modules/v1/sessions/lib/manila-calendar-date"

import { governmentIdExpiryGracePeriodDays } from "./government-id-expiry-grace"

/**
 * Days-before-expiry when proactive UI warnings should appear (once each per expiry cycle).
 * Cadence is unchanged: 30 / 20 / 10 / 5 / 3 / 1 Manila calendar days. The expiry date itself
 * is "expires today", not the 1-day tier.
 */
export const GOVERNMENT_ID_WARNING_DAYS = [30, 20, 10, 5, 3, 1] as const

/** Default snooze for "Remind me later" (hours). */
export const GOVERNMENT_ID_EXPIRY_REMIND_SNOOZE_HOURS = 24

export type GovernmentIdWarningDay = (typeof GOVERNMENT_ID_WARNING_DAYS)[number]

export type GovernmentIdExpiryKind = "dated" | "none" | "unknown"

export type GovernmentIdReviewStatus = "pending" | "approved" | "rejected"

export type GovernmentIdValidationStatus =
	| "active"
	| "expiring"
	| "expires_today"
	| "grace"
	| "blocked"
	| "pending_review"

/**
 * ENP-facing label. No ID number and no image. `held` means new quotes, acceptance,
 * and new sessions are paused until the client re-verifies or review finishes.
 */
export type ClientGovernmentIdPublicState =
	| "current"
	| "expiring"
	| "expires_today"
	| "grace"
	| "expired"
	| "pending_review"
	| "rejected"

export type GovernmentIdValidationInput = {
	governmentIdValidUntil: Date | null
	governmentIdExpiryNoticeDismissals: string[]
	governmentIdExpiryNoticeSnoozeUntil: Date | null
	/** Omitted on older callers. Dateless review applies only when identity is verified. */
	governmentIdExpiryKind?: GovernmentIdExpiryKind | null
	identityStatus?: "unverified" | "pending" | "verified" | "failed" | null
	governmentIdReviewStatus?: GovernmentIdReviewStatus | null
}

export type GovernmentIdValidation = {
	status: GovernmentIdValidationStatus
	/** Manila calendar days until the printed expiry date. 0 on that date. Negative after it. */
	daysRemaining: number | null
	warningTier: GovernmentIdWarningDay | null
	/** True on the Manila expiry date. The ID is still valid through the end of that day. */
	expiresToday: boolean
	/** Past the Manila expiry date and still inside the configured grace window. */
	withinGrace: boolean
	/**
	 * New notarial intake is refused. Dated IDs: after expiry plus grace.
	 * Dateless IDs: pending review or a rejected review.
	 */
	blocked: boolean
	/** True only when a dated ID is past expiry plus grace. Identity may then be lapsed. */
	lapseIdentity: boolean
	blockReason: string | null
	/** Printed expiry date as an Asia/Manila `YYYY-MM-DD`. */
	governmentIdExpiry: string | null
	pendingReview: boolean
	gracePeriodDays: number
}

export type ClientGovernmentIdPublicSummary = {
	validUntil: string | null
	state: ClientGovernmentIdPublicState
	held: boolean
	daysRemaining: number | null
}

export function governmentIdWarningDismissKey(
	expiryYmd: string,
	tier: GovernmentIdWarningDay
): string {
	return `${expiryYmd}:${tier}`
}

/**
 * Whole Manila calendar days from today until the stored expiry instant's Manila date.
 * Commission expiry stays on {@link daysUntilCommissionExpiry} (UTC). Do not route
 * government IDs back through that helper.
 */
export function daysUntilGovernmentIdExpiry(
	governmentIdValidUntil: Date | null,
	now = new Date()
): number | null {
	if (!governmentIdValidUntil) return null
	const expiryYmd = manilaCalendarDate(governmentIdValidUntil)
	const todayYmd = manilaCalendarDate(now)
	return calendarDaysBetween(todayYmd, expiryYmd)
}

/** Map remaining days to the active warning tier (30 → 20 → … → 1 day buckets). */
export function pickGovernmentIdWarningTier(daysRemaining: number): GovernmentIdWarningDay | null {
	if (daysRemaining <= 0 || daysRemaining > 30) return null
	if (daysRemaining > 20) return 30
	if (daysRemaining > 10) return 20
	if (daysRemaining > 5) return 10
	if (daysRemaining > 3) return 5
	if (daysRemaining > 1) return 3
	return 1
}

function blockReasonExpired(): string {
	return "Your government-issued ID has expired. Complete identity verification again with your renewed ID."
}

function blockReasonPendingReview(): string {
	return "Your government-issued ID has no expiry date on file and is waiting for manual review. New notarization requests stay paused until that review is finished."
}

function blockReasonReviewRejected(): string {
	return "Your government-issued ID was not accepted because it has no expiry date. Complete identity verification again with an ID that shows an expiry date."
}

export function deriveGovernmentIdValidation(
	row: GovernmentIdValidationInput,
	now = new Date(),
	graceDays = governmentIdExpiryGracePeriodDays()
): GovernmentIdValidation {
	const gracePeriodDays = graceDays
	const dateless = datelessReview(row, gracePeriodDays)
	if (dateless) return dateless

	if (!row.governmentIdValidUntil) {
		return {
			status: "active",
			daysRemaining: null,
			warningTier: null,
			expiresToday: false,
			withinGrace: false,
			blocked: false,
			lapseIdentity: false,
			blockReason: null,
			governmentIdExpiry: null,
			pendingReview: false,
			gracePeriodDays,
		}
	}

	const governmentIdExpiry = manilaCalendarDate(row.governmentIdValidUntil)
	const todayYmd = manilaCalendarDate(now)
	const daysRemaining = calendarDaysBetween(todayYmd, governmentIdExpiry)

	if (daysRemaining > 0) {
		const tier = pickGovernmentIdWarningTier(daysRemaining)
		const snoozed =
			row.governmentIdExpiryNoticeSnoozeUntil !== null &&
			row.governmentIdExpiryNoticeSnoozeUntil.getTime() > now.getTime()
		const dismissed =
			tier !== null &&
			row.governmentIdExpiryNoticeDismissals.includes(
				governmentIdWarningDismissKey(governmentIdExpiry, tier)
			)
		if (tier !== null && !dismissed && !snoozed) {
			return {
				status: "expiring",
				daysRemaining,
				warningTier: tier,
				expiresToday: false,
				withinGrace: false,
				blocked: false,
				lapseIdentity: false,
				blockReason: null,
				governmentIdExpiry,
				pendingReview: false,
				gracePeriodDays,
			}
		}
		return {
			status: "active",
			daysRemaining,
			warningTier: null,
			expiresToday: false,
			withinGrace: false,
			blocked: false,
			lapseIdentity: false,
			blockReason: null,
			governmentIdExpiry,
			pendingReview: false,
			gracePeriodDays,
		}
	}

	if (daysRemaining === 0) {
		return {
			status: "expires_today",
			daysRemaining: 0,
			warningTier: null,
			expiresToday: true,
			withinGrace: false,
			blocked: false,
			lapseIdentity: false,
			blockReason: null,
			governmentIdExpiry,
			pendingReview: false,
			gracePeriodDays,
		}
	}

	const graceEndYmd = addCalendarDays(governmentIdExpiry, gracePeriodDays)
	const withinGrace = calendarDaysBetween(todayYmd, graceEndYmd) >= 0
	if (withinGrace) {
		return {
			status: "grace",
			daysRemaining,
			warningTier: null,
			expiresToday: false,
			withinGrace: true,
			blocked: false,
			lapseIdentity: false,
			blockReason: null,
			governmentIdExpiry,
			pendingReview: false,
			gracePeriodDays,
		}
	}

	return {
		status: "blocked",
		daysRemaining,
		warningTier: null,
		expiresToday: false,
		withinGrace: false,
		blocked: true,
		lapseIdentity: true,
		blockReason: blockReasonExpired(),
		governmentIdExpiry,
		pendingReview: false,
		gracePeriodDays,
	}
}

function datelessReview(
	row: GovernmentIdValidationInput,
	gracePeriodDays: number
): GovernmentIdValidation | null {
	if (row.governmentIdValidUntil) return null
	const review = row.governmentIdReviewStatus ?? null
	if (review === "approved") {
		return {
			status: "active",
			daysRemaining: null,
			warningTier: null,
			expiresToday: false,
			withinGrace: false,
			blocked: false,
			lapseIdentity: false,
			blockReason: null,
			governmentIdExpiry: null,
			pendingReview: false,
			gracePeriodDays,
		}
	}
	if (review === "rejected") {
		return {
			status: "blocked",
			daysRemaining: null,
			warningTier: null,
			expiresToday: false,
			withinGrace: false,
			blocked: true,
			lapseIdentity: false,
			blockReason: blockReasonReviewRejected(),
			governmentIdExpiry: null,
			pendingReview: false,
			gracePeriodDays,
		}
	}
	const kind = row.governmentIdExpiryKind ?? null
	const datelessKind = kind === "none" || kind === "unknown"
	if (row.identityStatus === "verified" && datelessKind) {
		return {
			status: "pending_review",
			daysRemaining: null,
			warningTier: null,
			expiresToday: false,
			withinGrace: false,
			blocked: true,
			lapseIdentity: false,
			blockReason: blockReasonPendingReview(),
			governmentIdExpiry: null,
			pendingReview: true,
			gracePeriodDays,
		}
	}
	return null
}

export function clientGovernmentIdPublicSummary(
	validation: GovernmentIdValidation
): ClientGovernmentIdPublicSummary {
	let state: ClientGovernmentIdPublicState = "current"
	if (validation.pendingReview) state = "pending_review"
	else if (validation.blocked && !validation.governmentIdExpiry && !validation.lapseIdentity) {
		state = "rejected"
	} else if (validation.expiresToday) state = "expires_today"
	else if (validation.withinGrace) state = "grace"
	else if (validation.lapseIdentity || (validation.blocked && validation.governmentIdExpiry)) {
		state = "expired"
	} else if (
		validation.status === "expiring" ||
		(validation.daysRemaining !== null &&
			validation.daysRemaining > 0 &&
			validation.daysRemaining <= 30)
	) {
		state = "expiring"
	}
	return {
		validUntil: validation.governmentIdExpiry,
		state,
		held: validation.blocked,
		daysRemaining: validation.daysRemaining,
	}
}

export function governmentIdValidationInputFromProfile(row: {
	governmentIdValidUntil: Date | null
	governmentIdExpiryNoticeDismissals?: string[] | null
	governmentIdExpiryNoticeSnoozeUntil?: Date | null
	governmentIdExpiryKind?: GovernmentIdExpiryKind | null
	identityStatus?: GovernmentIdValidationInput["identityStatus"]
	governmentIdReviewStatus?: GovernmentIdReviewStatus | null
}): GovernmentIdValidationInput {
	return {
		governmentIdValidUntil: row.governmentIdValidUntil,
		governmentIdExpiryNoticeDismissals: row.governmentIdExpiryNoticeDismissals ?? [],
		governmentIdExpiryNoticeSnoozeUntil: row.governmentIdExpiryNoticeSnoozeUntil ?? null,
		governmentIdExpiryKind: row.governmentIdExpiryKind ?? null,
		identityStatus: row.identityStatus ?? null,
		governmentIdReviewStatus: row.governmentIdReviewStatus ?? null,
	}
}
