import { Injectable } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { eq } from "drizzle-orm"

import { clientProfiles, enpProfiles, hypervergeTransactions } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { V1Outputs } from "@/config/contract-types"

import { HypervergeClient } from "@/services/hyperverge/hyperverge.client"

const STEP_ORDER = [
	"profile",
	"identity_verification",
	"certificate_upload",
	"commission_details",
	"review",
	"complete",
] as const

type OnboardingStepKey = (typeof STEP_ORDER)[number]
type OnboardingProgressDto = V1Outputs["onboarding"]["progress"]
type StartAttemptDto = V1Outputs["onboarding"]["startHypervergeAttempt"]

function deriveCurrentStep(
	enp: typeof enpProfiles.$inferSelect | undefined,
	client: typeof clientProfiles.$inferSelect | undefined
): OnboardingStepKey {
	if (!enp && !client) return "profile"
	if (client) return "complete"
	if (!enp) return "profile"
	if (enp.identityStatus === "pending" || enp.identityStatus === "failed") return "identity_verification"
	if (enp.certificateStatus === "none") return "certificate_upload"
	if (!enp.npnCommissionNo) return "commission_details"
	return "complete"
}

function completedStepsBefore(current: OnboardingStepKey): OnboardingStepKey[] {
	const idx = STEP_ORDER.indexOf(current)
	if (idx <= 0) return []
	return STEP_ORDER.slice(0, idx) as OnboardingStepKey[]
}

@Injectable()
export class OnboardingService {
	constructor(private readonly hypervergeClient: HypervergeClient) {}

	async getProgress(userId: string): Promise<OnboardingProgressDto> {
		const [enpRow] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		const [clientRow] = await db.select().from(clientProfiles).where(eq(clientProfiles.userId, userId)).limit(1)

		const currentStep = deriveCurrentStep(enpRow, clientRow)
		return {
			currentStep,
			completedSteps: completedStepsBefore(currentStep),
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
				message: "Identity verification is completed via the Hyperverge SDK and server webhook; use startHypervergeAttempt then wait for verification.",
			})
		}

		if (stepTyped === "profile") {
			const [enpRow] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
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

		throw new ORPCError("NOT_IMPLEMENTED", {
			message: "This onboarding step is driven by other modules (certification, commission, etc.).",
		})
	}

	async startHypervergeAttempt(userId: string): Promise<StartAttemptDto> {
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		if (!enp) {
			throw new ORPCError("FORBIDDEN", { message: "Only ENP accounts can start identity verification." })
		}

		const attempt = await this.hypervergeClient.startAttempt(userId)
		const now = new Date()

		await db.insert(hypervergeTransactions).values({
			userId,
			hvTransactionId: attempt.transactionId,
			status: "started",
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
}
