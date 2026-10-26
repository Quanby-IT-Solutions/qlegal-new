import type { AccountRoleBadge } from "@repo/contracts"

/** Short UI label for the Client / Lawyer / ENP account badge. */
export function accountRoleBadgeLabel(badge: AccountRoleBadge): string {
	switch (badge) {
		case "enp":
			return "ENP"
		case "lawyer":
			return "Lawyer"
		case "client":
			return "Client"
	}
}

/** Longer settings / profile copy for the account badge. */
export function accountRoleBadgeLongLabel(badge: AccountRoleBadge): string {
	switch (badge) {
		case "enp":
			return "Electronic Notary Public"
		case "lawyer":
			return "Lawyer"
		case "client":
			return "Client"
	}
}

/**
 * Prefer API `accountRoleBadge` when present; fall back for stale cached payloads.
 * Starting ENP setup stays Client. Lawyer requires an approved verification, or
 * Roll Number + NPN with a blocked commission.
 */
export function resolveProfileAccountRoleBadge(profile: {
	accountRoleBadge?: AccountRoleBadge
	role?: string
	hasEnpProfile?: boolean
	rollNumber?: string | null
	commissionNumber?: string | null
	courseCompletedAt?: string | null
	commissionCertificateStatus?: "none" | "pending" | "approved" | "rejected" | null
	commissionValidation?: { blocked?: boolean } | null
	commissionExpiry?: string | null
	lawyerVerificationStatus?: "none" | "pending" | "approved" | "rejected" | null
}): AccountRoleBadge {
	if (profile.accountRoleBadge) return profile.accountRoleBadge
	if (!profile.hasEnpProfile) return "client"
	if (!profile.courseCompletedAt) return "client"
	if (profile.commissionCertificateStatus !== "approved") return "lawyer"
	const hasRoll = Boolean(profile.rollNumber?.trim())
	const hasNpn = Boolean(profile.commissionNumber?.trim())
	if (hasRoll && hasNpn && !profile.commissionValidation?.blocked) return "enp"
	if (profile.lawyerVerificationStatus === "approved") return "lawyer"
	if (hasRoll && hasNpn) return "lawyer"
	return "client"
}

/** Lawyer accounts stay on the ENP shell but are consultation-only. */
export function isLawyerAccount(
	profile:
		| {
				accountRoleBadge?: AccountRoleBadge
				role?: string
				hasEnpProfile?: boolean
				rollNumber?: string | null
				commissionNumber?: string | null
				commissionValidation?: { blocked?: boolean } | null
		  }
		| null
		| undefined
): boolean {
	if (!profile) return false
	return resolveProfileAccountRoleBadge(profile) === "lawyer"
}

export function isConsultationOnlyPurpose(
	purpose: string | null | undefined
): purpose is "consultation" {
	return (purpose ?? "notarization") === "consultation"
}
