import {
	BadRequestException,
	Injectable,
	Logger,
	NotFoundException,
	OnModuleInit,
	Optional,
	UnauthorizedException,
} from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { and, eq, gt, isNull } from "drizzle-orm"

import type { KycClientReasonCode } from "@repo/contracts"
import { auditEvents, clientProfiles, enpProfiles, hypervergeTransactions } from "@repo/db/schema"

import {
	HYPERVERGE_LOGS_AFTER_WEBHOOK_DELAY_MS,
	sleepMs,
} from "@/services/hyperverge/hyperverge-kyc-logs-retry"
import { HypervergeKycLogsService } from "@/services/hyperverge/hyperverge-kyc-logs.service"
import { HypervergeLivenessService } from "@/services/hyperverge/hyperverge-liveness.service"
import {
	isLivenessWorkflowKind,
	mergeTxnRawWithWebhook,
	workflowKindFromTxnRaw,
} from "@/services/hyperverge/hyperverge-workflow"
import { LmsSyncService } from "@/services/lms/lms-sync.service"
import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import { EventsService } from "@/modules/v1/events/events.service"
import { FilesService } from "@/modules/v1/files/files.service"

import { manualReviewDecision, mapHypervergeStatusToDbStatus } from "./hyperverge-status-mapping"
import { KycDecisionNoticeService } from "./kyc-decision-notice.service"
import {
	applyDedupeOutcomeFromKyc,
	dedupeMatchedUidFromTxnRaw,
	dedupeRejectedByBlocklist,
	dedupeReviewDecisionFromTxnRaw,
	type DedupeApplyMode,
	type DedupeApplyResult,
} from "./lib/apply-dedupe-outcome-from-kyc"
import {
	applyLivenessDecisionFromHypervergeOutput,
	isLivenessWebhookDeferredStatus,
} from "./lib/apply-liveness-from-hyperverge-output"
import { applyStaleIdentityFromHypervergeOutcome } from "./lib/apply-stale-identity-from-hyperverge"
import {
	persistDisplayedKycIdentity,
	resolveDisplayedKycTarget,
} from "./lib/displayed-kyc-identity"
import { extractHypervergeApplicationStatus } from "./lib/extract-hyperverge-application-status"
import { markHypervergeTxnNotFound } from "./lib/hyperverge-txn-not-found"
import { planKycDecisionApply } from "./lib/kyc-auto-sync"
import {
	beginKycNameReview,
	isFirstIdentityVerification,
	settleKycNameCapture,
} from "./lib/kyc-name-review"
import { collectKycFailureSignals, mapKycDecisionReason } from "./lib/map-kyc-decision-reason"
import { promoteIdentityAfterDedupe } from "./lib/promote-identity-after-dedupe"
import {
	identityProfileSetFromUpdate,
	resolveHypervergeIdentityProfileUpdate,
} from "./lib/resolve-hyperverge-identity-profile-update"
import { syncGovernmentIdExpiryFromKyc } from "./lib/sync-government-id-expiry-from-kyc"
import { syncKycArtifactsFromHyperverge } from "./lib/sync-kyc-artifacts-from-hyperverge"
import { syncPlatformNameFromKyc } from "./lib/sync-platform-name-from-kyc"
import {
	assertHypervergeWebhookSignature,
	HV_LEGACY_SIGNATURE_HEADER_DEFAULT,
} from "./lib/verify-hyperverge-webhook-signature"

export type HypervergeWebhookHandleOptions = {
	/** Webhook endpoint: reply immediately and read Logs in the background. */
	deferSideEffects?: boolean
	/** The caller just read complete Logs, so skip the settle-time wait before reading them again. */
	logsReady?: boolean
	/**
	 * A superadmin or the auto-sync pulled this decision from HyperVerge. Manual reviewer
	 * webhooks apply on their own as well.
	 */
	adminSync?: boolean
	/** The caller just stored fresh Results for this decision; keep them instead of clearing. */
	keepResultsSnapshot?: boolean
	/** Where the client-safe reason was written. */
	decisionSource?: "webhook" | "sync" | "reconcile" | "admin"
	/** Admin or review-bot override. Wins over the flag mapper. */
	clientReasonCode?: KycClientReasonCode
}

