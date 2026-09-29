import { and, eq } from "drizzle-orm"

import { clientProfiles, enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/**
 * Finish a successful KYC once dedupe cleared it: `pending` → `verified`, but only while the
 * profile still points at this transaction (a newer attempt or a duplicate block wins).
 */
export async function promoteIdentityAfterDedupe(
	userId: string,
	txnId: string,
	now = new Date()
): Promise<boolean> {
	const set = {
		identityStatus: "verified" as const,
		identityVerifiedAt: now,
		identityLastExpiredAt: null,
		identityReverifyReason: null,
		identityReviewReason: null,
		identityReviewMatchedUid: null,
		updatedAt: now,
	}
	const [enp] = await db
		.select({ userId: enpProfiles.userId })
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, userId))
		.limit(1)
	if (enp) {
		const rows = await db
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
		return rows.length > 0
	}
	const rows = await db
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
	return rows.length > 0
}
