import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, eq, isNull } from "drizzle-orm"

import { clientProfiles, enpProfiles, hypervergeTransactions } from "@repo/db/schema"

import {
	isLivenessWorkflowKind,
	workflowKindFromTxnRaw,
} from "@/services/hyperverge/hyperverge-workflow"
import { db } from "@/common/database/database.client"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"

import { mapHypervergeStatusToDbStatus } from "./hyperverge-status-mapping"
import { HypervergeWebhookService } from "./hyperverge-webhook.service"
import { dedupeReviewDecisionFromTxnRaw } from "./lib/apply-dedupe-outcome-from-kyc"
import { extractHypervergeApplicationStatus } from "./lib/extract-hyperverge-application-status"
import {
	HYPERVERGE_REFRESH_KICK_WINDOW_MS,
	hypervergeRefreshKickKey,
} from "./lib/hyperverge-refresh-limits"
import {
	isSettledHypervergeApplicationStatus,
	parseHypervergeResultsSnapshot,
} from "./lib/hyperverge-results-snapshot"
import { isHypervergeTxnPermanentlySkipped } from "./lib/hyperverge-txn-not-found"

export type HypervergeRefreshResult = "updated" | "unchanged" | "throttled" | "none"

const THROTTLED_MESSAGE = "HyperVerge status refresh throttled"

@Injectable()
export class HypervergeStatusRefreshService {
	private readonly log = new Logger(HypervergeStatusRefreshService.name)

	constructor(
		private readonly webhook: HypervergeWebhookService,
		private readonly rateLimit: SlidingWindowRateLimitService
	) {}

	/**
	 * Backup for a late or missed webhook while the user watches an "In progress" identity. Never
	 * calls HyperVerge: it applies a decision already stored from the SDK-close Output call.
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
		if (isKick) {
			if (
				(txn.webhookReceivedAt &&
					now.getTime() - txn.webhookReceivedAt.getTime() < HYPERVERGE_REFRESH_KICK_WINDOW_MS) ||
				!(await this.allow(hypervergeRefreshKickKey(txn.id), 1, HYPERVERGE_REFRESH_KICK_WINDOW_MS))
			) {
				this.log.log(`HV_REFRESH_THROTTLED transactionId=${transactionId} reason=kick`)
				return { result: "throttled" }
			}
		}

		const stored = parseHypervergeResultsSnapshot(txn.hvResultsJson)?.default?.logs
		const hyperStatus = isKick
			? extractHypervergeApplicationStatus(txn.rawResponseJson)
			: extractHypervergeApplicationStatus(stored)
		if (
			!hyperStatus ||
			!isSettledHypervergeApplicationStatus(hyperStatus) ||
			mapHypervergeStatusToDbStatus(hyperStatus) === "needs_review"
		) {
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
}
