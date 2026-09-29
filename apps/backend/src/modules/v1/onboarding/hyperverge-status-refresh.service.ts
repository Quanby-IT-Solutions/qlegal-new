import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, eq, isNull, sql } from "drizzle-orm"

import { clientProfiles, enpProfiles, hypervergeTransactions } from "@repo/db/schema"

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
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"

import { mapHypervergeStatusToDbStatus } from "./hyperverge-status-mapping"
import { HypervergeWebhookService } from "./hyperverge-webhook.service"
import {
	dedupeReviewDecisionFromTxnRaw,
	earlyDedupeStatusFromTxnRaw,
} from "./lib/apply-dedupe-outcome-from-kyc"
import { extractHypervergeApplicationStatus } from "./lib/extract-hyperverge-application-status"
import {
	HYPERVERGE_REFRESH_GLOBAL_KEY,
	HYPERVERGE_REFRESH_GLOBAL_WINDOW_MS,
	HYPERVERGE_REFRESH_KICK_WINDOW_MS,
	hypervergeRefreshKickKey,
	hypervergeRefreshMaxRpm,
	hypervergeRefreshTxnIntervalMs,
	hypervergeRefreshTxnKey,
} from "./lib/hyperverge-refresh-limits"
import { isHypervergeTxnPermanentlySkipped } from "./lib/hyperverge-txn-not-found"

export type HypervergeRefreshResult = "updated" | "unchanged" | "throttled" | "none"

type ThrottleReason = "txn" | "global" | "kick"

const THROTTLED_MESSAGE = "HyperVerge status refresh throttled"
/** One Logs read per tick; the tick interval is the retry schedule. */
const EARLY_DEDUPE_REFRESH_RETRY_DELAYS_MS = [0] as const

@Injectable()
export class HypervergeStatusRefreshService {
	private readonly log = new Logger(HypervergeStatusRefreshService.name)

	constructor(
		private readonly kycLogs: HypervergeKycLogsService,
		private readonly webhook: HypervergeWebhookService,
		private readonly rateLimit: SlidingWindowRateLimitService
	) {}

