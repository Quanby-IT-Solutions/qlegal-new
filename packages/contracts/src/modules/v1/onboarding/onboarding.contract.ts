import { oc } from "@orpc/contract"

import {
	EnpOnboardingGateResponseSchema,
	OnboardingProgressSchema,
	OnboardingStepResultSchema,
	StartHypervergeAttemptResponseSchema,
	SubmitOnboardingStepSchema,
} from "./onboarding.schema.js"

export const onboardingContract = {
	progress: oc
		.route({
			method: "GET",
			path: "/onboarding/progress",
			summary: "Get onboarding progress",
			tags: ["Onboarding"],
		})
		.output(OnboardingProgressSchema),

	submitStep: oc
		.route({
			method: "POST",
			path: "/onboarding/step",
			summary: "Submit an onboarding step",
			tags: ["Onboarding"],
		})
		.input(SubmitOnboardingStepSchema)
		.output(OnboardingStepResultSchema),

	startHypervergeAttempt: oc
		.route({
			method: "POST",
			path: "/onboarding/hyperverge/start",
			summary: "Start a Hyperverge identity attempt (mint SDK token, persist transaction row)",
			tags: ["Onboarding"],
		})
		.output(StartHypervergeAttemptResponseSchema),

	skipEnpKyc: oc
		.route({
			method: "POST",
			path: "/onboarding/enp/kyc/skip",
			summary: "Skip KYC for now (ENP onboarding); complete verification later from the dashboard",
			tags: ["Onboarding"],
		})
		.output(EnpOnboardingGateResponseSchema),

	completeCertificationCourse: oc
		.route({
			method: "POST",
			path: "/onboarding/enp/course/complete",
			summary: "Mark the read-through certification course complete (ENP)",
			tags: ["Onboarding"],
		})
		.output(EnpOnboardingGateResponseSchema),
}
