import { deriveGovernmentIdValidation } from "@/modules/v1/auth-profile/lib/government-id-expiry-validation"
import { isInsideKycValidityWindow } from "@/modules/v1/auth-profile/lib/kyc-validity-window"

import { mapHypervergeStatusToDbStatus } from "../hyperverge-status-mapping"

export type IdentityProfileRow = {
	identityStatus: "unverified" | "pending" | "verified" | "failed"
	identityVerifiedAt: Date | null
	governmentIdValidUntil: Date | null
	governmentIdExpiryNoticeDismissals: string[]
	governmentIdExpiryNoticeSnoozeUntil: Date | null
	retakeCount: number
	hypervergeDedupeEnrolledAt?: Date | null
	hypervergeDedupeUid?: string | null
}

export type IdentityProfileUpdate =
	| { apply: false; bumpRetake: boolean }
	| {
			apply: true
			identityStatus: "verified" | "failed" | "pending"
			identityVerifiedAt: Date | null
			clearIdentityLastExpiredAt: boolean
			bumpRetake: boolean
	  }

export function isHypervergeAttemptCancelledStatus(status: string): boolean {
	const x = status.toLowerCase().trim().replace(/\s+/g, "_")
	return x === "user_cancelled" || x === "user_canceled" || x === "cancelled"
}

function isVerifiedIdentityStillEffective(profile: IdentityProfileRow, now = new Date()): boolean {
	if (profile.identityStatus !== "verified" || !profile.identityVerifiedAt) {
		return false
	}

	if (!isInsideKycValidityWindow(profile.identityVerifiedAt, profile, now)) {
		return false
	}

	const gov = deriveGovernmentIdValidation(
		{
			governmentIdValidUntil: profile.governmentIdValidUntil,
			governmentIdExpiryNoticeDismissals: profile.governmentIdExpiryNoticeDismissals ?? [],
			governmentIdExpiryNoticeSnoozeUntil: profile.governmentIdExpiryNoticeSnoozeUntil,
		},
		now
	)
	return !gov.blocked
}

export function resolveHypervergeIdentityProfileUpdate(
	hyperStatus: string,
	profile: IdentityProfileRow,
	opts: {
		workflowKind: string | null | undefined
		webhookReceivedAt: Date | null
		sdkCallbackAt: Date | null
		now?: Date
		txnBlockedAsDuplicate?: boolean
		/** Success waits as `pending` until the webhook-driven dedupe check promotes it. */
		successPendingDedupe?: boolean
	}
): IdentityProfileUpdate {
	if (opts.workflowKind === "liveness" || opts.workflowKind === "faceauth") {
		return { apply: false, bumpRetake: false }
	}

	if (isHypervergeAttemptCancelledStatus(hyperStatus)) {
		return { apply: false, bumpRetake: false }
	}

	// This attempt was blocked as a duplicate identity: late webhooks / SDK callbacks must not re-open it.
	if (opts.txnBlockedAsDuplicate) {
		return { apply: false, bumpRetake: false }
	}

	const dbStatus = mapHypervergeStatusToDbStatus(hyperStatus)
	const bumpRetake =
		dbStatus === "fail" && opts.webhookReceivedAt === null && opts.sdkCallbackAt === null

	if (dbStatus === "success" && opts.successPendingDedupe) {
		return {
			apply: true,
			identityStatus: "pending",
			identityVerifiedAt: profile.identityVerifiedAt,
			clearIdentityLastExpiredAt: false,
			bumpRetake: false,
		}
	}

	if (dbStatus === "success") {
		const now = opts.now ?? new Date()
		return {
			apply: true,
			identityStatus: "verified",
			identityVerifiedAt: now,
			clearIdentityLastExpiredAt: true,
			bumpRetake: false,
		}
	}

	if (dbStatus === "needs_review") {
		return {
			apply: true,
			identityStatus: "pending",
			identityVerifiedAt: profile.identityVerifiedAt,
			clearIdentityLastExpiredAt: false,
			bumpRetake: false,
		}
	}

	if (isVerifiedIdentityStillEffective(profile, opts.now)) {
		return { apply: false, bumpRetake }
	}

	return {
		apply: true,
		identityStatus: "failed",
		identityVerifiedAt: null,
		clearIdentityLastExpiredAt: false,
		bumpRetake,
	}
}

export function identityProfileSetFromUpdate(
	update: Extract<IdentityProfileUpdate, { apply: true }>,
	now: Date
) {
	return {
		identityStatus: update.identityStatus,
		identityVerifiedAt: update.identityVerifiedAt,
		// A newer attempt supersedes an earlier duplicate block; dedupe re-blocks if it matches again.
		identityReviewReason: null,
		identityReviewMatchedUid: null,
		...(update.clearIdentityLastExpiredAt
			? { identityLastExpiredAt: null, identityReverifyReason: null }
			: {}),
		updatedAt: now,
	}
}