	/**
	 * Backup for a late or missed webhook while the user watches an "In progress" identity. Every
	 * call is throttled per transaction and globally so it never starves webhook-driven Logs work.
	 */
	async refreshPendingHypervergeStatus(
		userId: string,
		now = new Date()
	): Promise<{ result: HypervergeRefreshResult }> {
		const txnId = await this.pendingTxnIdForUser(userId)
		if (!txnId) return { result: "none" }

		const [txn] = await db
			.select()
			.from(hypervergeTransactions)
			.where(and(eq(hypervergeTransactions.id, txnId), isNull(hypervergeTransactions.deletedAt)))
			.limit(1)
		const transactionId = txn?.hvTransactionId?.trim()
		if (
			!txn ||
			!transactionId ||
			isLivenessWorkflowKind(workflowKindFromTxnRaw(txn.rawResponseJson)) ||
			isHypervergeTxnPermanentlySkipped(txn.rawResponseJson) ||
			dedupeReviewDecisionFromTxnRaw(txn.rawResponseJson) === "rejected"
		) {
			return { result: "none" }
		}
		if (txn.status !== "needs_review" && txn.status !== "success") {
			return { result: "none" }
		}

		const isKick = txn.status === "success"
		if (
			isKick &&
			txn.webhookReceivedAt &&
			now.getTime() - txn.webhookReceivedAt.getTime() < HYPERVERGE_REFRESH_KICK_WINDOW_MS
		) {
			return this.throttled(transactionId, "kick")
		}

		if (
			!(await this.allow(
				hypervergeRefreshTxnKey(txn.id),
				1,
				hypervergeRefreshTxnIntervalMs(txn, now)
			))
		) {
			return this.throttled(transactionId, "txn")
		}
		if (
			isKick &&
			!(await this.allow(hypervergeRefreshKickKey(txn.id), 1, HYPERVERGE_REFRESH_KICK_WINDOW_MS))
		) {
			return this.throttled(transactionId, "kick")
		}
		if (
			!(await this.allow(
				HYPERVERGE_REFRESH_GLOBAL_KEY,
				hypervergeRefreshMaxRpm(),
				HYPERVERGE_REFRESH_GLOBAL_WINDOW_MS
			))
		) {
			return this.throttled(transactionId, "global")
		}

		try {
			const hyperStatus = isKick
				? extractHypervergeApplicationStatus(txn.rawResponseJson)
				: extractHypervergeApplicationStatus(
						await this.kycLogs.getKycLogs(transactionId, { fresh: true })
					)
			if (!hyperStatus || mapHypervergeStatusToDbStatus(hyperStatus) === "needs_review") {
				await this.recordAttempt(txn.id, now)
				if (earlyDedupeStatusFromTxnRaw(txn.rawResponseJson) !== "clear") {
					const dedupe = await this.webhook.checkDuplicateEarly(
						txn,
						transactionId,
						EARLY_DEDUPE_REFRESH_RETRY_DELAYS_MS
					)
					if (dedupe.kind === "blocked") {
						this.log.log(
							`HV_REFRESH_APPLIED transactionId=${transactionId} status=duplicate_blocked`
						)
						return { result: "updated" }
					}
				}
				this.log.log(`HV_REFRESH_UNCHANGED transactionId=${transactionId} reason=still_review`)
				return { result: "unchanged" }
			}
			await this.webhook.handleVerifiedJsonPayload(
				{ transactionId, applicationStatus: hyperStatus, status: hyperStatus },
				{ deferSideEffects: true, logsReady: true }
			)
			this.log.log(
				`HV_REFRESH_APPLIED transactionId=${transactionId} status=${hyperStatus} kick=${isKick}`
			)
			return { result: "updated" }
		} catch (error) {
			if (
				error instanceof HypervergeRateLimitError ||
				error instanceof HypervergeTransactionNotFoundError
			) {
				this.log.warn(
					`HV_REFRESH_UNCHANGED transactionId=${transactionId} reason=${error instanceof HypervergeRateLimitError ? "rate_limited" : "not_found"}`
				)
				return { result: "unchanged" }
			}
			throw error
		}
	}

	private async pendingTxnIdForUser(userId: string): Promise<string | null> {
		const [enp] = await db
			.select({
				identityStatus: enpProfiles.identityStatus,
				latestHypervergeTxnId: enpProfiles.latestHypervergeTxnId,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		const profile =
			enp ??
			(
				await db
					.select({
						identityStatus: clientProfiles.identityStatus,
						latestHypervergeTxnId: clientProfiles.latestHypervergeTxnId,
					})
					.from(clientProfiles)
					.where(eq(clientProfiles.userId, userId))
					.limit(1)
			)[0]
		if (profile?.identityStatus !== "pending") return null
		return profile.latestHypervergeTxnId ?? null
	}

	private async allow(key: string, limit: number, windowMs: number): Promise<boolean> {
		try {
			await this.rateLimit.check(key, { limit, windowMs, message: THROTTLED_MESSAGE })
			return true
		} catch (error) {
			if (error instanceof ORPCError && error.code === "TOO_MANY_REQUESTS") return false
			throw error
		}
	}

	private throttled(
		transactionId: string,
		reason: ThrottleReason
	): { result: HypervergeRefreshResult } {
		this.log.log(`HV_REFRESH_THROTTLED transactionId=${transactionId} reason=${reason}`)
		return { result: "throttled" }
	}

	/** Also pushes back the reconcile cron's next poll, since this row was just checked. */
	private async recordAttempt(txnId: string, now: Date): Promise<void> {
		await db
			.update(hypervergeTransactions)
			.set({
				rawResponseJson: sql`coalesce(${hypervergeTransactions.rawResponseJson}, '{}'::jsonb) || jsonb_build_object('lastReconcileAttemptAt', ${now.toISOString()}::text)`,
			})
			.where(eq(hypervergeTransactions.id, txnId))
	}
}
