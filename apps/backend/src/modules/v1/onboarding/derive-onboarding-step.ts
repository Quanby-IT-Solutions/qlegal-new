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
 * `certificate_status = certified` only means the QLearn course is done (Lawyer), so it
 * no longer grants ENP on its own.
 */
function hasApprovedCommissionCertificate(enp: EnpRow): boolean {
	return enp.commissionCertificateStatus === "approved"
}

/** ENP certification path finished — approved upload or legacy certified status grants ENP. */
export function isEnpOnboardingComplete(enp: EnpRow | undefined): boolean {
	if (!enp) return false
	return hasApprovedCommissionCertificate(enp)
}

function deriveEnpOnboardingStep(enp: EnpRow): OnboardingStep {
	if (hasApprovedCommissionCertificate(enp)) return "complete"
	// Commissioned applicants skip practice/QLearn/Commission steps while their certificate is reviewed.
	if (enp.commissionCertificateStatus === "pending") return "review"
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
