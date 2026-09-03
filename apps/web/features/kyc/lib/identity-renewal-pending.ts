import type { UserProfile } from "@repo/contracts"

/** True when the configured KYC validity window lapsed and the user must re-verify. */
export function isIdentityRenewalPending(
	profile: Pick<UserProfile, "identityStatus" | "identityLastExpiredAt"> | null | undefined
): boolean {
	if (!profile || profile.identityStatus !== "unverified") return false
	const expiredAt = profile.identityLastExpiredAt
	if (expiredAt === null || expiredAt === undefined) return false
	return String(expiredAt).length > 0
}

export function identityRenewalProfileRoles(profile: UserProfile | null | undefined): boolean {
	return profile?.role === "enp" || profile?.role === "client"
}
