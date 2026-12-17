import { Injectable, Logger } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { ORPCError } from "@orpc/server"
import { and, eq } from "drizzle-orm"

import {
	auditEvents,
	clientProfiles,
	enpProfiles,
	hypervergeTransactions,
	users,
} from "@repo/db/schema"

import { HypervergeKycLogsService } from "@/services/hyperverge/hyperverge-kyc-logs.service"
import {
	isLivenessWorkflowKind,
	workflowKindFromTxnRaw,
} from "@/services/hyperverge/hyperverge-workflow"
import { HypervergeClient } from "@/services/hyperverge/hyperverge.client"
import { db } from "@/common/database/database.client"
import type { V1Outputs } from "@/config/contract-types"
import { expireIdentityIfNeeded } from "@/modules/v1/auth-profile/lib/expire-enp-identity-if-needed"
import {
	resolveEffectiveIdentityStatus,
	type IdentityStatusProfile,
} from "@/modules/v1/auth-profile/lib/resolve-effective-identity-status"
import { isIdentityVerificationStillEffective } from "@/modules/v1/auth-profile/lib/sync-enp-identity-from-client"
import { IntegrationService } from "@/modules/v1/integration/integration.service"

import { deriveOnboardingStep } from "./derive-onboarding-step"
import { scheduleHyperbotForwardForDecision } from "./hyperbot-forward-outbox"
import { forwardDecisionFor } from "./hyperbot-kyc-forward"
import { mapHypervergeStatusToDbStatus } from "./hyperverge-status-mapping"
import { dedupeReviewDecisionFromTxnRaw } from "./lib/apply-dedupe-outcome-from-kyc"
import { applyStaleIdentityFromHypervergeOutcome } from "./lib/apply-stale-identity-from-hyperverge"
import {
	healDisplayedIdentityFromSiblingReview,
	KYC_AWAITING_REVIEW_MESSAGE,
	KYC_DUPLICATE_IDENTITY_MESSAGE,
	persistDisplayedKycIdentity,
	resolveDisplayedKycTarget,
} from "./lib/displayed-kyc-identity"
import { extractHypervergeApplicationStatus } from "./lib/extract-hyperverge-application-status"
import { isHypervergeTxnPermanentlySkipped } from "./lib/hyperverge-txn-not-found"
import {
	identityProfileSetFromUpdate,
	resolveHypervergeIdentityProfileUpdate,
} from "./lib/resolve-hyperverge-identity-profile-update"

const STEP_ORDER = [
	"profile",
	"client_profile",
	"professional_profile",
	"identity_verification",
	"certification_course",
	"certificate_upload",
	"commission_details",
	"review",
	"complete",
] as const

type OnboardingStepKey = (typeof STEP_ORDER)[number]
type OnboardingProgressDto = V1Outputs["onboarding"]["progress"]
type StartAttemptDto = V1Outputs["onboarding"]["startHypervergeAttempt"]
type SdkCallbackDto = V1Outputs["onboarding"]["syncHypervergeSdkCallback"]
type HypervergeSdkConfigDto = V1Outputs["onboarding"]["hypervergeSdkConfig"]

const FLOW_ENP = [
	"professional_profile",
	"certification_course",
	"certificate_upload",
	"commission_details",
	"complete",
] as const satisfies readonly OnboardingStepKey[]

function progressFlow(
	enp: typeof enpProfiles.$inferSelect | undefined,
	client: typeof clientProfiles.$inferSelect | undefined
): readonly OnboardingStepKey[] {
	if (!enp) return ["complete"] as const
	return FLOW_ENP
}

function completedStepsBefore(
	current: OnboardingStepKey,
	flow: readonly OnboardingStepKey[]
): OnboardingStepKey[] {
	const idx = flow.indexOf(current)
	if (idx <= 0) return []
	return flow.slice(0, idx) as OnboardingStepKey[]
}

@Injectable()
export class OnboardingService {
	private readonly log = new Logger(OnboardingService.name)

	constructor(
		private readonly hypervergeClient: HypervergeClient,
		private readonly integration: IntegrationService,
		private readonly kycLogs: HypervergeKycLogsService
	) {}

