import { and, desc, eq } from "drizzle-orm"

import { clientProfiles, enpProfiles, hypervergeTransactions } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { dedupeReviewDecisionFromTxnRaw } from "@/modules/v1/onboarding/lib/apply-dedupe-outcome-from-kyc"
import { isKycTxnBeforeIdentityLapse } from "@/modules/v1/onboarding/lib/resolve-hyperverge-identity-profile-update"

import { deriveGovernmentIdValidation } from "./government-id-expiry-validation"

type ProfileRow = {
	userId: string
	identityStatus: "unverified" | "pending" | "verified" | "failed"
	identityVerifiedAt: Date | null
	identityLastExpiredAt: Date | null
	governmentIdValidUntil: Date | null
	governmentIdExpiryNoticeDismissals: string[]
	governmentIdExpiryNoticeSnoozeUntil: Date | null
	latestHypervergeTxnId: string | null
	hypervergeDedupeEnrolledAt: Date | null
	hypervergeDedupeUid: string | null
	identityReviewReason: string | null
}

function verifiedAtFromTxn(txn: typeof hypervergeTransactions.$inferSelect): Date {
	return txn.webhookReceivedAt ?? txn.sdkCallbackAt ?? txn.updatedAt ?? txn.createdAt
}

async function reconcileProfileRow(row: ProfileRow, table: "enp" | "client"): Promise<boolean> {
	if (row.identityStatus !== "failed") return false
	if (row.identityReviewReason) return false

	const gov = deriveGovernmentIdValidation({
		governmentIdValidUntil: row.governmentIdValidUntil,
		governmentIdExpiryNoticeDismissals: row.governmentIdExpiryNoticeDismissals ?? [],
		governmentIdExpiryNoticeSnoozeUntil: row.governmentIdExpiryNoticeSnoozeUntil,
	})
	if (gov.blocked) return false

	const [lastSuccess] = await db
		.select()
		.from(hypervergeTransactions)
		.where(
			and(
				eq(hypervergeTransactions.userId, row.userId),
				eq(hypervergeTransactions.status, "success")
			)
		)
		.orderBy(desc(hypervergeTransactions.createdAt))
		.limit(1)

	if (!lastSuccess) return false

	if (dedupeReviewDecisionFromTxnRaw(lastSuccess.rawResponseJson) === "rejected") return false
	// A success from before the identity lapsed (new-flow reset or expired ID) can't heal a newer failure.
	if (isKycTxnBeforeIdentityLapse(lastSuccess.createdAt, row.identityLastExpiredAt)) return false

	const verifiedAt = verifiedAtFromTxn(lastSuccess)

	const now = new Date()
	const patch = {
		identityStatus: "verified" as const,
		identityVerifiedAt: verifiedAt,
		latestHypervergeTxnId: lastSuccess.id,
		updatedAt: now,
	}

	if (table === "enp") {
		await db.update(enpProfiles).set(patch).where(eq(enpProfiles.userId, row.userId))
	} else {
		await db.update(clientProfiles).set(patch).where(eq(clientProfiles.userId, row.userId))
	}
	return true
}

/**
 * Heal profiles where a cancelled or failed re-verification attempt overwrote a still-valid KYC.
 */
export async function reconcileStaleIdentityFailure(userId: string): Promise<boolean> {
	const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
	if (enp) {
		return reconcileProfileRow(
			{
				userId,
				identityStatus: enp.identityStatus,
				identityVerifiedAt: enp.identityVerifiedAt,
				identityLastExpiredAt: enp.identityLastExpiredAt ?? null,
				governmentIdValidUntil: enp.governmentIdValidUntil,
				governmentIdExpiryNoticeDismissals: enp.governmentIdExpiryNoticeDismissals ?? [],
				governmentIdExpiryNoticeSnoozeUntil: enp.governmentIdExpiryNoticeSnoozeUntil,
				latestHypervergeTxnId: enp.latestHypervergeTxnId,
				hypervergeDedupeEnrolledAt: enp.hypervergeDedupeEnrolledAt ?? null,
				hypervergeDedupeUid: enp.hypervergeDedupeUid ?? null,
				identityReviewReason: enp.identityReviewReason ?? null,
			},
			"enp"
		)
	}

	const [client] = await db
		.select()
		.from(clientProfiles)
		.where(eq(clientProfiles.userId, userId))
		.limit(1)
	if (!client) return false

	return reconcileProfileRow(
		{
			userId,
			identityStatus: client.identityStatus,
			identityVerifiedAt: client.identityVerifiedAt,
			identityLastExpiredAt: client.identityLastExpiredAt ?? null,
			governmentIdValidUntil: client.governmentIdValidUntil,
			governmentIdExpiryNoticeDismissals: client.governmentIdExpiryNoticeDismissals ?? [],
			governmentIdExpiryNoticeSnoozeUntil: client.governmentIdExpiryNoticeSnoozeUntil,
			latestHypervergeTxnId: client.latestHypervergeTxnId,
			hypervergeDedupeEnrolledAt: client.hypervergeDedupeEnrolledAt ?? null,
			hypervergeDedupeUid: client.hypervergeDedupeUid ?? null,
			identityReviewReason: client.identityReviewReason ?? null,
		},
		"client"
	)
}
