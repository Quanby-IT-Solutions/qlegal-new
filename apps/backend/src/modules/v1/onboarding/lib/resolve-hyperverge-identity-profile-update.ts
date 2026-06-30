import { deriveGovernmentIdValidation } from "@/modules/v1/auth-profile/lib/government-id-expiry-validation"
import { env } from "@/config/env.config"

import { mapHypervergeStatusToDbStatus } from "../hyperverge-status-mapping"

export type IdentityProfileRow = {
	identityStatus: "unverified" | "pending" | "verified" | "failed"
	identityVerifiedAt: Date | null
	governmentIdValidUntil: Date | null
	governmentIdExpiryNoticeDismissals: string[]
	governmentIdExpiryNoticeSnoozeUntil: Date | null
	retakeCount: number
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

function isVerifiedIdentityStillEffective(
	profile: IdentityProfileRow,
	now = new Date()
): boolean {
	if (profile.identityStatus !== "verified" || !profile.identityVerifiedAt) {
		return false
	}

	const validityMs = env.KYC_VERIFICATION_VALIDITY_DAYS * 24 * 60 * 60 * 1000
	if (now.getTime() - profile.identityVerifiedAt.getTime() >= validityMs) {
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
	}
): IdentityProfileUpdate {
	if (opts.workflowKind === "liveness") {
		return { apply: false, bumpRetake: false }
	}

	if (isHypervergeAttemptCancelledStatus(hyperStatus)) {
		return { apply: false, bumpRetake: false }
	}

	const dbStatus = mapHypervergeStatusToDbStatus(hyperStatus)
	const bumpRetake =
		dbStatus === "fail" && opts.webhookReceivedAt === null && opts.sdkCallbackAt === null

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
		...(update.clearIdentityLastExpiredAt ? { identityLastExpiredAt: null } : {}),
		updatedAt: now,
	}
}
