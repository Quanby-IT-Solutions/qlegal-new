import { and, eq } from "drizzle-orm"

import { clientProfiles, enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { loadKycProfilePair, persistKycIdentityPatch } from "./displayed-kyc-identity"
import { isFirstIdentityVerification } from "./kyc-name-review"

export type PromoteIdentityAfterDedupeResult = {
	promoted: boolean
	/** True only when this success is the account's first verification. */
	firstVerification: boolean
}

/**
 * Finish a successful KYC once dedupe cleared it: `pending` → `verified`, but only while the
 * profile still points at this transaction (a newer attempt or a duplicate block wins).
 */
export async function promoteIdentityAfterDedupe(
	userId: string,
	txnId: string,
	now = new Date()
): Promise<PromoteIdentityAfterDedupeResult> {
	const notPromoted: PromoteIdentityAfterDedupeResult = {
		promoted: false,
		firstVerification: false,
	}
	const { enp, client, target } = await loadKycProfilePair(userId)
	if (!target) return notPromoted
	const firstVerification = isFirstIdentityVerification(target.row)

	const set = {
		identityStatus: "verified" as const,
		identityVerifiedAt: now,
		identityLastExpiredAt: null,
		identityReverifyReason: null,
		identityReviewReason: null,
		identityReviewMatchedUid: null,
		updatedAt: now,
	}
	const rows =
		target.kind === "enp"
			? await db
					.update(enpProfiles)
					.set(set)
					.where(
						and(
							eq(enpProfiles.userId, userId),
							eq(enpProfiles.latestHypervergeTxnId, txnId),
							eq(enpProfiles.identityStatus, "pending")
						)
					)
					.returning({ userId: enpProfiles.userId })
			: await db
					.update(clientProfiles)
					.set(set)
					.where(
						and(
							eq(clientProfiles.userId, userId),
							eq(clientProfiles.latestHypervergeTxnId, txnId),
							eq(clientProfiles.identityStatus, "pending")
						)
					)
					.returning({ userId: clientProfiles.userId })
	if (rows.length === 0) return notPromoted

	const sibling = target.kind === "enp" ? client : enp
	if (sibling?.latestHypervergeTxnId === txnId && sibling.identityStatus === "pending") {
		await persistKycIdentityPatch(target.kind === "enp" ? "client" : "enp", userId, set)
	}
	return { promoted: true, firstVerification }
}
