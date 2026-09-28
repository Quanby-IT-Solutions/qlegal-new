import {
	BadRequestException,
	Injectable,
	Logger,
	NotFoundException,
	OnModuleInit,
	UnauthorizedException,
} from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { eq } from "drizzle-orm"

import { auditEvents, clientProfiles, enpProfiles, hypervergeTransactions } from "@repo/db/schema"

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
import { FilesService } from "@/modules/v1/files/files.service"

import { mapHypervergeStatusToDbStatus } from "./hyperverge-status-mapping"
import {
	applyDedupeOutcomeFromKyc,
	dedupeReviewDecisionFromTxnRaw,
	type DedupeApplyResult,
} from "./lib/apply-dedupe-outcome-from-kyc"
import {
	applyLivenessDecisionFromHypervergeOutput,
	isLivenessWebhookDeferredStatus,
} from "./lib/apply-liveness-from-hyperverge-output"
import { applyStaleIdentityFromHypervergeOutcome } from "./lib/apply-stale-identity-from-hyperverge"
import { extractHypervergeApplicationStatus } from "./lib/extract-hyperverge-application-status"
import { markHypervergeTxnNotFound } from "./lib/hyperverge-txn-not-found"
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
		private readonly files: FilesService
	) {}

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
	async handleVerifiedJsonPayload(json: unknown): Promise<{ transactionNotFound?: boolean }> {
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
		const idempotentSkip = txn.webhookReceivedAt !== null && txn.status === dbStatus

		if (idempotentSkip) {
			await applyStaleIdentityFromHypervergeOutcome({
				userId: txn.userId,
				txnId: txn.id,
				hyperStatus,
				workflowKind,
				webhookReceivedAt: txn.webhookReceivedAt,
				sdkCallbackAt: txn.sdkCallbackAt,
				now,
			})
			if (isLivenessWorkflowKind(workflowKind) && !isLivenessWebhookDeferredStatus(hyperStatus)) {
				try {
					await applyLivenessDecisionFromHypervergeOutput(
						{ liveness: this.hypervergeLiveness },
						transactionId
					)
				} catch (e) {
					this.log.warn(
						`Liveness Logs enrich failed for ${transactionId}: ${e instanceof Error ? e.message : String(e)}`
					)
				}
				return {}
			}
			if (isLivenessWorkflowKind(workflowKind)) return {}
			if (dbStatus === "success") {
				return await this.runSuccessSideEffects(txn, transactionId)
			}
			if (dbStatus === "needs_review") {
				await this.runDedupeOutcome(txn, transactionId)
			}
			return {}
		}
		const mergedRaw = mergeTxnRawWithWebhook(txn.rawResponseJson, o, workflowKind)

		await db.transaction(async tx => {
			await tx
				.update(hypervergeTransactions)
				.set({
					status: dbStatus,
					webhookReceivedAt: now,
					rawResponseJson: mergedRaw,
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

			const profileRow = enp ?? client
			if (!profileRow) return

			const profileUpdate = resolveHypervergeIdentityProfileUpdate(hyperStatus, profileRow, {
				workflowKind,
				webhookReceivedAt: txn.webhookReceivedAt,
				sdkCallbackAt: txn.sdkCallbackAt,
				now,
				txnBlockedAsDuplicate: dedupeReviewDecisionFromTxnRaw(txn.rawResponseJson) === "rejected",
			})

			let auditSubOrgId: string | null = null
			if (enp) {
				if (profileUpdate.apply) {
					await tx
						.update(enpProfiles)
						.set({
							...identityProfileSetFromUpdate(profileUpdate, now),
							latestHypervergeTxnId: txn.id,
							...(profileUpdate.bumpRetake ? { retakeCount: enp.retakeCount + 1 } : {}),
						})
						.where(eq(enpProfiles.userId, txn.userId))
				} else if (profileUpdate.bumpRetake) {
					await tx
						.update(enpProfiles)
						.set({ retakeCount: enp.retakeCount + 1, updatedAt: now })
						.where(eq(enpProfiles.userId, txn.userId))
				}
				auditSubOrgId = enp.subOrgId
			} else if (client) {
				if (profileUpdate.apply) {
					await tx
						.update(clientProfiles)
						.set({
							...identityProfileSetFromUpdate(profileUpdate, now),
							latestHypervergeTxnId: txn.id,
							...(profileUpdate.bumpRetake ? { retakeCount: client.retakeCount + 1 } : {}),
						})
						.where(eq(clientProfiles.userId, txn.userId))
				} else if (profileUpdate.bumpRetake) {
					await tx
						.update(clientProfiles)
						.set({ retakeCount: client.retakeCount + 1, updatedAt: now })
						.where(eq(clientProfiles.userId, txn.userId))
				}
				auditSubOrgId = client.subOrgId ?? null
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
				},
				occurredAt: now,
			})
		})

		if (isLivenessWorkflowKind(workflowKind)) {
			if (!isLivenessWebhookDeferredStatus(hyperStatus)) {
				try {
					await applyLivenessDecisionFromHypervergeOutput(
						{ liveness: this.hypervergeLiveness },
						transactionId
					)
				} catch (e) {
					this.log.warn(
						`Liveness Logs enrich failed for ${transactionId}: ${e instanceof Error ? e.message : String(e)}`
					)
				}
			}
			return {}
		}

		if (dbStatus === "success") {
			return await this.runSuccessSideEffects(txn, transactionId)
		}
		if (dbStatus === "needs_review") {
			await this.runDedupeOutcome(txn, transactionId)
		}
		return {}
	}

	/** A face already registered to another account (or blocklisted) blocks the identity outright. */
	private async runDedupeOutcome(
		txn: { id: string; userId: string },
		transactionId: string
	): Promise<DedupeApplyResult> {
		return applyDedupeOutcomeFromKyc(this.hypervergeKycLogs, {
			userId: txn.userId,
			txnId: txn.id,
			hvTransactionId: transactionId,
			actorUserId: null,
		})
	}

	private async runSuccessSideEffects(
		txn: { id: string; userId: string },
		transactionId: string
	): Promise<{ transactionNotFound?: boolean }> {
		const dedupe = await this.runDedupeOutcome(txn, transactionId)
		if (dedupe.kind === "blocked") return {}
		const govId = await syncGovernmentIdExpiryFromKyc(
			this.hypervergeKycLogs,
			txn.userId,
			transactionId
		)
		const platformName = await syncPlatformNameFromKyc(
			this.hypervergeKycLogs,
			txn.userId,
			transactionId
		)
		const transactionNotFound = Boolean(
			govId.transactionNotFound || platformName.transactionNotFound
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
	}
}
