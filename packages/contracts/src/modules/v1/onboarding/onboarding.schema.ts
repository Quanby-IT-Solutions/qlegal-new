import { z } from "zod"

import { OnboardingStepEnum } from "../shared/enums.js"

export const OnboardingProgressSchema = z.object({
	currentStep: OnboardingStepEnum,
	completedSteps: z.array(OnboardingStepEnum),
	isComplete: z.boolean(),
})

export const SubmitOnboardingStepSchema = z.object({
	step: OnboardingStepEnum,
	data: z.record(z.string(), z.unknown()),
})

export const OnboardingStepResultSchema = z.object({
	step: OnboardingStepEnum,
	success: z.boolean(),
	nextStep: OnboardingStepEnum.nullable(),
	message: z.string().optional(),
})

export type OnboardingProgress = z.infer<typeof OnboardingProgressSchema>
export type SubmitOnboardingStep = z.infer<typeof SubmitOnboardingStepSchema>
export type OnboardingStepResult = z.infer<typeof OnboardingStepResultSchema>
