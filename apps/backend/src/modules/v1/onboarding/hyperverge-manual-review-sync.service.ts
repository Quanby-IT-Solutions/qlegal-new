import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { randomUUID } from "node:crypto"
import { and, eq, isNull } from "drizzle-orm"

import { auditEvents, hypervergeTransactions } from "@repo/db/schema"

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
import { extractHypervergeApplicationStatus } from "./lib/extract-hyperverge-application-status"

export const HYPERVERGE_ADMIN_SYNC_WINDOW_MS = 60_000

export type HypervergeManualReviewSyncResult =
	| { result: "applied"; status: string }
	| { result: "still_review"; status?: string }
	| { result: "not_found" }

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v)

export function hypervergeAdminSyncKey(txnId: string): string {
	return `hv:admin-sync:${txnId}`
}

/** A webhook reported a reviewer decision that has not been synced to the user yet. */
export function hvManualDecisionReady(rawResponseJson: unknown): boolean {
	return isRecord(rawResponseJson) && isRecord(rawResponseJson.hvManualDecision)
}

@Injectable()
export class HypervergeManualReviewSyncService {
	private readonly log = new Logger(HypervergeManualReviewSyncService.name)

	constructor(
		private readonly kycLogs: HypervergeKycLogsService,
		private readonly webhook: HypervergeWebhookService,
		private readonly rateLimit: SlidingWindowRateLimitService
	) {}

	/**
	 * Superadmin pulls HyperVerge's reviewer decision for a held KYC case with one Logs call and
	 * applies it to the user. This is the only path that resolves `needs_review` identities.
	 */
	async syncFromHyperverge(
		txnId: string,
		actorUserId: string
	): Promise<HypervergeManualReviewSyncResult> {
		const [txn] = await db
			.select()
			.from(hypervergeTransactions)
			.where(and(eq(hypervergeTransactions.id, txnId), isNull(hypervergeTransactions.deletedAt)))
			.limit(1)
		const transactionId = txn?.hvTransactionId?.trim()
		if (!txn || !transactionId) {
			throw new ORPCError("NOT_FOUND", { message: "KYC record not found" })
		}
		if (isLivenessWorkflowKind(workflowKindFromTxnRaw(txn.rawResponseJson))) {
			throw new ORPCError("BAD_REQUEST", { message: "Liveness checks are not reviewed here" })
		}
		if (txn.status !== "needs_review" && !hvManualDecisionReady(txn.rawResponseJson)) {
			throw new ORPCError("BAD_REQUEST", { message: "This KYC case is not awaiting review" })
		}

		await this.rateLimit.check(hypervergeAdminSyncKey(txn.id), {
			limit: 1,
			windowMs: HYPERVERGE_ADMIN_SYNC_WINDOW_MS,
			message: "This case was synced moments ago. Try again in a minute.",
		})

		let hyperStatus: string | null
		try {
			const logs = await this.kycLogs.getKycLogs(transactionId, {
				fresh: true,
				recheckReview: true,
				requireModules: true,
				storeAsDefault: true,
			})
			hyperStatus = extractHypervergeApplicationStatus(logs)
		} catch (error) {
			if (error instanceof HypervergeTransactionNotFoundError) {
				this.log.warn(`HV_ADMIN_SYNC_NOT_FOUND transactionId=${transactionId}`)
				return { result: "not_found" }
			}
			if (error instanceof HypervergeRateLimitError) {
				throw new ORPCError("TOO_MANY_REQUESTS", {
					message: "HyperVerge is rate limiting requests. Try again in a minute.",
				})
			}
			throw error
		}

		if (!hyperStatus || mapHypervergeStatusToDbStatus(hyperStatus) === "needs_review") {
			this.log.log(`HV_ADMIN_SYNC_STILL_REVIEW transactionId=${transactionId}`)
			return { result: "still_review", ...(hyperStatus ? { status: hyperStatus } : {}) }
		}

		await this.webhook.handleVerifiedJsonPayload(
			{ transactionId, applicationStatus: hyperStatus, status: hyperStatus },
			{ adminSync: true, keepResultsSnapshot: true, logsReady: true }
		)

		await db.insert(auditEvents).values({
			id: randomUUID(),
			actorUserId,
			subOrgId: null,
			eventType: "admin_hyperverge_review_synced",
			targetTable: "hyperverge_transactions",
			targetId: txn.id,
			payload: { transactionId, applicationStatus: hyperStatus },
			occurredAt: new Date(),
		})
		this.log.log(`HV_ADMIN_SYNC_APPLIED transactionId=${transactionId} status=${hyperStatus}`)
		return { result: "applied", status: hyperStatus }
	}
}