/** Pushed to the user whenever their identity status may have changed. */
export const IDENTITY_UPDATED_EVENT = "identity:updated"

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v)

function extractTransactionId(o: Record<string, unknown>): string {
	const id = o.transactionId ?? o.transaction_id ?? o.requestId ?? o.id
	return typeof id === "string" ? id : ""
}

@Injectable()
export class HypervergeWebhookService implements OnModuleInit {
	private readonly log = new Logger(HypervergeWebhookService.name)

	constructor(
		private readonly hypervergeKycLogs: HypervergeKycLogsService,
		private readonly hypervergeLiveness: HypervergeLivenessService,
		private readonly lmsSync: LmsSyncService,
		private readonly files: FilesService,
		private readonly events: EventsService,
		@Optional() private readonly notices?: KycDecisionNoticeService
	) {}

	private notifyIdentityUpdated(userId: string, transactionId: string): void {
		try {
			this.events.emitToUser(userId, IDENTITY_UPDATED_EVENT, { transactionId })
		} catch (error) {
			this.log.warn(
				`identity:updated emit failed for ${userId}: ${error instanceof Error ? error.message : String(error)}`
			)
		}
	}

	private scheduleKycArtifactSync(
		txn: { id: string; userId: string },
		hvTransactionId: string
	): void {
		void syncKycArtifactsFromHyperverge(
			{ kycLogs: this.hypervergeKycLogs, files: this.files },
			{ txnId: txn.id, userId: txn.userId, hvTransactionId }
		)
	}

	onModuleInit(): void {
		if (!env.HYPERVERGE_WEBHOOK_SECRET?.trim()) {
			this.log.warn(
				"HYPERVERGE_WEBHOOK_SECRET is unset; Results webhooks will be rejected. Dashboard approve/decline will rely on KYC reconcile until the secret and HyperVerge webhook URL are configured (POST /api/v1/onboarding/hyperverge/webhook)."
			)
		}
	}

	assertValidSignature(headers: Record<string, unknown>, rawBody: Buffer, payload: unknown): void {
		const secret = env.HYPERVERGE_WEBHOOK_SECRET?.trim()
		if (!secret) {
			throw new UnauthorizedException("Hyperverge webhook is not configured")
		}
		assertHypervergeWebhookSignature({
			headers,
			rawBody,
			payload,
			secret,
			legacyHeaderName:
				env.HYPERVERGE_WEBHOOK_SIGNATURE_HEADER?.trim() || HV_LEGACY_SIGNATURE_HEADER_DEFAULT,
		})
	}

