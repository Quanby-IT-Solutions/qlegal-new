import type { UserProfile } from "@repo/contracts"
import type { clientProfiles, enpProfiles } from "@repo/db/schema"

type OnboardingStep = UserProfile["onboardingStep"]
type EnpRow = typeof enpProfiles.$inferSelect

/** QLearn hosts course + Final Quiz; in-app cert exam is for non-LMS onboarding only. */
export function isLmsCertificationPath(): boolean {
	return Boolean(process.env.LMS_INTEGRATION_BASE_URL?.trim())
}
function isEnpPracticeProfileComplete(enp: EnpRow): boolean {
	const displayName = `${enp.firstName ?? ""} ${enp.lastName ?? ""}`.trim()
	return Boolean(displayName) && Boolean(enp.phoneE164?.trim())
}

/**
 * Superadmin approval of the uploaded commission certificate finishes ENP setup immediately.
 * Legacy ENPs certified before that upload flow (`certificate_status = certified`) are treated
 * the same so they are not forced through the new prompt.
 */
function hasApprovedCommissionCertificate(enp: EnpRow): boolean {
	return (
		enp.commissionCertificateStatus === "approved" || enp.certificateStatus === "certified"
	)
}

/** ENP certification path finished — approved upload or legacy certified status grants ENP. */
export function isEnpOnboardingComplete(enp: EnpRow | undefined): boolean {
	if (!enp) return false
	return hasApprovedCommissionCertificate(enp)
}

function deriveEnpOnboardingStep(enp: EnpRow): OnboardingStep {
	if (hasApprovedCommissionCertificate(enp)) return "complete"
	if (!isEnpPracticeProfileComplete(enp)) return "professional_profile"
	if (!enp.courseCompletedAt) return "certification_course"
	if (isLmsCertificationPath()) {
		if (!enp.npnCommissionNo?.trim()) return "commission_details"
		return "complete"
	}
	if (enp.certificateStatus === "none") return "certificate_upload"
	return "complete"
}

/**
 * Single source of truth for `/profile/me` and `/onboarding/progress`.
 * Client-only accounts: always `complete` (no signup onboarding gate).
 * ENP path runs only when `enp_profiles` exists and certification is incomplete.
 */
export function deriveOnboardingStep(
	enp: EnpRow | undefined,
	client: typeof clientProfiles.$inferSelect | undefined
): OnboardingStep {
	if (!enp && !client) return "profile"

	if (client && !enp) return "complete"

	if (enp) {
		return deriveEnpOnboardingStep(enp)
	}

	return "complete"
}
