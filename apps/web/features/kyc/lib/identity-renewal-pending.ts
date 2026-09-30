import type { UserProfile } from "@repo/contracts"

/**
 * True when the configured KYC validity window lapsed and the user must re-verify.
 * Dedupe-enrolled users have no time-based window, so a stale `identityLastExpiredAt` is ignored.
 */
export function isIdentityRenewalPending(
	profile:
		| Pick<UserProfile, "identityStatus" | "identityLastExpiredAt" | "identityDedupeEnrolled">
		| null
		| undefined
): boolean {
	if (!profile || profile.identityStatus !== "unverified") return false
	if (profile.identityDedupeEnrolled) return false
	const expiredAt = profile.identityLastExpiredAt
	if (expiredAt === null || expiredAt === undefined) return false
	return String(expiredAt).length > 0
}

/** Identity is blocked: the KYC face is already registered to another account. KYC cannot be retried. */
export function isIdentityBlockedAsDuplicate(
	profile: Pick<UserProfile, "identityReviewReason"> | null | undefined
): boolean {
	return profile?.identityReviewReason === "dedupe_match"
}

export function identityRenewalProfileRoles(profile: UserProfile | null | undefined): boolean {
	return profile?.role === "enp" || profile?.role === "client"
}
