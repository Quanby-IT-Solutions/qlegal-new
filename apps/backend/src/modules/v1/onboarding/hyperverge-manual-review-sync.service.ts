import { Injectable, Logger } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { ORPCError } from "@orpc/server"
import { and, eq, isNull } from "drizzle-orm"

import { auditEvents, hypervergeTransactions, users } from "@repo/db/schema"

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
	manualReviewDecision,
	mapHypervergeStatusToDbStatus,
} from "./hyperverge-status-mapping"
import { HypervergeWebhookService } from "./hyperverge-webhook.service"
import {
	ADMIN_KYC_APPROVE_AUDIT_EVENT,
	ADMIN_KYC_APPROVE_STATUS,
	adminKycApproveBlockFor,
	adminKycApproveBlockMessage,
	appendAdminDecisionHistory,
	kycAttemptPredatesIdentityLapse,
} from "./lib/admin-approve-declined-kyc"
import { loadKycProfilePair } from "./lib/displayed-kyc-identity"
import { extractHypervergeApplicationStatus } from "./lib/extract-hyperverge-application-status"
import { isHypervergeTxnPermanentlySkipped } from "./lib/hyperverge-txn-not-found"
import { isInhouseKycRaw } from "./lib/inhouse-kyc-txn"
import { syncKycArtifactsFromHyperverge } from "./lib/sync-kyc-artifacts-from-hyperverge"

export const HYPERVERGE_ADMIN_SYNC_WINDOW_MS = 60_000

export type ManualDeclineReason = "face_dedupe" | "plain_decline"

export type HypervergeManualReviewSyncResult =
	| { result: "applied"; status: string }
	| { result: "still_review"; status?: string }
	| { result: "not_found" }
	| { result: "artifacts_synced" }
	| { result: "artifacts_unavailable" }
	| { result: "needs_decline_reason"; status: string }

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v)

