import type { UserProfile } from "@repo/contracts"
import type { clientProfiles, enpProfiles } from "@repo/db/schema"

type OnboardingStep = UserProfile["onboardingStep"]

function isEnpPracticeProfileComplete(enp: typeof enpProfiles.$inferSelect): boolean {
	return (
		Boolean(enp.phoneE164?.trim()) &&
		Boolean(enp.rollNo?.trim()) &&
		enp.commissionValidUntil != null &&
		Boolean(enp.cityProvince?.trim()) &&
		Boolean(enp.notaryAddress?.trim())
	)
}

function enpKycGateCleared(enp: typeof enpProfiles.$inferSelect): boolean {
	return enp.identityStatus === "verified" || enp.kycSkippedAt != null
}

function clientKycGateCleared(client: typeof clientProfiles.$inferSelect): boolean {
	return client.identityStatus === "verified" || client.kycSkippedAt != null
}

/**
 * Single source of truth for `/profile/me` and `/onboarding/progress`.
 * Client path: role bootstrap → contact intake (phone required) → KYC (or skip) → complete.
 * ENP path: practice profile → KYC (or skip) → certification course → exam → complete.
 * Commission details remain editable in profile as a post-onboarding reminder.
 */
export function deriveOnboardingStep(
	enp: typeof enpProfiles.$inferSelect | undefined,
	client: typeof clientProfiles.$inferSelect | undefined
): OnboardingStep {
	if (!enp && !client) return "profile"
	if (client) {
		if (!client.phoneE164?.trim()) return "client_profile"
		if (!clientKycGateCleared(client)) return "identity_verification"
		return "complete"
	}
	if (!enp) return "profile"

	if (!isEnpPracticeProfileComplete(enp)) return "professional_profile"
	if (!enpKycGateCleared(enp)) return "identity_verification"
	if (!enp.courseCompletedAt) return "certification_course"
	if (enp.certificateStatus === "none") return "certificate_upload"
	return "complete"
}
