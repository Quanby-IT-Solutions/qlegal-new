import { eq } from "drizzle-orm"

import { hypervergeTransactions } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

function asRawRecord(raw: unknown): Record<string, unknown> {
	if (raw && typeof raw === "object" && !Array.isArray(raw)) {
		return raw as Record<string, unknown>
	}
	return {}
}

/** True when reconcile/artifacts already decided HyperVerge has no record for this ID. */
export function isHypervergeTxnPermanentlySkipped(raw: unknown): boolean {
	const record = asRawRecord(raw)
	return (
		record.lastReconcileSkip === "transaction_not_found" ||
		record.kycArtifactsUnavailable === "transaction_not_found"
	)
}

export async function isHypervergeTxnPermanentlySkippedByHvId(
	hvTransactionId: string
): Promise<boolean> {
	const [txn] = await db
		.select({ rawResponseJson: hypervergeTransactions.rawResponseJson })
		.from(hypervergeTransactions)
		.where(eq(hypervergeTransactions.hvTransactionId, hvTransactionId))
		.limit(1)
	if (!txn) return false
	return isHypervergeTxnPermanentlySkipped(txn.rawResponseJson)
}

/**
 * Permanently stop Logs polls for a HyperVerge ID that does not exist in their dashboard.
 * Merges onto the latest raw_response_json so concurrent ops marks are preserved.
 */
export async function markHypervergeTxnNotFound(hvTransactionId: string): Promise<boolean> {
	const [txn] = await db
		.select({
			id: hypervergeTransactions.id,
			rawResponseJson: hypervergeTransactions.rawResponseJson,
		})
		.from(hypervergeTransactions)
		.where(eq(hypervergeTransactions.hvTransactionId, hvTransactionId))
		.limit(1)

	if (!txn) return false

	const now = new Date()
	const prior = asRawRecord(txn.rawResponseJson)
	await db
		.update(hypervergeTransactions)
		.set({
			rawResponseJson: {
				...prior,
				lastReconcileSkip: "transaction_not_found",
				lastReconcileSkipAt: now.toISOString(),
				kycArtifactsUnavailable: "transaction_not_found",
				kycArtifactsUnavailableAt: now.toISOString(),
			},
			updatedAt: now,
		})
		.where(eq(hypervergeTransactions.id, txn.id))

	return true
}
