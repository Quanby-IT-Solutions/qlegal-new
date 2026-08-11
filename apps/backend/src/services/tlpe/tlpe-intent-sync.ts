import type { Logger } from "@nestjs/common"

import { isTlpePaymentTerminalFailure, isTlpePaymentWaiting } from "./tlpe-status"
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
	/**
	 * Prefer an immediate sync (e.g. right after AltPayNet return). Still respects
	 * cooldown after a recent attempt/timeout so bursts cannot stampede TLPE.
	 */
	force?: boolean
}

export type TlpeIntentSyncResult =
	| { paid: true; transactionId: string }
	| { paid: false; terminal: true; statusCode: string; statusMessage: string }

const inflightSyncByIntent = new Map<string, Promise<TlpeIntentSyncResult | null>>()

/** Cap how long callers wait on TLPE; underlying work may continue under the inflight lock. */
const TLPE_INTENT_SYNC_TIMEOUT_MS = 8_000

function awaitWithSoftTimeout(
	work: Promise<TlpeIntentSyncResult | null>,
	opts?: {
		onTimeout?: () => void
	}
): Promise<TlpeIntentSyncResult | null> {
	return new Promise(resolve => {
		let settled = false
		const timer = setTimeout(() => {
			if (settled) return
			settled = true
			opts?.onTimeout?.()
			resolve(null)
		}, TLPE_INTENT_SYNC_TIMEOUT_MS)

		work.then(
			value => {
				if (settled) return
				settled = true
				clearTimeout(timer)
				resolve(value)
			},
			() => {
				if (settled) return
				settled = true
				clearTimeout(timer)
				resolve(null)
			}
		)
	})
}

async function runTlpeIntentSync(input: TlpeIntentSyncInput): Promise<TlpeIntentSyncResult | null> {
	if (!tlpeSyncThrottle.canSync(input.intentId)) return null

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
		tlpeSyncThrottle.recordAttempt(input.intentId)
		return null
	}

	for (const transactionId of transactionIds) {
		try {
			const remote = await syncTlpePayment(transactionId, {
				/**
				 * /report doubles latency. Use it only on explicit force (AltPayNet return)
				 * when /sync alone often lags behind a completed card charge.
				 */
				useReportFallback: Boolean(input.force),
			})
			if (!remote.paid) {
				tlpeSyncThrottle.recordAttempt(input.intentId)
				if (isTlpePaymentTerminalFailure(remote.statusCode, remote.statusMessage)) {
					input.log.warn(
						`${input.logLabel} for intent ${input.intentId} (${transactionId}): unpaid status=${remote.statusCode || "empty"} ${remote.statusMessage || ""}`.trim()
					)
					return {
						paid: false,
						terminal: true,
						statusCode: remote.statusCode || "",
						statusMessage: remote.statusMessage || "",
					}
				}
				/** OK.01.00 = still at checkout — expected until the customer finishes paying. */
				if (!isTlpePaymentWaiting(remote.statusCode)) {
					input.log.warn(
						`${input.logLabel} for intent ${input.intentId} (${transactionId}): unpaid status=${remote.statusCode || "empty"} ${remote.statusMessage || ""}`.trim()
					)
				}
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
): Promise<TlpeIntentSyncResult | null> {
	const existing = inflightSyncByIntent.get(input.intentId)
	if (existing) {
		/** Join in-flight work; no timeout log spam from joiners. */
		return awaitWithSoftTimeout(existing)
	}

	/**
	 * Register the slot synchronously before any await so concurrent polls share one TLPE call.
	 * `force` no longer clears cooldown — that was re-stampingedeing TLPE every return poll.
	 */
	let settle!: (value: TlpeIntentSyncResult | null) => void
	const work = new Promise<TlpeIntentSyncResult | null>(resolve => {
		settle = resolve
	})
	inflightSyncByIntent.set(input.intentId, work)

	void runTlpeIntentSync(input)
		.then(settle, () => settle(null))
		.finally(() => {
			if (inflightSyncByIntent.get(input.intentId) === work) {
				inflightSyncByIntent.delete(input.intentId)
			}
		})

	return awaitWithSoftTimeout(work, {
		onTimeout: () => {
			tlpeSyncThrottle.recordAttempt(input.intentId)
			/** Only warn on explicit force syncs — background polls would flood logs when TLPE is slow. */
			if (input.force) {
				input.log.warn(
					`${input.logLabel} for intent ${input.intentId}: TLPE sync timed out after ${TLPE_INTENT_SYNC_TIMEOUT_MS}ms`
				)
			}
		},
	})
}
