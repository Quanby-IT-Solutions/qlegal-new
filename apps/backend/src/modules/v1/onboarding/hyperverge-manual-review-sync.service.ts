import { Injectable, Logger } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { ORPCError } from "@orpc/server"
import { and, eq, isNull } from "drizzle-orm"

import type { KycClientReasonCode } from "@repo/contracts"
import { auditEvents, clientProfiles, enpProfiles, hypervergeTransactions } from "@repo/db/schema"

import {
	HypervergeKycLogsService,
	HypervergeRateLimitError,
	HypervergeTransactionNotFoundError,
	type HyperVergeLogsApiResponse,
} from "@/services/hyperverge/hyperverge-kyc-logs.service"
import {
	isLivenessWorkflowKind,
	workflowKindFromTxnRaw,
} from "@/services/hyperverge/hyperverge-workflow"
import { db } from "@/common/database/database.client"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import { FilesService } from "@/modules/v1/files/files.service"

import {
	isUndecidedHypervergeStatus,
	mapHypervergeStatusToDbStatus,
} from "./hyperverge-status-mapping"
import { HypervergeWebhookService } from "./hyperverge-webhook.service"
import { extractHypervergeApplicationStatus } from "./lib/extract-hyperverge-application-status"
import { isHypervergeTxnPermanentlySkipped } from "./lib/hyperverge-txn-not-found"
import { syncKycArtifactsFromHyperverge } from "./lib/sync-kyc-artifacts-from-hyperverge"

export const HYPERVERGE_ADMIN_SYNC_WINDOW_MS = 60_000

export type HypervergeManualReviewSyncResult =
	| { result: "applied"; status: string }
	| { result: "still_review"; status?: string }
	| { result: "not_found" }
	| { result: "artifacts_synced" }
	| { result: "artifacts_unavailable" }

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v)

export function hypervergeAdminSyncKey(txnId: string): string {
	return `hv:admin-sync:${txnId}`
}

/** A webhook reported a reviewer decision that has not been synced to the user yet. */
export function hvManualDecisionReady(rawResponseJson: unknown): boolean {
	return isRecord(rawResponseJson) && isRecord(rawResponseJson.hvManualDecision)
}

/**
 * Approved KYC whose ID images or OCR were never saved. Nothing re-reads HyperVerge for these on
 * its own; a superadmin sync fetches them once.
 */
export function kycArtifactsMissing(txn: {
	status: string
	hvTransactionId: string | null
	idImageFileId: string | null
	ocrJson: unknown
	rawResponseJson: unknown
}): boolean {
	return (
		txn.status === "success" &&
		Boolean(txn.hvTransactionId?.trim()) &&
		(!txn.idImageFileId || !txn.ocrJson) &&
		!isLivenessWorkflowKind(workflowKindFromTxnRaw(txn.rawResponseJson)) &&
		!isHypervergeTxnPermanentlySkipped(txn.rawResponseJson)
	)
}

@Injectable()
export class HypervergeManualReviewSyncService {
	private readonly log = new Logger(HypervergeManualReviewSyncService.name)

	constructor(
		private readonly kycLogs: HypervergeKycLogsService,
		private readonly webhook: HypervergeWebhookService,
		private readonly rateLimit: SlidingWindowRateLimitService,
		private readonly files: FilesService
	) {}

