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
	 * cooldown after a completed attempt so bursts cannot stampede TLPE.
	 */
	force?: boolean
}

export type TlpeIntentSyncResult =
	| {
			paid: true
			transactionId: string
			merchantReferenceId: string | null
			amountPhp: number | null
	  }
	| { paid: false; terminal: true; statusCode: string; statusMessage: string }

const inflightSyncByIntent = new Map<string, Promise<TlpeIntentSyncResult | null>>()

/** Default soft wait for background / throttled polls. */
const TLPE_INTENT_SYNC_TIMEOUT_MS = 8_000
/**
 * Forced return syncs run /sync + /report (up to ~20s each). Wait long enough that
 * the HTTP caller usually receives the paid result instead of a soft null.
 */
const TLPE_INTENT_FORCE_SYNC_TIMEOUT_MS = 25_000
/** After a waiting (OK.01.00) response on force, retry sooner than the default 20s. */
const TLPE_WAITING_FORCE_COOLDOWN_MS = 4_000

function awaitWithSoftTimeout(
	work: Promise<TlpeIntentSyncResult | null>,
	timeoutMs: number,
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
		}, timeoutMs)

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
				 * /report catches paid cards when /sync still returns OK.01.00.
				 * Only on explicit force (AltPayNet return) to keep background polls fast.
				 */
				useReportFallback: Boolean(input.force),
			})
			if (!remote.paid) {
				const waiting = isTlpePaymentWaiting(remote.statusCode)
				if (waiting && input.force) {
					tlpeSyncThrottle.recordAttempt(input.intentId, undefined, {
						cooldownMs: TLPE_WAITING_FORCE_COOLDOWN_MS,
					})
				} else {
					tlpeSyncThrottle.recordAttempt(input.intentId)
				}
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
				if (!waiting) {
					input.log.warn(
						`${input.logLabel} for intent ${input.intentId} (${transactionId}): unpaid status=${remote.statusCode || "empty"} ${remote.statusMessage || ""}`.trim()
					)
				}
				return null
			}
			tlpeSyncThrottle.clear(input.intentId)
			return {
				paid: true,
				transactionId: remote.transactionId,
				merchantReferenceId: remote.merchantReferenceId,
				amountPhp: remote.amountPhp,
			}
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
	const softTimeoutMs = input.force
		? TLPE_INTENT_FORCE_SYNC_TIMEOUT_MS
		: TLPE_INTENT_SYNC_TIMEOUT_MS

	const existing = inflightSyncByIntent.get(input.intentId)
	if (existing) {
		/** Join in-flight work; no timeout log spam from joiners. */
		return awaitWithSoftTimeout(existing, softTimeoutMs)
	}

	/**
	 * Register the slot synchronously before any await so concurrent polls share one TLPE call.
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

	return awaitWithSoftTimeout(work, softTimeoutMs, {
		onTimeout: () => {
			/**
			 * Do NOT recordAttempt here — the underlying sync may still complete and mark paid.
			 * Recording cooldown on soft timeout was blocking retries for 20s after card success.
			 */
			if (input.force) {
				input.log.warn(
					`${input.logLabel} for intent ${input.intentId}: TLPE sync timed out after ${softTimeoutMs}ms`
				)
			}
		},
	})
}
