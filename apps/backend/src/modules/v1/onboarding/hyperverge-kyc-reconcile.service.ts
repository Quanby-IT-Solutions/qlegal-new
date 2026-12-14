import { Injectable, Logger } from "@nestjs/common"
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm"

import { clientProfiles, enpProfiles, hypervergeTransactions } from "@repo/db/schema"

import { sleepMs } from "@/services/hyperverge/hyperverge-kyc-logs-retry"
import {
	HypervergeKycLogsService,
	HypervergeRateLimitError,
	HypervergeTransactionNotFoundError,
} from "@/services/hyperverge/hyperverge-kyc-logs.service"
import {
	isLivenessWorkflowKind,
	workflowKindFromTxnRaw,
} from "@/services/hyperverge/hyperverge-workflow"
import { db } from "@/common/database/database.client"

import {
	isUndecidedHypervergeStatus,
	mapHypervergeStatusToDbStatus,
} from "./hyperverge-status-mapping"
import { HypervergeWebhookService } from "./hyperverge-webhook.service"
import { extractHypervergeApplicationStatus } from "./lib/extract-hyperverge-application-status"

/** Keep batches small — each row can hit /v1/output (+ link-kyc on first lookup). */
const BATCH_SIZE = 10
/** Pace HV Logs API calls to stay under their rate limit. */
const REQUEST_GAP_MS = 400
const STARTED_MIN_AGE_MS = 15 * 60_000
const UNVERIFIED_IDENTITY = ["pending", "unverified", "failed"] as const

/** Do not re-query HV for IDs it already said do not exist (or prior not-found / soft-fail). */
const EXCLUDE_NOT_FOUND = sql`
	coalesce(${hypervergeTransactions.rawResponseJson}->>'lastReconcileSkip', '') <> 'transaction_not_found'
	AND coalesce(${hypervergeTransactions.rawResponseJson}->>'lastReconcileSkip', '') <> 'missing_application_status'
	AND NOT (
		coalesce(${hypervergeTransactions.rawResponseJson}->>'lastReconcileSkip', '') = 'error'
		AND coalesce(${hypervergeTransactions.rawResponseJson}->>'lastReconcileError', '') ~* 'transaction[[:space:]]*id[[:space:]]*not[[:space:]]*found'
	)
`

/**
 * Webhooks are the primary signal; polling is a backstop for missed ones. Pending rows are
 * re-checked 15m, 1h, 6h, then daily after the previous attempt, and dropped after 14 days.
 */
const PENDING_POLL_INTERVALS = ["15 minutes", "1 hour", "6 hours"] as const
const PENDING_POLL_DAILY = "1 day"
const PENDING_POLL_MAX_AGE_MS = 14 * 24 * 60 * 60_000

/** `created_at` / `sdk_callback_at` are naive UTC `timestamp` columns; compare everything as naive UTC. */
function naiveUtc(iso: unknown) {
	return sql`((${iso})::timestamptz AT TIME ZONE 'UTC')`
}

export function pendingPollDue(now: Date) {
	const raw = hypervergeTransactions.rawResponseJson
	const nowTs = naiveUtc(now.toISOString())
	const lastAttempt = sql`coalesce(${naiveUtc(sql`nullif(${raw}->>'lastReconcileAttemptAt', '')`)}, ${hypervergeTransactions.sdkCallbackAt}, ${hypervergeTransactions.createdAt})`
	const polls = sql`coalesce(nullif(${raw}->>'pendingReconcilePolls', '')::int, 0)`
	return sql`(
		${hypervergeTransactions.createdAt} > ${naiveUtc(new Date(now.getTime() - PENDING_POLL_MAX_AGE_MS).toISOString())}
		AND ${lastAttempt} <= ${nowTs} - (CASE ${polls}
			WHEN 0 THEN ${PENDING_POLL_INTERVALS[0]}::interval
			WHEN 1 THEN ${PENDING_POLL_INTERVALS[1]}::interval
			WHEN 2 THEN ${PENDING_POLL_INTERVALS[2]}::interval
			ELSE ${PENDING_POLL_DAILY}::interval
		END)
	)`
}