	/**
	 * Pull HyperVerge's reviewer decision for a held KYC case with one Logs call and apply it.
	 * Superadmin sync and the auto-sync both use this. For an approved case missing its ID images
	 * or OCR, the same call fetches and saves them.
	 */
	async syncFromHyperverge(
		txnId: string,
		actorUserId: string | null,
		options?: { system?: boolean; declineReasonCode?: KycClientReasonCode }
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
		const awaitingReview =
			txn.status === "needs_review" ||
			txn.status === "started" ||
			hvManualDecisionReady(txn.rawResponseJson)
		const repairArtifacts = !awaitingReview && kycArtifactsMissing(txn)
		if (!awaitingReview && !repairArtifacts) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This KYC case is not awaiting review and already has its ID images",
			})
		}

		if (!options?.system) {
			await this.rateLimit.check(hypervergeAdminSyncKey(txn.id), {
				limit: 1,
				windowMs: HYPERVERGE_ADMIN_SYNC_WINDOW_MS,
				message: "This case was synced moments ago. Try again in a minute.",
			})
		}

		const logs = await this.readLogs(transactionId, repairArtifacts)
		if (!logs) return { result: "not_found" }

		if (repairArtifacts) {
			const out = await syncKycArtifactsFromHyperverge(
				{ kycLogs: this.kycLogs, files: this.files },
				{ txnId: txn.id, userId: txn.userId, hvTransactionId: transactionId }
			)
			await this.audit(actorUserId, txn.id, "admin_hyperverge_artifacts_synced", {
				transactionId,
				synced: out.synced,
			})
			this.log.log(`HV_ADMIN_ARTIFACTS_SYNC transactionId=${transactionId} synced=${out.synced}`)
			return { result: out.synced ? "artifacts_synced" : "artifacts_unavailable" }
		}

		const hyperStatus = extractHypervergeApplicationStatus(logs)
		const mapped = hyperStatus ? mapHypervergeStatusToDbStatus(hyperStatus) : null
		// A local `started` row has not heard from HyperVerge yet. Persist needs_review so it
		// leaves "in progress", but do not treat an unfinished session as a decline.
		if (txn.status === "started") {
			if (!hyperStatus || isUndecidedHypervergeStatus(hyperStatus)) {
				this.log.log(`HV_ADMIN_SYNC_STILL_REVIEW transactionId=${transactionId}`)
				return { result: "still_review", ...(hyperStatus ? { status: hyperStatus } : {}) }
			}
		} else if (!hyperStatus || mapped === "needs_review") {
			this.log.log(`HV_ADMIN_SYNC_STILL_REVIEW transactionId=${transactionId}`)
			return { result: "still_review", ...(hyperStatus ? { status: hyperStatus } : {}) }
		}

		const logsRecord = isRecord(logs) ? logs : {}
		await this.webhook.handleVerifiedJsonPayload(
			{
				...logsRecord,
				transactionId,
				applicationStatus: hyperStatus,
				status: hyperStatus,
			},
			{
				adminSync: true,
				keepResultsSnapshot: true,
				logsReady: true,
				decisionSource: options?.declineReasonCode ? "admin" : "sync",
				...(options?.declineReasonCode ? { clientReasonCode: options.declineReasonCode } : {}),
			}
		)

		await this.audit(
			actorUserId,
			txn.id,
			options?.system ? "system_hyperverge_review_synced" : "admin_hyperverge_review_synced",
			{
				transactionId,
				applicationStatus: hyperStatus,
			}
		)
		this.log.log(`HV_ADMIN_SYNC_APPLIED transactionId=${transactionId} status=${hyperStatus}`)
		if (txn.status === "started" && mapped === "needs_review") {
			return { result: "still_review", status: hyperStatus ?? "needs_review" }
		}
		return { result: "applied", status: hyperStatus ?? "unknown" }
	}

	/**
	 * Review bot or an admin sets the client-safe reason without calling HyperVerge.
	 * The profile is updated only when this transaction is the one the customer is looking at.
	 */
	async setClientDecisionReason(
		txnId: string,
		reasonCode: KycClientReasonCode,
		actorUserId: string
	): Promise<{ ok: true; reasonCode: KycClientReasonCode }> {
		const [txn] = await db
			.select()
			.from(hypervergeTransactions)
			.where(and(eq(hypervergeTransactions.id, txnId), isNull(hypervergeTransactions.deletedAt)))
			.limit(1)
		if (!txn) throw new ORPCError("NOT_FOUND", { message: "KYC record not found" })
		if (isLivenessWorkflowKind(workflowKindFromTxnRaw(txn.rawResponseJson))) {
			throw new ORPCError("BAD_REQUEST", { message: "Liveness checks are not reviewed here" })
		}
		const now = new Date()
		const terminal = txn.status === "fail" || txn.status === "success"
		await db.transaction(async tx => {
			await tx
				.update(hypervergeTransactions)
				.set({
					decisionReason: reasonCode,
					decisionReasonSource: "admin",
					...(terminal ? { decisionAt: txn.decisionAt ?? now } : {}),
					updatedAt: now,
				})
				.where(eq(hypervergeTransactions.id, txn.id))
			await this.applyReasonToDisplayedProfile(tx, txn.userId, txn.id, reasonCode, now)
			await tx.insert(auditEvents).values({
				id: randomUUID(),
				actorUserId,
				subOrgId: null,
				eventType: "admin_kyc_decision_reason_set",
				targetTable: "hyperverge_transactions",
				targetId: txn.id,
				payload: { reasonCode },
				occurredAt: now,
			})
		})
		return { ok: true, reasonCode }
	}

	private async applyReasonToDisplayedProfile(
		tx: Pick<typeof db, "select" | "update">,
		userId: string,
		txnId: string,
		reasonCode: KycClientReasonCode,
		now: Date
	): Promise<void> {
		const duplicate = reasonCode === "duplicate_account"
		const [enp] = await tx
			.select({
				latestHypervergeTxnId: enpProfiles.latestHypervergeTxnId,
				identityStatus: enpProfiles.identityStatus,
				identityReviewReason: enpProfiles.identityReviewReason,
				identityReviewMatchedUid: enpProfiles.identityReviewMatchedUid,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		if (
			enp &&
			enp.latestHypervergeTxnId === txnId &&
			(enp.identityStatus === "failed" || enp.identityReviewReason === "dedupe_match")
		) {
			await tx
				.update(enpProfiles)
				.set({
					identityDeclineReason: reasonCode,
					identityReviewReason: duplicate ? "dedupe_match" : null,
					identityReviewMatchedUid: duplicate ? enp.identityReviewMatchedUid : null,
					updatedAt: now,
				})
				.where(eq(enpProfiles.userId, userId))
		}
		const [client] = await tx
			.select({
				latestHypervergeTxnId: clientProfiles.latestHypervergeTxnId,
				identityStatus: clientProfiles.identityStatus,
				identityReviewReason: clientProfiles.identityReviewReason,
				identityReviewMatchedUid: clientProfiles.identityReviewMatchedUid,
			})
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)
		if (
			!client ||
			client.latestHypervergeTxnId !== txnId ||
			(client.identityStatus !== "failed" && client.identityReviewReason !== "dedupe_match")
		) {
			return
		}
		await tx
			.update(clientProfiles)
			.set({
				identityDeclineReason: reasonCode,
				identityReviewReason: duplicate ? "dedupe_match" : null,
				identityReviewMatchedUid: duplicate ? client.identityReviewMatchedUid : null,
				updatedAt: now,
			})
			.where(eq(clientProfiles.userId, userId))
	}

	/** One Link KYC read (it carries image URLs), stored so the follow-up reads are served locally. */
	private async readLogs(
		transactionId: string,
		needsImageUrls: boolean
	): Promise<HyperVergeLogsApiResponse | null> {
		try {
			return await this.kycLogs.getKycLogs(transactionId, {
				fresh: true,
				recheckReview: true,
				requireModules: true,
				storeAsDefault: true,
				needsImageUrls,
			})
		} catch (error) {
			if (error instanceof HypervergeTransactionNotFoundError) {
				this.log.warn(`HV_ADMIN_SYNC_NOT_FOUND transactionId=${transactionId}`)
				return null
			}
			if (error instanceof HypervergeRateLimitError) {
				throw new ORPCError("TOO_MANY_REQUESTS", {
					message: "HyperVerge is rate limiting requests. Try again in a minute.",
				})
			}
			throw error
		}
	}

	private async audit(
		actorUserId: string | null,
		txnId: string,
		eventType: string,
		payload: Record<string, unknown>
	): Promise<void> {
		await db.insert(auditEvents).values({
			id: randomUUID(),
			actorUserId,
			subOrgId: null,
			eventType,
			targetTable: "hyperverge_transactions",
			targetId: txnId,
			payload,
			occurredAt: new Date(),
		})
	}
}