export type AdminApproveDeclinedKycResult = {
	ok: true
	id: string
	status: typeof ADMIN_KYC_APPROVE_STATUS
	previousStatus: string | null
	identityStatus: string
	approvedAt: string
	approvedByUserId: string
}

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
		!isHypervergeTxnPermanentlySkipped(txn.rawResponseJson) &&
		!isInhouseKycRaw(txn.rawResponseJson)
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
	 * Superadmin pulls HyperVerge's reviewer decision for a held KYC case with one Logs call and
	 * applies it to the user. This is the only path that resolves `needs_review` identities. For an
	 * approved case missing its ID images or OCR, the same call fetches and saves them.
	 */
	async syncFromHyperverge(
		txnId: string,
		actorUserId: string,
		opts: { manualDeclineReason?: ManualDeclineReason } = {}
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

		const logs = await this.readLogs(transactionId, repairArtifacts)
		if (!logs) return { result: "not_found" }

		if (repairArtifacts) {
			await this.rateLimit.check(hypervergeAdminSyncKey(txn.id), {
				limit: 1,
				windowMs: HYPERVERGE_ADMIN_SYNC_WINDOW_MS,
				message: "This case was synced moments ago. Try again in a minute.",
			})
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

		// Superadmin must choose face-dedupe vs plain decline before we apply a manual decline.
		// Do not rate-limit this probe so the confirm call can apply immediately after.
		if (manualReviewDecision(hyperStatus) === "declined" && !opts.manualDeclineReason) {
			this.log.log(
				`HV_ADMIN_SYNC_NEEDS_DECLINE_REASON transactionId=${transactionId} status=${hyperStatus}`
			)
			return { result: "needs_decline_reason", status: hyperStatus ?? "manually_declined" }
		}

		await this.rateLimit.check(hypervergeAdminSyncKey(txn.id), {
			limit: 1,
			windowMs: HYPERVERGE_ADMIN_SYNC_WINDOW_MS,
			message: "This case was synced moments ago. Try again in a minute.",
		})

		await this.webhook.handleVerifiedJsonPayload(
			{ transactionId, applicationStatus: hyperStatus, status: hyperStatus },
			{
				adminSync: true,
				origin: "admin_sync",
				keepResultsSnapshot: true,
				logsReady: true,
				...(opts.manualDeclineReason ? { manualDeclineReason: opts.manualDeclineReason } : {}),
			}
		)

		await this.audit(actorUserId, txn.id, "admin_hyperverge_review_synced", {
			transactionId,
			applicationStatus: hyperStatus,
			...(opts.manualDeclineReason ? { manualDeclineReason: opts.manualDeclineReason } : {}),
		})
		this.log.log(`HV_ADMIN_SYNC_APPLIED transactionId=${transactionId} status=${hyperStatus}`)
		if (txn.status === "started" && mapped === "needs_review") {
			return { result: "still_review", status: hyperStatus ?? "needs_review" }
		}
		return { result: "applied", status: hyperStatus ?? "unknown" }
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
				retryNotFound: true,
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
		actorUserId: string,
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

	/**
	 * Super admin approves a KYC record that was declined (automatically or by HyperVerge's
	 * reviewer). The approval is applied through the same decision path as a HyperVerge reviewer
	 * approval synced by an admin (`manually_approved` with `adminSync`), so the user's identity,
	 * realtime update, name review, ENP sync and the Hyper Bot forward all behave exactly as they do
	 * for a normal manual approval. Nothing is sent to or changed on HyperVerge's side; the original
	 * decision is kept in `adminDecisionHistory` and in the audit log with the reason and actor.
	 */
	async approveDeclinedByAdmin(
		txnId: string,
		actorUserId: string,
		reasonInput: string
	): Promise<AdminApproveDeclinedKycResult> {
		const reason = reasonInput.trim()
		if (!reason) {
			throw new ORPCError("BAD_REQUEST", { message: "Enter the reason for approving this KYC." })
		}
		const [txn] = await db
			.select()
			.from(hypervergeTransactions)
			.where(and(eq(hypervergeTransactions.id, txnId), isNull(hypervergeTransactions.deletedAt)))
			.limit(1)
		if (!txn) throw new ORPCError("NOT_FOUND", { message: "KYC record not found" })
		const block = adminKycApproveBlockFor(txn)
		if (block) {
			throw new ORPCError("BAD_REQUEST", { message: adminKycApproveBlockMessage(block) })
		}
		const transactionId = txn.hvTransactionId!.trim()

		const [account] = await db
			.select({ id: users.id, deletedAt: users.deletedAt })
			.from(users)
			.where(eq(users.id, txn.userId))
			.limit(1)
		if (!account || account.deletedAt) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This account is deactivated. Reactivate it first.",
			})
		}
		const { enp, client, target } = await loadKycProfilePair(txn.userId)
		if (!target) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This user has no client or ENP profile to verify.",
			})
		}
		if (enp?.identityStatus === "verified" || client?.identityStatus === "verified") {
			throw new ORPCError("BAD_REQUEST", { message: "This user's identity is already verified." })
		}
		if (kycAttemptPredatesIdentityLapse(txn.createdAt, target.row.identityLastExpiredAt)) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"This attempt is older than the user's last identity reset. Ask them to complete KYC again.",
			})
		}

		await this.rateLimit.check(hypervergeAdminSyncKey(txn.id), {
			limit: 1,
			windowMs: HYPERVERGE_ADMIN_SYNC_WINDOW_MS,
			message: "This case was updated moments ago. Try again in a minute.",
		})

		const now = new Date()
		const previousApplicationStatus = extractHypervergeApplicationStatus(txn.rawResponseJson)
		const previous = {
			previousStatus: txn.status,
			previousApplicationStatus,
			previousReviewedAt: txn.updatedAt ? txn.updatedAt.toISOString() : null,
			previousIdentityStatus: target.row.identityStatus ?? null,
		}
		// Keep the original decision on the record before the approval overwrites its status.
		await db
			.update(hypervergeTransactions)
			.set({
				rawResponseJson: appendAdminDecisionHistory(txn.rawResponseJson, {
					action: "admin_approved",
					...previous,
					appliedStatus: ADMIN_KYC_APPROVE_STATUS,
					actorUserId,
					at: now.toISOString(),
					reason,
				}),
				updatedAt: now,
			})
			.where(eq(hypervergeTransactions.id, txn.id))

		// The same call and options an admin sync of a reviewer approval uses. `origin` labels the
		// Hyper Bot forward once the relay outbox is in; older builds ignore it.
		const applyOptions = {
			adminSync: true,
			keepResultsSnapshot: true,
			logsReady: true,
			deferSideEffects: true,
			origin: "admin_action" as const,
		}
		await this.webhook.handleVerifiedJsonPayload(
			{
				transactionId,
				applicationStatus: ADMIN_KYC_APPROVE_STATUS,
				status: ADMIN_KYC_APPROVE_STATUS,
			},
			applyOptions
		)

		const after = await loadKycProfilePair(txn.userId)
		const identityStatus = after.target?.row.identityStatus ?? "unknown"
		await this.audit(actorUserId, txn.id, ADMIN_KYC_APPROVE_AUDIT_EVENT, {
			targetUserId: txn.userId,
			transactionId,
			reason,
			...previous,
			appliedStatus: ADMIN_KYC_APPROVE_STATUS,
			identityStatus,
		})
		this.log.log(
			`HV_ADMIN_APPROVE_APPLIED transactionId=${transactionId} previous=${previousApplicationStatus ?? txn.status} identityStatus=${identityStatus}`
		)
		return {
			ok: true,
			id: txn.id,
			status: ADMIN_KYC_APPROVE_STATUS,
			previousStatus: previousApplicationStatus,
			identityStatus,
			approvedAt: now.toISOString(),
			approvedByUserId: actorUserId,
		}
	}
}
