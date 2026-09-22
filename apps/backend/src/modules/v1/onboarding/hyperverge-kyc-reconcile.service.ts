import { Injectable, Logger } from "@nestjs/common"
import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm"

import { clientProfiles, enpProfiles, hypervergeTransactions } from "@repo/db/schema"

import { sleepMs } from "@/services/hyperverge/hyperverge-kyc-logs-retry"
import {
	HypervergeKycLogsService,
	HypervergeRateLimitError,
	HypervergeTransactionNotFoundError,
} from "@/services/hyperverge/hyperverge-kyc-logs.service"
import { workflowKindFromTxnRaw } from "@/services/hyperverge/hyperverge-workflow"
import { db } from "@/common/database/database.client"
import { FilesService } from "@/modules/v1/files/files.service"

import { mapHypervergeStatusToDbStatus } from "./hyperverge-status-mapping"
import { HypervergeWebhookService } from "./hyperverge-webhook.service"
import { extractHypervergeApplicationStatus } from "./lib/extract-hyperverge-application-status"
import { syncKycArtifactsFromHyperverge } from "./lib/sync-kyc-artifacts-from-hyperverge"

/** Keep batches small — each row can hit link-kyc + /v1/output (2 calls). */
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

function neverStartedOnHyperverge(txn: {
	status: string
	sdkCallbackAt: Date | null
	webhookReceivedAt: Date | null
}): boolean {
	return txn.status === "started" && !txn.sdkCallbackAt && !txn.webhookReceivedAt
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

export type HypervergeKycReconcileResult = {
	scanned: number
	applied: number
	skipped: number
	failed: number
	abortedForRateLimit?: boolean
}

export type HypervergeKycArtifactReconcileResult = {
	scanned: number
	synced: number
	failed: number
	abortedForRateLimit?: boolean
}

@Injectable()
export class HypervergeKycReconcileService {
	private readonly log = new Logger(HypervergeKycReconcileService.name)

	constructor(
		private readonly kycLogs: HypervergeKycLogsService,
		private readonly webhook: HypervergeWebhookService,
		private readonly files: FilesService
	) {}

	async reconcileStuckTransactions(now = new Date()): Promise<HypervergeKycReconcileResult> {
		const startedCutoff = new Date(now.getTime() - STARTED_MIN_AGE_MS)

		const needsReview = await this.selectNeedsReview(BATCH_SIZE)
		const unverifiedSuccess = await this.selectSuccessWithUnverifiedIdentity(
			BATCH_SIZE - Math.min(needsReview.length, BATCH_SIZE)
		)
		const remaining = BATCH_SIZE - needsReview.length - unverifiedSuccess.length
		const started = remaining > 0 ? await this.selectStuckStarted(startedCutoff, remaining) : []

		const seen = new Set<string>()
		const rows: HypervergeTxn[] = []
		for (const txn of [...needsReview, ...unverifiedSuccess, ...started]) {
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
			if (workflowKindFromTxnRaw(txn.rawResponseJson) === "liveness") {
				result.skipped += 1
				await this.touchAttempt(txn, now, { lastReconcileSkip: "liveness" })
				continue
			}
			// Local UUID minted before the SDK/webhook ever ran — HV has no Logs record.
			if (neverStartedOnHyperverge(txn)) {
				result.skipped += 1
				await this.touchAttempt(
					txn,
					now,
					permanentNotFoundSkip(now, "abandoned_before_hv_session")
				)
				this.log.warn(
					`KYC reconcile skipped abandoned HyperVerge transaction ${transactionId} (no SDK/webhook)`
				)
				continue
			}

			try {
				if (pacedCalls > 0) await sleepMs(REQUEST_GAP_MS)
				pacedCalls += 1
				const hyperStatus = await this.resolveHyperStatus(txn, transactionId)
				if (!hyperStatus) {
					result.skipped += 1
					await this.touchAttempt(
						txn,
						now,
						permanentNotFoundSkip(now, "missing_application_status")
					)
					continue
				}
				const dbStatus = mapHypervergeStatusToDbStatus(hyperStatus)
				if (dbStatus === "needs_review") {
					result.skipped += 1
					continue
				}

				const outcome = await this.webhook.handleVerifiedJsonPayload({
					transactionId,
					applicationStatus: hyperStatus,
					status: hyperStatus,
				})
				if (outcome?.transactionNotFound) {
					result.skipped += 1
					await this.touchAttempt(
						txn,
						now,
						permanentNotFoundSkip(now, "transaction_not_found")
					)
					this.log.warn(
						`KYC reconcile skipped missing HyperVerge transaction ${transactionId} after success side effects`
					)
					continue
				}
				result.applied += 1
			} catch (error) {
				if (error instanceof HypervergeTransactionNotFoundError) {
					result.skipped += 1
					await this.touchAttempt(
						txn,
						now,
						permanentNotFoundSkip(now, "transaction_not_found")
					)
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

		if (rateLimited) {
			return result
		}

		const artifactResult = await this.reconcileMissingKycArtifacts(now)
		if (
			artifactResult.synced > 0 ||
			artifactResult.failed > 0 ||
			artifactResult.abortedForRateLimit
		) {
			this.log.log(
				JSON.stringify({ event: "hyperverge_kyc_artifact_reconcile", ...artifactResult })
			)
		}
		if (artifactResult.abortedForRateLimit) {
			result.abortedForRateLimit = true
		}

		return result
	}

	async reconcileMissingKycArtifacts(
		_now = new Date()
	): Promise<HypervergeKycArtifactReconcileResult> {
		const rows = await this.selectSuccessMissingArtifacts(BATCH_SIZE)
		const result: HypervergeKycArtifactReconcileResult = {
			scanned: rows.length,
			synced: 0,
			failed: 0,
		}

		let pacedCalls = 0
		for (const txn of rows) {
			const transactionId = txn.hvTransactionId?.trim()
			if (!transactionId) continue
			if (workflowKindFromTxnRaw(txn.rawResponseJson) === "liveness") continue

			try {
				if (pacedCalls > 0) await sleepMs(REQUEST_GAP_MS)
				pacedCalls += 1
				const out = await syncKycArtifactsFromHyperverge(
					{ kycLogs: this.kycLogs, files: this.files },
					{ txnId: txn.id, userId: txn.userId, hvTransactionId: transactionId }
				)
				if (out.synced) result.synced += 1
			} catch (error) {
				if (error instanceof HypervergeRateLimitError) {
					result.failed += 1
					result.abortedForRateLimit = true
					this.log.warn(
						`KYC artifact reconcile aborted after HyperVerge rate limit on ${transactionId}`
					)
					break
				}
				result.failed += 1
				this.log.warn(
					`KYC artifact reconcile failed for ${transactionId}: ${error instanceof Error ? error.message : String(error)}`
				)
			}
		}

		return result
	}

	private async resolveHyperStatus(
		txn: HypervergeTxn,
		transactionId: string
	): Promise<string | null> {
		const stored = extractHypervergeApplicationStatus(txn.rawResponseJson)
		if (stored && mapHypervergeStatusToDbStatus(stored) !== "needs_review") {
			return stored
		}
		const logs = await this.kycLogs.getKycLogs(transactionId)
		return extractHypervergeApplicationStatus(logs)
	}

	private selectNeedsReview(limit: number): Promise<HypervergeTxn[]> {
		if (limit <= 0) return Promise.resolve([])
		return db
			.select()
			.from(hypervergeTransactions)
			.where(
				and(
					isNull(hypervergeTransactions.deletedAt),
					isNotNull(hypervergeTransactions.hvTransactionId),
					eq(hypervergeTransactions.status, "needs_review"),
					EXCLUDE_NOT_FOUND
				)
			)
			.orderBy(asc(hypervergeTransactions.updatedAt))
			.limit(limit)
	}

	private selectStuckStarted(cutoff: Date, limit: number): Promise<HypervergeTxn[]> {
		return db
			.select()
			.from(hypervergeTransactions)
			.where(
				and(
					isNull(hypervergeTransactions.deletedAt),
					isNotNull(hypervergeTransactions.hvTransactionId),
					eq(hypervergeTransactions.status, "started"),
					lt(hypervergeTransactions.updatedAt, cutoff),
					EXCLUDE_NOT_FOUND
				)
			)
			.orderBy(asc(hypervergeTransactions.updatedAt))
			.limit(limit)
	}

	private async selectSuccessWithUnverifiedIdentity(limit: number): Promise<HypervergeTxn[]> {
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
					or(
						inArray(enpProfiles.identityStatus, [...UNVERIFIED_IDENTITY]),
						inArray(clientProfiles.identityStatus, [...UNVERIFIED_IDENTITY])
					)
				)
			)
			.orderBy(desc(hypervergeTransactions.updatedAt))
			.limit(limit)
	}

	private selectSuccessMissingArtifacts(limit: number): Promise<HypervergeTxn[]> {
		if (limit <= 0) return Promise.resolve([])
		return db
			.select()
			.from(hypervergeTransactions)
			.where(
				and(
					isNull(hypervergeTransactions.deletedAt),
					isNotNull(hypervergeTransactions.hvTransactionId),
					eq(hypervergeTransactions.status, "success"),
					or(isNull(hypervergeTransactions.idImageFileId), isNull(hypervergeTransactions.ocrJson)),
					sql`coalesce(${hypervergeTransactions.rawResponseJson}->>'kycArtifactsUnavailable', '') = ''`,
					EXCLUDE_NOT_FOUND
				)
			)
			.orderBy(asc(hypervergeTransactions.updatedAt))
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