	/**
	 * Authoritative identity outcome: updates `hyperverge_transactions`, denormalizes identity on `enp_profiles` or
	 * `client_profiles`, and increments `retake_count` on first-time failed processing per transaction row.
	 */
	async handleVerifiedJsonPayload(
		json: unknown,
		opts: HypervergeWebhookHandleOptions = {}
	): Promise<{ transactionNotFound?: boolean }> {
		if (!json || typeof json !== "object") {
			throw new BadRequestException("Invalid JSON body")
		}
		const o = json as Record<string, unknown>
		const transactionId = extractTransactionId(o)
		if (!transactionId) {
			throw new BadRequestException("Missing transaction id")
		}
		const hyperStatus = extractHypervergeApplicationStatus(o)
		if (!hyperStatus) {
			throw new BadRequestException("Missing status")
		}
		const dbStatus = mapHypervergeStatusToDbStatus(hyperStatus)

		const [txn] = await db
			.select()
			.from(hypervergeTransactions)
			.where(eq(hypervergeTransactions.hvTransactionId, transactionId))
			.limit(1)

		if (!txn) {
			throw new NotFoundException("Unknown transaction")
		}

		const now = new Date()
		const workflowKind = workflowKindFromTxnRaw(txn.rawResponseJson)
		const manualDecision = isLivenessWorkflowKind(workflowKind)
			? null
			: manualReviewDecision(hyperStatus)
		const liveness = isLivenessWorkflowKind(workflowKind)
		const newerAttemptId = liveness ? null : await this.newerAttemptId(txn)
		const decisionPlan = planKycDecisionApply({
			txnStatus: txn.status,
			decisionAt: txn.decisionAt ?? null,
			incomingDbStatus: dbStatus,
			newerAttemptId,
		})
		const applyToProfile = decisionPlan === "apply"
		const idempotentSkip =
			decisionPlan === "skip" || (txn.webhookReceivedAt !== null && txn.status === dbStatus)
		const priorDedupe = dedupeReviewDecisionFromTxnRaw(txn.rawResponseJson)
		// The reviewer's approval wins over our duplicate suspicion, but not over HyperVerge's blocklist.
		const reviewerApproved =
			manualDecision === "approved" && !dedupeRejectedByBlocklist(txn.rawResponseJson)
		const matchedUid = dedupeMatchedUidFromTxnRaw(txn.rawResponseJson)
		const reasonCode =
			liveness || dbStatus !== "fail"
				? null
				: mapKycDecisionReason({
						flags: collectKycFailureSignals(o, txn.rawResponseJson, txn.hvResultsJson),
						faceDedupe:
							!opts.clientReasonCode && (priorDedupe === "pending" || Boolean(matchedUid)),
						explicitCode: opts.clientReasonCode,
					})
		const declinedAsDuplicate = reasonCode === "duplicate_account"

		if (idempotentSkip) {
			// A late replay of an older attempt must not promote or rewrite the newer one.
			if (newerAttemptId) return {}
			await applyStaleIdentityFromHypervergeOutcome({
				userId: txn.userId,
				txnId: txn.id,
				hyperStatus,
				workflowKind,
				webhookReceivedAt: txn.webhookReceivedAt,
				sdkCallbackAt: txn.sdkCallbackAt,
				txnCreatedAt: txn.createdAt,
				now,
			})
			if (isLivenessWorkflowKind(workflowKind)) {
				if (!isLivenessWebhookDeferredStatus(hyperStatus)) {
					await this.runAfterWebhook(opts, transactionId, () =>
						this.enrichLivenessDecision(transactionId)
					)
				}
				return {}
			}
			return this.runKycSideEffects(txn, transactionId, dbStatus, opts, reviewerApproved)
		}
		const mergedRaw = mergeTxnRawWithWebhook(txn.rawResponseJson, o, workflowKind)
		if (opts.adminSync) delete mergedRaw.hvManualDecision
		const priorReview = isRecord(mergedRaw.dedupeReview) ? mergedRaw.dedupeReview : {}
		if (reviewerApproved && priorDedupe !== "approved") {
			mergedRaw.dedupeReview = {
				...priorReview,
				status: "approved",
				reason: "manually_approved",
				at: now.toISOString(),
			}
		} else if (declinedAsDuplicate && priorDedupe !== "rejected") {
			mergedRaw.dedupeReview = {
				...priorReview,
				status: "rejected",
				reason: "duplicate_identity",
				decidedBy: manualDecision === "declined" ? "manually_declined" : "face_dedupe",
				at: now.toISOString(),
			}
		}
		const heldMatchedUid = declinedAsDuplicate ? matchedUid : null
		const terminal = dbStatus === "success" || dbStatus === "fail"
		const decisionSource =
			decisionPlan === "record_only"
				? "superseded"
				: (opts.decisionSource ?? (opts.clientReasonCode ? "admin" : "webhook"))
		// Read before the reviewer approval writes `verified`, which promotion will no longer match.
		let reviewerApprovedFirstVerification = false

		await db.transaction(async tx => {
			await tx
				.update(hypervergeTransactions)
				.set({
					status: dbStatus,
					webhookReceivedAt: now,
					rawResponseJson: mergedRaw,
					// A new decision (e.g. reviewer override) makes the stored Results payload stale.
					...(opts.keepResultsSnapshot ? {} : { hvResultsJson: null, hvResultsFetchedAt: null }),
					...(!liveness && (terminal || decisionPlan === "record_only")
						? {
								decisionReason: applyToProfile && dbStatus === "fail" ? reasonCode : null,
								decisionReasonSource: decisionSource,
								decisionAt: now,
							}
						: {}),
					updatedAt: now,
				})
				.where(eq(hypervergeTransactions.id, txn.id))

			const [enp] = await tx
				.select()
				.from(enpProfiles)
				.where(eq(enpProfiles.userId, txn.userId))
				.limit(1)
			const [client] = await tx
				.select()
				.from(clientProfiles)
				.where(eq(clientProfiles.userId, txn.userId))
				.limit(1)

			if (isLivenessWorkflowKind(workflowKind)) {
				const auditSubOrgId = enp?.subOrgId ?? client?.subOrgId ?? null
				await tx.insert(auditEvents).values({
					id: randomUUID(),
					actorUserId: null,
					subOrgId: auditSubOrgId,
					eventType: "hyperverge_liveness_webhook",
					targetTable: "hyperverge_transactions",
					targetId: txn.id,
					payload: {
						status: dbStatus,
						transactionId,
						workflowKind,
						applicationStatus: hyperStatus,
					},
					occurredAt: now,
				})
				return
			}

			const target = await resolveDisplayedKycTarget(txn.userId, enp, client, tx)
			if (!target || !applyToProfile) {
				if (target) {
					await tx.insert(auditEvents).values({
						id: randomUUID(),
						actorUserId: null,
						subOrgId: target.row.subOrgId ?? null,
						eventType: "hyperverge_identity_webhook",
						targetTable: "hyperverge_transactions",
						targetId: txn.id,
						payload: {
							status: dbStatus,
							transactionId,
							identityStatus: "preserved",
							supersededBy: newerAttemptId,
						},
						occurredAt: now,
					})
				}
				return
			}
			const profileRow = target.row

			const profileUpdate = resolveHypervergeIdentityProfileUpdate(hyperStatus, profileRow, {
				workflowKind,
				webhookReceivedAt: txn.webhookReceivedAt,
				sdkCallbackAt: txn.sdkCallbackAt,
				now,
				txnBlockedAsDuplicate: priorDedupe === "rejected" && !reviewerApproved,
				successPendingDedupe: true,
				reviewerApproved,
				txnCreatedAt: txn.createdAt,
			})
			// A declined suspected duplicate lands on the "Identity already registered" notice.
			const duplicateDeclineSet =
				declinedAsDuplicate && profileUpdate.apply && profileUpdate.identityStatus === "failed"
					? {
							identityReviewReason: "dedupe_match" as const,
							identityReviewMatchedUid: heldMatchedUid,
						}
					: {}

			const auditSubOrgId = profileRow.subOrgId ?? null
			if (
				reviewerApproved &&
				profileUpdate.apply &&
				profileUpdate.identityStatus === "verified" &&
				isFirstIdentityVerification(profileRow)
			) {
				reviewerApprovedFirstVerification = true
			}
			if (profileUpdate.apply) {
				await persistDisplayedKycIdentity(
					target,
					txn.userId,
					txn.id,
					{
						...identityProfileSetFromUpdate(profileUpdate, now),
						...duplicateDeclineSet,
						identityDeclineReason: profileUpdate.identityStatus === "failed" ? reasonCode : null,
						latestHypervergeTxnId: txn.id,
						...(profileUpdate.bumpRetake ? { retakeCount: profileRow.retakeCount + 1 } : {}),
					},
					target.kind === "enp" ? client : enp,
					tx
				)
			} else if (profileUpdate.bumpRetake) {
				await persistDisplayedKycIdentity(
					target,
					txn.userId,
					txn.id,
					{ retakeCount: profileRow.retakeCount + 1, updatedAt: now },
					undefined,
					tx
				)
			}

			await tx.insert(auditEvents).values({
				id: randomUUID(),
				actorUserId: null,
				subOrgId: auditSubOrgId,
				eventType: "hyperverge_identity_webhook",
				targetTable: "hyperverge_transactions",
				targetId: txn.id,
				payload: {
					status: dbStatus,
					transactionId,
					identityStatus: profileUpdate.apply ? profileUpdate.identityStatus : "preserved",
					...(manualDecision ? { manualDecision } : {}),
					...(declinedAsDuplicate ? { duplicateDeclined: true } : {}),
					...(reasonCode ? { decisionReason: reasonCode } : {}),
				},
				occurredAt: now,
			})
		})

		if (isLivenessWorkflowKind(workflowKind)) {
			if (!isLivenessWebhookDeferredStatus(hyperStatus)) {
				await this.runAfterWebhook(opts, transactionId, () =>
					this.enrichLivenessDecision(transactionId)
				)
			}
			return {}
		}

		if (!applyToProfile) return {}

		this.scheduleCustomerNotice(txn, transactionId, dbStatus, reasonCode)
		this.notifyIdentityUpdated(txn.userId, transactionId)
		return this.runKycSideEffects(
			txn,
			transactionId,
			dbStatus,
			opts,
			reviewerApproved,
			reviewerApprovedFirstVerification
		)
	}

