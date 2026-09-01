import { ORPCError } from "@orpc/server"
import { and, count, eq } from "drizzle-orm"

import { clientTokenLedger, enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/** Document id for first-time ENP Qredit purchase acknowledgement. */
export const TOKEN_PURCHASE_SUPPLEMENT_DOCUMENT_ID = "qlegal_supplement"

export async function enpHasCompletedTokenPurchase(userId: string): Promise<boolean> {
	const [row] = await db
		.select({ total: count() })
		.from(clientTokenLedger)
		.where(and(eq(clientTokenLedger.userId, userId), eq(clientTokenLedger.entryType, "purchase")))
		.limit(1)
	return (row?.total ?? 0) > 0
}

/** True when an independent ENP must acknowledge the supplement before their first purchase. */
export async function enpRequiresTokenPurchaseSupplementAcknowledgement(
	userId: string
): Promise<boolean> {
	const [enp] = await db
		.select({
			acknowledgedAt: enpProfiles.tokenPurchaseSupplementAcknowledgedAt,
		})
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, userId))
		.limit(1)
	if (!enp) return false
	if (enp.acknowledgedAt) return false
	return !(await enpHasCompletedTokenPurchase(userId))
}

export async function assertAndRecordTokenPurchaseSupplementAcknowledgement(
	userId: string,
	acknowledgedSupplement: boolean | undefined
): Promise<void> {
	const requiresAck = await enpRequiresTokenPurchaseSupplementAcknowledgement(userId)
	if (!requiresAck) return

	if (acknowledgedSupplement !== true) {
		throw new ORPCError("BAD_REQUEST", {
			message:
				"Read and acknowledge the QLegal Supplement before your first Qredit purchase.",
		})
	}

	const now = new Date()
	await db
		.update(enpProfiles)
		.set({ tokenPurchaseSupplementAcknowledgedAt: now, updatedAt: now })
		.where(eq(enpProfiles.userId, userId))
}
