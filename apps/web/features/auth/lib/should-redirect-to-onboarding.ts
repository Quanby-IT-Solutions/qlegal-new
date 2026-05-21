import type { UserProfile } from "@repo/contracts"

/** Redirect to `/onboarding` only when ENP setup is in progress and not finished. */
export function shouldRedirectToOnboarding(
	profile: Pick<UserProfile, "hasEnpProfile" | "onboardingStep">
): boolean {
	return profile.hasEnpProfile && profile.onboardingStep !== "complete"
}