	/**
	 * Logs reads happen only after a webhook (or reconcile standing in for a missed one). From the
	 * webhook endpoint they run in the background after a short wait so HyperVerge gets a fast 204
	 * and Logs have finished writing; reconcile awaits them directly.
	 */
	private async runAfterWebhook<T extends object>(
		opts: HypervergeWebhookHandleOptions,
		transactionId: string,
		work: () => Promise<T>
	): Promise<T | Record<string, never>> {
		if (!opts.deferSideEffects) return work()
		void sleepMs(opts.logsReady ? 0 : HYPERVERGE_LOGS_AFTER_WEBHOOK_DELAY_MS)
			.then(work)
			.catch((error: unknown) => {
				this.log.warn(
					`HyperVerge webhook side effects failed for ${transactionId}: ${error instanceof Error ? error.message : String(error)}`
				)
			})
		return {}
	}

	private async enrichLivenessDecision(transactionId: string): Promise<Record<string, never>> {
		try {
			await applyLivenessDecisionFromHypervergeOutput(
				{ liveness: this.hypervergeLiveness },
				transactionId,
				{ afterWebhook: true }
			)
		} catch (e) {
			this.log.warn(
				`Liveness Logs enrich failed for ${transactionId}: ${e instanceof Error ? e.message : String(e)}`
			)
		}
		return {}
	}

