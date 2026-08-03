import type { Logger } from "@nestjs/common"

import { syncTlpePayment } from "./tlpe-sync"
import { tlpeSyncThrottle } from "./tlpe-sync-throttle"
import { resolveTlpeSyncTransactionIds } from "./tlpe-sync-transaction-ids"

export interface TlpeIntentSyncInput {
	intentId: string
	externalId?: string | null
	metadata?: unknown
	transactionIdHint?: string | null
	log: Logger
	logLabel: string
	/** Skip per-intent cooldown (e.g. immediately after AltPayNet redirect). */
	force?: boolean
}

const inflightSyncByIntent = new Map<
	string,
	Promise<{ paid: true; transactionId: string } | null>
>()

async function runTlpeIntentSync(
	input: TlpeIntentSyncInput
): Promise<{ paid: true; transactionId: string } | null> {
	if (!input.force && !tlpeSyncThrottle.canSync(input.intentId)) return null

	const transactionIds = resolveTlpeSyncTransactionIds({
		externalId: input.externalId,
		intentId: input.intentId,
		metadata: input.metadata,
		transactionIdHint: input.transactionIdHint,
	})
	if (!transactionIds.length) {
		input.log.warn(
			`${input.logLabel} for intent ${input.intentId}: no TLPE gateway transaction id to sync`
		)
		return null
	}

	for (const transactionId of transactionIds) {
		try {
			const remote = await syncTlpePayment(transactionId, {
				/** Report catches paid cards when /sync still returns OK.01.00 (waiting). */
				useReportFallback: true,
			})
			if (!remote.paid) {
				/** OK.01.00 = still at checkout — expected until the customer finishes paying. */
				const waiting = remote.statusCode === "OK.01.00" || remote.statusCode === "OK.00.10"
				if (!waiting) {
					input.log.warn(
						`${input.logLabel} for intent ${input.intentId} (${transactionId}): unpaid status=${remote.statusCode || "empty"} ${remote.statusMessage || ""}`.trim()
					)
				}
				// Keep polling while checkout is in-flight; only backoff on transport/API errors.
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

/** Poll TLPE /sync for a payment intent, with per-intent throttling. */
export async function trySyncPaymentIntentFromTlpe(
	input: TlpeIntentSyncInput
): Promise<{ paid: true; transactionId: string } | null> {
	const inflight = inflightSyncByIntent.get(input.intentId)
	if (inflight) return inflight

	const work = runTlpeIntentSync(input).finally(() => {
		if (inflightSyncByIntent.get(input.intentId) === work) {
			inflightSyncByIntent.delete(input.intentId)
		}
	})
	inflightSyncByIntent.set(input.intentId, work)
	return work
}