function pendingReconcilePolls(raw: unknown): number {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return 0
	const n = Number((raw as Record<string, unknown>).pendingReconcilePolls)
	return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

function permanentNotFoundSkip(now: Date, lastReconcileError: string): Record<string, unknown> {
	return {
		lastReconcileSkip: "transaction_not_found",
		lastReconcileSkipAt: now.toISOString(),
		kycArtifactsUnavailable: "transaction_not_found",
		kycArtifactsUnavailableAt: now.toISOString(),
		lastReconcileError,
	}
}

type HypervergeTxn = typeof hypervergeTransactions.$inferSelect

function hypervergeDecisionPayload(transactionId: string, hyperStatus: string, source: unknown) {
	const base = { transactionId, applicationStatus: hyperStatus, status: hyperStatus }
	if (!source || typeof source !== "object" || Array.isArray(source)) return base
	return { ...(source as Record<string, unknown>), ...base }
}

export type HypervergeKycReconcileResult = {
	scanned: number
	applied: number
	skipped: number
	failed: number
	abortedForRateLimit?: boolean
}

@Injectable()
export class HypervergeKycReconcileService {
	private readonly log = new Logger(HypervergeKycReconcileService.name)

	constructor(
		private readonly kycLogs: HypervergeKycLogsService,
		private readonly webhook: HypervergeWebhookService
	) {}

	async reconcileStuckTransactions(now = new Date()): Promise<HypervergeKycReconcileResult> {
		const startedCutoff = new Date(now.getTime() - STARTED_MIN_AGE_MS)

		// needs_review rows are owned by the auto-sync claim. This pass still catches started and success.
		const unverifiedSuccess = await this.selectSuccessWithUnverifiedIdentity(now, BATCH_SIZE)
		const remaining = BATCH_SIZE - unverifiedSuccess.length
		const started =
			remaining > 0 ? await this.selectStuckStarted(now, startedCutoff, remaining) : []

		const seen = new Set<string>()
		const rows: HypervergeTxn[] = []
		for (const txn of [...unverifiedSuccess, ...started]) {
			if (seen.has(txn.id)) continue
			seen.add(txn.id)
			rows.push(txn)
		}

		const result: HypervergeKycReconcileResult = {
			scanned: rows.length,
			applied: 0,
			skipped: 0,
			failed: 0,
		}

		let rateLimited = false
		let pacedCalls = 0

		for (const txn of rows) {
			if (rateLimited) break

			const transactionId = txn.hvTransactionId?.trim()
			if (!transactionId) {
				result.skipped += 1
				await this.touchAttempt(txn, now, { lastReconcileSkip: "missing_transaction_id" })
				continue
			}
			if (isLivenessWorkflowKind(workflowKindFromTxnRaw(txn.rawResponseJson))) {
				result.skipped += 1
				await this.touchAttempt(txn, now, { lastReconcileSkip: "liveness" })
				continue
			}

			try {
				if (pacedCalls > 0) await sleepMs(REQUEST_GAP_MS)
				pacedCalls += 1
				const resolved = await this.resolveHyperOutcome(txn, transactionId)
				const hyperStatus = resolved?.status ?? null
				if (!hyperStatus || !resolved) {
					result.skipped += 1
					await this.touchAttempt(
						txn,
						now,
						permanentNotFoundSkip(now, "missing_application_status")
					)
					continue
				}
				const dbStatus = mapHypervergeStatusToDbStatus(hyperStatus)
				const decisionPayload = hypervergeDecisionPayload(
					transactionId,
					hyperStatus,
					resolved.payload
				)
				if (dbStatus === "needs_review") {
					// Record it once so the row leaves the polled set. Auto-sync keeps checking the decision.
					await this.webhook.handleVerifiedJsonPayload(decisionPayload, {
						decisionSource: "reconcile",
						logsReady: true,
					})
					result.skipped += 1
					await this.touchAttempt(txn, now, { lastReconcileSkip: "awaiting_admin_review" })
					continue
				}
				if (isUndecidedHypervergeStatus(hyperStatus)) {
					result.skipped += 1
					await this.touchAttempt(txn, now, { lastReconcileSkip: "undecided" })
					continue
				}
				if (!txn.webhookReceivedAt || txn.status !== dbStatus) {
					this.log.warn(
						`HV_WEBHOOK_MISSING transactionId=${transactionId} localStatus=${txn.status} hvStatus=${hyperStatus}`
					)
				}

				const outcome = await this.webhook.handleVerifiedJsonPayload(decisionPayload, {
					decisionSource: "reconcile",
					logsReady: true,
				})
				if (outcome?.transactionNotFound) {
					result.skipped += 1
					await this.touchAttempt(txn, now, permanentNotFoundSkip(now, "transaction_not_found"))
					this.log.warn(
						`KYC reconcile skipped missing HyperVerge transaction ${transactionId} after success side effects`
					)
					continue
				}
				await this.touchAttempt(txn, now, {
					lastReconcileSkip: null,
					reconcileAppliedStatus: dbStatus,
					pendingReconcilePolls: pendingReconcilePolls(txn.rawResponseJson) + 1,
				})
				result.applied += 1
			} catch (error) {
				if (error instanceof HypervergeTransactionNotFoundError) {
					result.skipped += 1
					await this.touchAttempt(txn, now, permanentNotFoundSkip(now, "transaction_not_found"))
					this.log.warn(`KYC reconcile skipped missing HyperVerge transaction ${transactionId}`)
					continue
				}
				if (error instanceof HypervergeRateLimitError) {
					result.failed += 1
					rateLimited = true
					result.abortedForRateLimit = true
					await this.touchAttempt(txn, now, {
						lastReconcileSkip: "rate_limited",
						lastReconcileError: error.message,
					})
					this.log.warn(
						`KYC reconcile aborted after HyperVerge rate limit on ${transactionId}; remaining rows deferred`
					)
					break
				}
				result.failed += 1
				await this.touchAttempt(txn, now, {
					lastReconcileSkip: "error",
					lastReconcileError: error instanceof Error ? error.message : String(error),
				})
				this.log.warn(
					`KYC reconcile failed for ${transactionId}: ${error instanceof Error ? error.message : String(error)}`
				)
			}
		}

		if (result.applied > 0 || result.failed > 0 || result.abortedForRateLimit) {
			this.log.log(JSON.stringify({ event: "hyperverge_kyc_reconcile", ...result }))
		}

		return result
	}

	private async resolveHyperOutcome(
		txn: HypervergeTxn,
		transactionId: string
	): Promise<{ status: string; payload: unknown } | null> {
		const stored = extractHypervergeApplicationStatus(txn.rawResponseJson)
		if (stored && mapHypervergeStatusToDbStatus(stored) !== "needs_review") {
			return { status: stored, payload: txn.rawResponseJson }
		}
		const logs = await this.kycLogs.getKycLogs(transactionId, { fresh: true, recheckReview: true })
		const status = extractHypervergeApplicationStatus(logs)
		if (!status) return null
		return { status, payload: logs }
	}

	private selectStuckStarted(now: Date, cutoff: Date, limit: number): Promise<HypervergeTxn[]> {
		return db
			.select()
			.from(hypervergeTransactions)
			.where(
				and(
					isNull(hypervergeTransactions.deletedAt),
					isNotNull(hypervergeTransactions.hvTransactionId),
					eq(hypervergeTransactions.status, "started"),
					lt(hypervergeTransactions.updatedAt, cutoff),
					EXCLUDE_NOT_FOUND,
					pendingPollDue(now)
				)
			)
			.orderBy(asc(hypervergeTransactions.updatedAt))
			.limit(limit)
	}

	private async selectSuccessWithUnverifiedIdentity(
		now: Date,
		limit: number
	): Promise<HypervergeTxn[]> {
		if (limit <= 0) return Promise.resolve([])
		return db
			.select({
				id: hypervergeTransactions.id,
				userId: hypervergeTransactions.userId,
				hvTransactionId: hypervergeTransactions.hvTransactionId,
				status: hypervergeTransactions.status,
				rawResponseJson: hypervergeTransactions.rawResponseJson,
				sdkCallbackAt: hypervergeTransactions.sdkCallbackAt,
				webhookReceivedAt: hypervergeTransactions.webhookReceivedAt,
				selfieFileId: hypervergeTransactions.selfieFileId,
				idImageFileId: hypervergeTransactions.idImageFileId,
				idImageBackFileId: hypervergeTransactions.idImageBackFileId,
				ocrJson: hypervergeTransactions.ocrJson,
				kycArtifactsSyncedAt: hypervergeTransactions.kycArtifactsSyncedAt,
				hvResultsJson: hypervergeTransactions.hvResultsJson,
				hvResultsFetchedAt: hypervergeTransactions.hvResultsFetchedAt,
				decisionReason: hypervergeTransactions.decisionReason,
				decisionReasonSource: hypervergeTransactions.decisionReasonSource,
				decisionAt: hypervergeTransactions.decisionAt,
				autoSyncAttempts: hypervergeTransactions.autoSyncAttempts,
				autoSyncNextAt: hypervergeTransactions.autoSyncNextAt,
				autoSyncClaimedAt: hypervergeTransactions.autoSyncClaimedAt,
				kycUnderReviewNotifiedAt: hypervergeTransactions.kycUnderReviewNotifiedAt,
				kycDeclinedNotifiedAt: hypervergeTransactions.kycDeclinedNotifiedAt,
				createdAt: hypervergeTransactions.createdAt,
				updatedAt: hypervergeTransactions.updatedAt,
				deletedAt: hypervergeTransactions.deletedAt,
			})
			.from(hypervergeTransactions)
			.leftJoin(enpProfiles, eq(enpProfiles.userId, hypervergeTransactions.userId))
			.leftJoin(clientProfiles, eq(clientProfiles.userId, hypervergeTransactions.userId))
			.where(
				and(
					isNull(hypervergeTransactions.deletedAt),
					isNotNull(hypervergeTransactions.hvTransactionId),
					eq(hypervergeTransactions.status, "success"),
					EXCLUDE_NOT_FOUND,
					// Missed webhook, or dedupe deferred by a rate limit: retry with backoff. A blocked
					// duplicate stays blocked.
					sql`coalesce(${hypervergeTransactions.rawResponseJson}->'dedupeReview'->>'status', '') <> 'rejected'`,
					pendingPollDue(now),
					// A success from before the identity last lapsed is not a missed webhook.
					or(
						and(
							eq(enpProfiles.latestHypervergeTxnId, hypervergeTransactions.id),
							inArray(enpProfiles.identityStatus, [...UNVERIFIED_IDENTITY]),
							or(
								isNull(enpProfiles.identityLastExpiredAt),
								gt(hypervergeTransactions.createdAt, enpProfiles.identityLastExpiredAt)
							)
						),
						and(
							eq(clientProfiles.latestHypervergeTxnId, hypervergeTransactions.id),
							inArray(clientProfiles.identityStatus, [...UNVERIFIED_IDENTITY]),
							or(
								isNull(clientProfiles.identityLastExpiredAt),
								gt(hypervergeTransactions.createdAt, clientProfiles.identityLastExpiredAt)
							)
						)
					)
				)
			)
			.orderBy(desc(hypervergeTransactions.updatedAt))
			.limit(limit)
	}

	private async touchAttempt(
		txn: HypervergeTxn,
		now: Date,
		extra: Record<string, unknown>
	): Promise<void> {
		const [fresh] = await db
			.select({ rawResponseJson: hypervergeTransactions.rawResponseJson })
			.from(hypervergeTransactions)
			.where(eq(hypervergeTransactions.id, txn.id))
			.limit(1)
		const priorRaw = fresh?.rawResponseJson ?? txn.rawResponseJson
		const prior =
			priorRaw && typeof priorRaw === "object" && !Array.isArray(priorRaw)
				? (priorRaw as Record<string, unknown>)
				: {}
		// Never let a concurrent reconcile overwrite an ops/permanent not-found mark.
		const patch =
			prior.lastReconcileSkip === "transaction_not_found" &&
			extra.lastReconcileSkip !== "transaction_not_found"
				? { lastReconcileAttemptAt: now.toISOString() }
				: { lastReconcileAttemptAt: now.toISOString(), ...extra }
		await db
			.update(hypervergeTransactions)
			.set({
				rawResponseJson: {
					...prior,
					...patch,
				},
				updatedAt: now,
			})
			.where(eq(hypervergeTransactions.id, txn.id))
	}
}