	private async runKycSideEffects(
		txn: { id: string; userId: string },
		transactionId: string,
		dbStatus: string,
		opts: HypervergeWebhookHandleOptions,
		reviewerApproved: boolean,
		reviewerApprovedFirstVerification = false
	): Promise<{ transactionNotFound?: boolean }> {
		// needs_review waits for a superadmin sync after HyperVerge's reviewer decides; no Logs read here.
		if (dbStatus === "success") {
			return this.runAfterWebhook(opts, transactionId, () =>
				this.runSuccessSideEffects(
					txn,
					transactionId,
					reviewerApproved,
					reviewerApprovedFirstVerification
				)
			)
		}
		return {}
	}

	/** A later KYC attempt for the same user. The mock returns this row itself, which is not newer. */
	private async newerAttemptId(txn: {
		id: string
		userId: string
		createdAt: Date
	}): Promise<string | null> {
		if (!txn.createdAt) return null
		const [row] = await db
			.select({ id: hypervergeTransactions.id })
			.from(hypervergeTransactions)
			.where(
				and(
					eq(hypervergeTransactions.userId, txn.userId),
					isNull(hypervergeTransactions.deletedAt),
					gt(hypervergeTransactions.createdAt, txn.createdAt)
				)
			)
			.limit(1)
		if (!row || row.id === txn.id) return null
		return row.id
	}