	/**
	 * HyperVerge needs an ENP or client workspace row. Profile UI can show as Principal
	 * without one (role defaults to client) — create a client profile on demand.
	 */
	private async ensureWorkspaceProfileForKyc(userId: string): Promise<{
		enp: typeof enpProfiles.$inferSelect | undefined
		client: typeof clientProfiles.$inferSelect | undefined
	}> {
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		const [client] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)
		if (enp || client) return { enp, client }

		const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
		if (!userRow || userRow.deletedAt) {
			throw new ORPCError("FORBIDDEN", {
				message: "No workspace profile found for identity verification.",
			})
		}

		const parts = userRow.name.trim().split(/\s+/).filter(Boolean)
		const firstName = parts[0] || "User"
		const lastName = parts.length >= 2 ? (parts[parts.length - 1] ?? ".") : "."
		const middleName = parts.length > 2 ? parts.slice(1, -1).join(" ") : ""
		const now = new Date()
		await db.insert(clientProfiles).values({
			userId,
			firstName,
			middleName,
			lastName,
			createdAt: now,
			updatedAt: now,
		})
		const [created] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)
		return { enp: undefined, client: created }
	}

	async getProgress(userId: string): Promise<OnboardingProgressDto> {
		let [enpRow] = await db
			.select()
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		let [clientRow] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)

		await expireIdentityIfNeeded(userId)
		if (enpRow) {
			;[enpRow] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		}
		if (clientRow) {
			;[clientRow] = await db
				.select()
				.from(clientProfiles)
				.where(eq(clientProfiles.userId, userId))
				.limit(1)
		}

		const currentStep = deriveOnboardingStep(enpRow, clientRow) as OnboardingStepKey
		const flow = progressFlow(enpRow, clientRow)
		return {
			currentStep,
			completedSteps: completedStepsBefore(currentStep, [...flow]),
			isComplete: currentStep === "complete",
		}
	}

	async submitStep(userId: string, step: string, _data: Record<string, unknown>) {
		const progress = await this.getProgress(userId)
		const stepTyped = step as OnboardingStepKey
		if (!STEP_ORDER.includes(stepTyped)) {
			throw new ORPCError("BAD_REQUEST", { message: "Invalid onboarding step" })
		}
		if (stepTyped !== progress.currentStep) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Cannot submit "${stepTyped}" while current step is "${progress.currentStep}"`,
			})
		}

		if (stepTyped === "identity_verification") {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Identity verification is completed via the Hyperverge SDK and server webhook; use startHypervergeAttempt then wait for verification.",
			})
		}

		if (stepTyped === "profile") {
			const [enpRow] = await db
				.select()
				.from(enpProfiles)
				.where(eq(enpProfiles.userId, userId))
				.limit(1)
			const [clientRow] = await db
				.select()
				.from(clientProfiles)
				.where(eq(clientProfiles.userId, userId))
				.limit(1)
			if (clientRow) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Profile bootstrap step applies before a client profile exists.",
				})
			}
			if (!enpRow || !enpRow.firstName?.trim() || !enpRow.lastName?.trim()) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Complete your ENP profile (name) before marking the profile step done.",
				})
			}
			const next = (await this.getProgress(userId)).currentStep
			return {
				step: stepTyped,
				success: true,
				nextStep: next === "complete" ? null : next,
				message: "Profile requirements satisfied.",
			}
		}

		if (stepTyped === "client_profile") {
			const [c] = await db
				.select()
				.from(clientProfiles)
				.where(eq(clientProfiles.userId, userId))
				.limit(1)
			if (!c?.phoneE164?.trim()) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Add a phone number on your profile before continuing.",
				})
			}
			const next = (await this.getProgress(userId)).currentStep
			return {
				step: stepTyped,
				success: true,
				nextStep: next === "complete" ? null : next,
				message: "Client profile complete.",
			}
		}

		throw new ORPCError("NOT_IMPLEMENTED", {
			message: "This onboarding step is driven by other modules (certification, commission, etc.).",
		})
	}

	/**
	 * A submitted KYC still awaiting HyperVerge's decision (review or success promotion) blocks a new
	 * attempt. A transaction HyperVerge no longer knows about never locks the user out.
	 */
	private async assertNoKycAwaitingDecision(
		profile:
			| Pick<typeof enpProfiles.$inferSelect, "identityStatus" | "latestHypervergeTxnId">
			| IdentityStatusProfile
			| undefined
	): Promise<void> {
		if (profile?.identityStatus !== "pending" || !profile.latestHypervergeTxnId) return
		const [txn] = await db
			.select({
				status: hypervergeTransactions.status,
				rawResponseJson: hypervergeTransactions.rawResponseJson,
			})
			.from(hypervergeTransactions)
			.where(eq(hypervergeTransactions.id, profile.latestHypervergeTxnId))
			.limit(1)
		if (!txn || (txn.status !== "needs_review" && txn.status !== "success")) return
		if (isHypervergeTxnPermanentlySkipped(txn.rawResponseJson)) return
		throw new ORPCError("CONFLICT", {
			message: KYC_AWAITING_REVIEW_MESSAGE,
		})
	}

	/**
	 * Gates shared by every identity KYC provider (HyperVerge SDK and the in-house qkyc check):
	 * workspace profile, duplicate block, still-valid verification, and a decision still pending.
	 */
	async assertCanStartIdentityKyc(
		userId: string,
		workflow: "onboarding" = "onboarding"
	): Promise<void> {
		// Downgrade verified+expired-gov-ID before the verified gate so renewed-ID KYC can start.
		await expireIdentityIfNeeded(userId)

		const loaded = await this.ensureWorkspaceProfileForKyc(userId)
		if (!loaded.enp && !loaded.client) {
			throw new ORPCError("FORBIDDEN", {
				message: "No workspace profile found for identity verification.",
			})
		}

		let platformRole: (typeof users.$inferSelect)["platformRole"] = "none"
		if (loaded.enp && loaded.client) {
			const [userRow] = await db
				.select({ platformRole: users.platformRole })
				.from(users)
				.where(eq(users.id, userId))
				.limit(1)
			platformRole = userRow?.platformRole ?? "none"
		}
		const identity = await healDisplayedIdentityFromSiblingReview({
			userId,
			platformRole,
			enp: loaded.enp,
			client: loaded.client,
		})

		if (workflow === "onboarding") {
			// A duplicate block is final. A new attempt must not clear it; the web shows
			// "Identity already registered" and does not offer another try.
			if (
				[loaded.enp, loaded.client, identity.enp, identity.client, identity.displayed].some(
					row => row?.identityReviewReason === "dedupe_match"
				)
			) {
				throw new ORPCError("CONFLICT", {
					message: KYC_DUPLICATE_IDENTITY_MESSAGE,
				})
			}

			const effective = resolveEffectiveIdentityStatus({
				enp: identity.enp,
				client: identity.client,
			})
			const verifiedProfile =
				effective.source === "enp"
					? identity.enp
					: effective.source === "client"
						? identity.client
						: null
			// Still-valid verified KYC blocks a new attempt; expired government ID does not.
			if (
				effective.status === "verified" &&
				(!verifiedProfile || isIdentityVerificationStillEffective(verifiedProfile))
			) {
				throw new ORPCError("CONFLICT", {
					message: "Your identity is already verified.",
				})
			}
			await this.assertNoKycAwaitingDecision(effective.profile ?? identity.displayed)
		}
	}

	async startHypervergeAttempt(
		userId: string,
		workflow: "onboarding" = "onboarding"
	): Promise<StartAttemptDto> {
		await this.assertCanStartIdentityKyc(userId, workflow)

		/** Profile KYC is free for clients and ENPs — Qredits are only consumed by notarization sessions. */

		const attempt = await this.hypervergeClient.startAttempt(userId, workflow)
		const now = new Date()

		await db.insert(hypervergeTransactions).values({
			userId,
			hvTransactionId: attempt.transactionId,
			status: "started",
			rawResponseJson: { workflowKind: workflow, workflowId: attempt.workflowId },
			createdAt: now,
			updatedAt: now,
		})

		return {
			transactionId: attempt.transactionId,
			sdkToken: attempt.sdkToken,
			appId: attempt.appId,
			workflowId: attempt.workflowId,
			sdkVersion: attempt.sdkVersion,
		}
	}

	getHypervergeSdkConfig(workflow: "onboarding" = "onboarding"): HypervergeSdkConfigDto {
		return this.hypervergeClient.workflowMetadata(workflow)
	}

	async syncHypervergeSdkCallback(
		userId: string,
		input: { transactionId: string; status: string }
	): Promise<SdkCallbackDto> {
		const { enp, client } = await this.ensureWorkspaceProfileForKyc(userId)
		if (!enp && !client) {
			throw new ORPCError("FORBIDDEN", {
				message: "No workspace profile found for identity verification.",
			})
		}

		const tid = input.transactionId.trim()
		const [txn] = await db
			.select()
			.from(hypervergeTransactions)
			.where(
				and(
					eq(hypervergeTransactions.hvTransactionId, tid),
					eq(hypervergeTransactions.userId, userId)
				)
			)
			.limit(1)

		if (!txn) {
			throw new ORPCError("NOT_FOUND", { message: "Unknown transaction" })
		}

		const workflowKind = workflowKindFromTxnRaw(txn.rawResponseJson)
		const dbStatus = mapHypervergeStatusToDbStatus(input.status)
		const now = new Date()

		if (txn.sdkCallbackAt && txn.status === dbStatus) {
			await applyStaleIdentityFromHypervergeOutcome({
				userId: txn.userId,
				txnId: txn.id,
				hyperStatus: input.status,
				workflowKind,
				webhookReceivedAt: txn.webhookReceivedAt,
				sdkCallbackAt: txn.sdkCallbackAt,
				now,
			})
			return { ok: true as const }
		}

		const priorRaw = txn.rawResponseJson
		const mergedRaw =
			priorRaw && typeof priorRaw === "object" && !Array.isArray(priorRaw)
				? {
						...(priorRaw as Record<string, unknown>),
						workflowKind,
						sdkCallback: { status: input.status, at: now.toISOString() },
					}
				: { workflowKind, sdkCallback: { status: input.status, at: now.toISOString() } }

		await db.transaction(async tx => {
			await tx
				.update(hypervergeTransactions)
				.set({
					status: dbStatus,
					sdkCallbackAt: now,
					rawResponseJson: mergedRaw,
					updatedAt: now,
				})
				.where(eq(hypervergeTransactions.id, txn.id))

			const [enpRow] = await tx
				.select()
				.from(enpProfiles)
				.where(eq(enpProfiles.userId, txn.userId))
				.limit(1)
			const [clientRow] = await tx
				.select()
				.from(clientProfiles)
				.where(eq(clientProfiles.userId, txn.userId))
				.limit(1)

			if (isLivenessWorkflowKind(workflowKind)) {
				const auditSubOrgId = enpRow?.subOrgId ?? clientRow?.subOrgId ?? null
				await tx.insert(auditEvents).values({
					id: randomUUID(),
					actorUserId: userId,
					subOrgId: auditSubOrgId,
					eventType: "hyperverge_liveness_sdk_callback",
					targetTable: "hyperverge_transactions",
					targetId: txn.id,
					payload: { status: dbStatus, transactionId: tid, workflowKind },
					occurredAt: now,
				})
				return
			}

			const target = await resolveDisplayedKycTarget(txn.userId, enpRow, clientRow, tx)
			if (!target) return
			const profileRow = target.row

			// The webhook owns success: it runs dedupe and promotes `pending` → `verified`.
			const profileUpdate =
				dbStatus === "success" && txn.webhookReceivedAt
					? { apply: false as const, bumpRetake: false }
					: resolveHypervergeIdentityProfileUpdate(input.status, profileRow, {
							workflowKind,
							webhookReceivedAt: txn.webhookReceivedAt,
							sdkCallbackAt: txn.sdkCallbackAt,
							now,
							txnBlockedAsDuplicate:
								dedupeReviewDecisionFromTxnRaw(txn.rawResponseJson) === "rejected",
							successPendingDedupe: true,
							txnCreatedAt: txn.createdAt,
						})

			const auditSubOrgId = profileRow.subOrgId ?? null
			if (profileUpdate.apply) {
				await persistDisplayedKycIdentity(
					target,
					txn.userId,
					txn.id,
					{
						...identityProfileSetFromUpdate(profileUpdate, now),
						latestHypervergeTxnId: txn.id,
						...(profileUpdate.bumpRetake ? { retakeCount: profileRow.retakeCount + 1 } : {}),
					},
					target.kind === "enp" ? clientRow : enpRow,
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
				actorUserId: userId,
				subOrgId: auditSubOrgId,
				eventType: "hyperverge_identity_sdk_callback",
				targetTable: "hyperverge_transactions",
				targetId: txn.id,
				payload: {
					status: dbStatus,
					transactionId: tid,
					identityStatus: profileUpdate.apply ? profileUpdate.identityStatus : "preserved",
				},
				occurredAt: now,
			})
		})

		if (!isLivenessWorkflowKind(workflowKind)) {
			// The applicant closed the SDK: Hyper Bot gets it under its own label, user_cancelled.
			if (forwardDecisionFor(input.status) === "user_cancelled") {
				scheduleHyperbotForwardForDecision(
					{ transactionId: tid, applicationStatus: "user_cancelled", status: input.status },
					"user_cancelled",
					"sdk_callback"
				)
			}
			this.storeResultsAfterSdkClose(tid)
		}

		return { ok: true as const }
	}

	/**
	 * HyperVerge asks for one Output call once the SDK closes; the stored snapshot then serves every
	 * later read until a webhook reports a new decision.
	 */
	private storeResultsAfterSdkClose(transactionId: string): void {
		void this.kycLogs
			.getKycLogs(transactionId)
			.then(logs => this.forwardSdkCloseDecision(transactionId, logs))
			.catch((error: unknown) => {
				this.log.warn(
					`HV_SDK_CLOSE_FETCH_FAILED transactionId=${transactionId}: ${error instanceof Error ? error.message : String(error)}`
				)
			})
	}

	/**
	 * The SDK callback status comes from the browser, so Hyper Bot gets HyperVerge's own status from
	 * the Results just read. While HyperVerge is still deciding, refresh or reconcile forwards it later.
	 */
	private forwardSdkCloseDecision(transactionId: string, logs: unknown): void {
		const hvStatus = extractHypervergeApplicationStatus(logs)
		scheduleHyperbotForwardForDecision(
			{ transactionId, applicationStatus: hvStatus, status: hvStatus },
			hvStatus,
			"sdk_callback"
		)
	}

	async skipEnpKyc(userId: string) {
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		const [client] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)
		const now = new Date()

		if (enp) {
			throw new ORPCError("BAD_REQUEST", {
				message: "ENP identity verification is managed from Profile, not onboarding.",
			})
		}

		if (client) {
			const step = deriveOnboardingStep(undefined, client)
			if (step !== "identity_verification") {
				throw new ORPCError("BAD_REQUEST", {
					message: `KYC skip is only available during identity verification (current: ${step}).`,
				})
			}
			await db
				.update(clientProfiles)
				.set({ kycSkippedAt: now, updatedAt: now })
				.where(eq(clientProfiles.userId, userId))
			const next = deriveOnboardingStep(undefined, {
				...client,
				kycSkippedAt: now,
			}) as OnboardingStepKey
			return { success: true as const, onboardingStep: next }
		}

		throw new ORPCError("FORBIDDEN", { message: "No workspace profile found for KYC onboarding." })
	}

	async completeCertificationCourse(userId: string) {
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		if (!enp) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only ENP accounts can complete the certification course.",
			})
		}
		const step = deriveOnboardingStep(enp, undefined)
		if (step !== "certification_course") {
			throw new ORPCError("BAD_REQUEST", {
				message: `Course completion is only available on the certification course step (current: ${step}).`,
			})
		}
		const now = new Date()
		await db
			.update(enpProfiles)
			.set({ courseCompletedAt: now, updatedAt: now })
			.where(eq(enpProfiles.userId, userId))
		const next = deriveOnboardingStep(
			{ ...enp, courseCompletedAt: now },
			undefined
		) as OnboardingStepKey
		return { success: true as const, onboardingStep: next }
	}

	/** Draft §1–§3 via `IntegrationService.startTraining`. */
	async startQLearnCourse(userId: string) {
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		if (!enp) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only ENP accounts can start the QLearn certification course.",
			})
		}
		const step = deriveOnboardingStep(enp, undefined)
		if (step !== "certification_course") {
			throw new ORPCError("BAD_REQUEST", {
				message: `QLearn course is only available on the certification course step (current: ${step}).`,
			})
		}
		return this.integration.startTraining(userId)
	}
}
