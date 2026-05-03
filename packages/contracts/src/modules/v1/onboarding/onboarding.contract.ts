import { oc } from "@orpc/contract"

import {
	OnboardingProgressSchema,
	OnboardingStepResultSchema,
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
}
