import type { Logger } from "@nestjs/common"

import { syncTlpePayment } from "./tlpe-sync"
import { tlpeSyncThrottle } from "./tlpe-sync-throttle"
import { resolveTlpeSyncTransactionIds } from "./tlpe-sync-transaction-ids"

export interface TlpeIntentSyncInput {
	intentId: string
	externalId?: string | null
	metadata?: unknown
	log: Logger
	logLabel: string
	/** Skip per-intent cooldown (e.g. immediately after AltPayNet redirect). */
	force?: boolean
}

/** Poll TLPE /sync for a payment intent, with per-intent throttling. */
export async function trySyncPaymentIntentFromTlpe(
	input: TlpeIntentSyncInput
): Promise<{ paid: true; transactionId: string } | null> {
	if (!input.force && !tlpeSyncThrottle.canSync(input.intentId)) return null

	const transactionIds = resolveTlpeSyncTransactionIds({
		externalId: input.externalId,
		intentId: input.intentId,
		metadata: input.metadata,
	})
	if (!transactionIds.length) return null

	for (const transactionId of transactionIds) {
		try {
			const remote = await syncTlpePayment(transactionId)
			if (!remote.paid) {
				tlpeSyncThrottle.recordAttempt(input.intentId)
				return null
			}
			tlpeSyncThrottle.clear(input.intentId)
			return { paid: true, transactionId: remote.transactionId }
		} catch (e) {
			tlpeSyncThrottle.recordAttempt(input.intentId, e)
			const msg = e instanceof Error ? e.message : String(e)
			if (!msg.includes("429")) {
				input.log.warn(`${input.logLabel} for intent ${input.intentId} (${transactionId}): ${msg}`)
			}
			return null
		}
	}

	return null
}
