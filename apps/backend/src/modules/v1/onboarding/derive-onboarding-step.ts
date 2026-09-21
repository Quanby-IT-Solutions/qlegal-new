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

/** ENP certification path finished — user may use ENP dashboard and API role. KYC is optional via Profile. */
export function isEnpOnboardingComplete(enp: EnpRow | undefined): boolean {
	if (!enp) return false
	if (!isEnpPracticeProfileComplete(enp)) return false
	if (!enp.courseCompletedAt) return false
	if (isLmsCertificationPath()) return true
	if (enp.certificateStatus === "none") return false
	return true
}

function deriveEnpOnboardingStep(enp: EnpRow): OnboardingStep {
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
 * Where a client-only account stands in Annex A (`QA-ONB-2`).
 *
 * **This was `complete`, unconditionally.** The `client_profiles` row is written at sign-up,
 * so every client account was reported finished before it had photographed anything:
 * `/onboarding/progress` answered `{"isComplete":true}` while `/profile/me` — from this same
 * function — answered `"identityStatus":"unverified"` in the same response.
 *
 * It is not cosmetic. ONB-11 asks this on every launch so that a reinstall or a second
 * device resumes where the user left off, and the client maps a finished stage to Annex A
 * screen 10. Always answering finished made server-side resume impossible for the app's
 * main user type, and a user killed on screen 7 relaunched onto the home page with identity
 * verification half done and nothing asking them to finish it.
 */
function deriveClientOnboardingStep(
	client: typeof clientProfiles.$inferSelect
): OnboardingStep {
	switch (client.identityStatus) {
		case "verified":
			return "complete"
		// Submitted, with a human still looking. `identity_verification` would send the user
		// back to re-photograph an ID they have already given, and `complete` would claim an
		// outcome nobody has decided yet.
		case "pending":
			return "review"
		default:
			return "identity_verification"
	}
}

/**
 * Single source of truth for `/profile/me` and `/onboarding/progress`.
 * Client accounts run Annex A's identity gate; see [deriveClientOnboardingStep].
 * ENP path runs only when `enp_profiles` exists and certification is incomplete.
 */
export function deriveOnboardingStep(
	enp: EnpRow | undefined,
	client: typeof clientProfiles.$inferSelect | undefined
): OnboardingStep {
	if (!enp && !client) return "profile"

	if (client && !enp) return deriveClientOnboardingStep(client)

	if (enp) {
		return deriveEnpOnboardingStep(enp)
	}

	return "complete"
}
