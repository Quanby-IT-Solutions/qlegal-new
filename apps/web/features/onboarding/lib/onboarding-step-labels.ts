import type { UserProfile } from "@repo/contracts"

export const ONBOARDING_STEP_LABEL: Record<UserProfile["onboardingStep"], string> = {
	profile: "Choose role",
	client_profile: "Contact details",
	professional_profile: "Practice profile",
	identity_verification: "KYC",
	certification_course: "Course",
	certificate_upload: "Certification exam",
	commission_details: "Commission",
	review: "Final review",
	complete: "Done",
}

const CLIENT_FLOW_DISPLAY: UserProfile["onboardingStep"][] = ["profile", "client_profile", "identity_verification"]

const ENP_FLOW_DISPLAY: UserProfile["onboardingStep"][] = [
	"profile",
	"professional_profile",
	"identity_verification",
	"certification_course",
	"certificate_upload",
	"commission_details",
]

export function onboardingCurrentHeadline(
	step: UserProfile["onboardingStep"],
	role: UserProfile["role"]
): string {
	if (step === "profile") return "Choose your workspace"
	if (step === "client_profile") return "How can we reach you?"
	if (step === "professional_profile") return "Your practice details"
	if (step === "identity_verification") return "Identity verification"
	if (step === "certification_course") return "Certification course"
	if (step === "certificate_upload") return "Certification exam"
	if (step === "commission_details") return "Notary commission"
	if (step === "review") return "Review and finish"
	if (step === "complete") return role === "client" ? "You're all set" : "You're ready to practice"
	return "Continue setup"
}

export function onboardingCurrentSupportingCopy(
	step: UserProfile["onboardingStep"],
	_role: UserProfile["role"]
): string {
	if (step === "profile") {
		return "Select Attorney / ENP if you perform electronic notarizations, or Client if you need a notary."
	}
	if (step === "client_profile") {
		return "We use your phone for appointment updates. Organization and title are optional."
	}
	if (step === "professional_profile") {
		return "Add your roll number, commission expiry, jurisdiction, and office address as used for Philippine ENP records."
	}
	if (step === "identity_verification") {
		return "Upload your national ID and complete HyperVerge liveness. You can skip for now and finish later from the dashboard."
	}
	if (step === "certification_course") {
		return "Work through the five modules (nine lessons), then take the multiple-choice certification exam."
	}
	if (step === "certificate_upload") {
		return "Fifty questions from the attorney pool, shuffled each attempt — passing score 70% (35/50). Failed attempts require a ₱500 retake payment."
	}
	if (step === "commission_details") {
		return "Add commission details in your profile so clients can book you as certified."
	}
	return ""
}

/**
 * Stepper model: before role selection we only show one step. After that, client vs ENP tracks diverge.
 */
export function resolveOnboardingStepper(profile: UserProfile): {
	steps: { key: string; label: string }[]
	currentIndex: number
	stepCountLabel: string
} {
	if (profile.onboardingStep === "profile") {
		return {
			steps: [{ key: "profile", label: ONBOARDING_STEP_LABEL.profile }],
			currentIndex: 0,
			stepCountLabel: "Step 1 — choose your role",
		}
	}

	if (profile.role === "client") {
		const steps = CLIENT_FLOW_DISPLAY.map(s => ({
			key: s,
			label: ONBOARDING_STEP_LABEL[s],
		}))
		let idx = CLIENT_FLOW_DISPLAY.indexOf(profile.onboardingStep)
		if (idx < 0) idx = 0
		return {
			steps,
			currentIndex: idx,
			stepCountLabel: `Step ${idx + 1} of ${steps.length}`,
		}
	}

	const steps = ENP_FLOW_DISPLAY.map(s => ({
		key: s,
		label: ONBOARDING_STEP_LABEL[s],
	}))
	let idx = ENP_FLOW_DISPLAY.indexOf(profile.onboardingStep)
	if (profile.onboardingStep === "review") idx = ENP_FLOW_DISPLAY.length - 1
	if (idx < 0) idx = 0
	return {
		steps,
		currentIndex: idx,
		stepCountLabel: `Step ${idx + 1} of ${steps.length}`,
	}
}