	/** After the decision transaction commits. The notice service claims the send so a replay is quiet. */
	private scheduleCustomerNotice(
		txn: { id: string; userId: string },
		transactionId: string,
		dbStatus: string,
		reasonCode: KycClientReasonCode | null
	): void {
		if (!this.notices) return
		if (dbStatus === "fail" && reasonCode) {
			void this.notices
				.notifyAfterCommit({
					txnId: txn.id,
					userId: txn.userId,
					kind: "declined",
					reasonCode,
					reference: transactionId,
				})
				.catch((error: unknown) => {
					this.log.warn(
						`KYC decline notice failed for ${transactionId}: ${error instanceof Error ? error.message : String(error)}`
					)
				})
			return
		}
		if (dbStatus === "needs_review") {
			void this.notices
				.notifyAfterCommit({
					txnId: txn.id,
					userId: txn.userId,
					kind: "under_review",
					reasonCode: null,
					reference: transactionId,
				})
				.catch((error: unknown) => {
					this.log.warn(
						`KYC review notice failed for ${transactionId}: ${error instanceof Error ? error.message : String(error)}`
					)
				})
		}
	}

	private async runDedupeOutcome(
		txn: { id: string; userId: string },
		transactionId: string,
		mode: DedupeApplyMode
	): Promise<DedupeApplyResult> {
		return applyDedupeOutcomeFromKyc(this.hypervergeKycLogs, {
			userId: txn.userId,
			txnId: txn.id,
			hvTransactionId: transactionId,
			actorUserId: null,
			mode,
		})
	}

	private async runSuccessSideEffects(
		txn: { id: string; userId: string },
		transactionId: string,
		reviewerApproved: boolean,
		reviewerApprovedFirstVerification = false
	): Promise<{ transactionNotFound?: boolean }> {
		const dedupe = await this.runDedupeOutcome(
			txn,
			transactionId,
			reviewerApproved ? "reviewer_approved" : "decide"
		)
		if (dedupe.kind === "blocked") {
			this.notifyIdentityUpdated(txn.userId, transactionId)
			return {}
		}
		// An approved identity is already verified; only an undecided one waits for reconcile.
		if (
			!reviewerApproved &&
			dedupe.kind === "none" &&
			(dedupe.reason === "rate_limited" ||
				dedupe.reason === "logs_error" ||
				dedupe.reason === "no_outcome")
		) {
			this.log.warn(
				`KYC_DEDUPE_DEFERRED userId=${txn.userId} transactionId=${transactionId} reason=${dedupe.reason}; identity stays pending until reconcile retries`
			)
			return {}
		}
		const promotion = await promoteIdentityAfterDedupe(txn.userId, txn.id)
		let nameReviewStarted = false
		// A reviewer approval is already verified, so promotion finds no pending row.
		const startNameReview =
			(promotion.promoted && promotion.firstVerification) ||
			(reviewerApproved && reviewerApprovedFirstVerification)
		if (startNameReview) {
			await beginKycNameReview(txn.userId)
			nameReviewStarted = true
		}
		if (promotion.promoted) {
			this.notifyIdentityUpdated(txn.userId, transactionId)
		}
		try {
			const dedupeNotFound = dedupe.kind === "none" && dedupe.reason === "not_found"
			const govId = dedupeNotFound
				? null
				: await syncGovernmentIdExpiryFromKyc(this.hypervergeKycLogs, txn.userId, transactionId)
			const platformName =
				dedupeNotFound || govId?.transactionNotFound
					? null
					: await syncPlatformNameFromKyc(this.hypervergeKycLogs, txn.userId, transactionId)
			const transactionNotFound = Boolean(
				dedupeNotFound || govId?.transactionNotFound || platformName?.transactionNotFound
			)
			if (transactionNotFound) {
				await markHypervergeTxnNotFound(transactionId)
				this.log.warn(
					`KYC success side effects permanently skipped missing HyperVerge transaction ${transactionId}`
				)
				return { transactionNotFound: true }
			}
			this.scheduleKycArtifactSync(txn, transactionId)
			void this.lmsSync.syncEnpProfileToQlearn(txn.userId)
			return {}
		} finally {
			if (nameReviewStarted) {
				await settleKycNameCapture(txn.userId)
				this.notifyIdentityUpdated(txn.userId, transactionId)
			}
		}
	}
}
