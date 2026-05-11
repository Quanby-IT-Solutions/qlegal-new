import { Injectable } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { eq } from "drizzle-orm"

import { clientProfiles, enpProfiles, hypervergeTransactions } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { V1Outputs } from "@/config/contract-types"

import { HypervergeClient } from "@/services/hyperverge/hyperverge.client"

import { deriveOnboardingStep } from "./derive-onboarding-step"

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

/** Pre-role-bootstrap: only `profile` applies. */
const FLOW_PRE_PROFILE = ["profile"] as const satisfies readonly OnboardingStepKey[]
const FLOW_CLIENT = ["profile", "client_profile", "complete"] as const satisfies readonly OnboardingStepKey[]
const FLOW_ENP = [
	"profile",
	"professional_profile",
	"identity_verification",
	"certification_course",
	"certificate_upload",
	"commission_details",
	"complete",
] as const satisfies readonly OnboardingStepKey[]

function progressFlow(
	enp: typeof enpProfiles.$inferSelect | undefined,
	client: typeof clientProfiles.$inferSelect | undefined
): readonly OnboardingStepKey[] {
	if (!enp && !client) return FLOW_PRE_PROFILE
	if (client && !enp) return FLOW_CLIENT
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
	constructor(private readonly hypervergeClient: HypervergeClient) {}

	async getProgress(userId: string): Promise<OnboardingProgressDto> {
		const [enpRow] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		const [clientRow] = await db.select().from(clientProfiles).where(eq(clientProfiles.userId, userId)).limit(1)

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
				message: "Identity verification is completed via the Hyperverge SDK and server webhook; use startHypervergeAttempt then wait for verification.",
			})
		}

		if (stepTyped === "profile") {
			const [enpRow] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
			const [clientRow] = await db.select().from(clientProfiles).where(eq(clientProfiles.userId, userId)).limit(1)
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
			const [c] = await db.select().from(clientProfiles).where(eq(clientProfiles.userId, userId)).limit(1)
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

	async skipEnpKyc(userId: string) {
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		if (!enp) {
			throw new ORPCError("FORBIDDEN", { message: "Only ENP accounts can update KYC onboarding." })
		}
		const step = deriveOnboardingStep(enp, undefined)
		if (step !== "identity_verification") {
			throw new ORPCError("BAD_REQUEST", { message: `KYC skip is only available during identity verification (current: ${step}).` })
		}
		const now = new Date()
		await db
			.update(enpProfiles)
			.set({ kycSkippedAt: now, updatedAt: now })
			.where(eq(enpProfiles.userId, userId))
		const next = deriveOnboardingStep(
			{ ...enp, kycSkippedAt: now },
			undefined
		) as OnboardingStepKey
		return { success: true as const, onboardingStep: next }
	}

	async completeCertificationCourse(userId: string) {
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		if (!enp) {
			throw new ORPCError("FORBIDDEN", { message: "Only ENP accounts can complete the certification course." })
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
}
