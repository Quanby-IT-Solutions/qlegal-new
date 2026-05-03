import { Injectable } from "@nestjs/common"

const STEP_ORDER = ["profile", "identity_verification", "certificate_upload", "commission_details", "review", "complete"] as const

@Injectable()
export class OnboardingService {
	private completedSteps: (typeof STEP_ORDER)[number][] = ["profile"]
	private currentStep: (typeof STEP_ORDER)[number] = "identity_verification"

	getProgress() {
		return {
			currentStep: this.currentStep,
			completedSteps: [...this.completedSteps],
			isComplete: this.currentStep === "complete",
		}
	}

	submitStep(step: string, _data: Record<string, unknown>) {
		const stepTyped = step as (typeof STEP_ORDER)[number]
		if (!this.completedSteps.includes(stepTyped)) {
			this.completedSteps.push(stepTyped)
		}
		const idx = STEP_ORDER.indexOf(stepTyped)
		const nextStep = idx < STEP_ORDER.length - 1 ? STEP_ORDER[idx + 1]! : "complete" as const
		this.currentStep = nextStep
		return {
			step: stepTyped,
			success: true,
			nextStep: nextStep === "complete" ? null : nextStep,
			message: `Step "${step}" completed successfully.`,
		}
	}
}
