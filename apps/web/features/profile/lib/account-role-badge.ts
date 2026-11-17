import { isConsultationOnly, type AccountRoleBadge } from "@repo/contracts"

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
 * Approved lawyer verification is Lawyer before the course. After the course, ENP
 * requires an approved commission certificate, Roll Number, NPN, and an open commission.
 */
export function resolveProfileAccountRoleBadge(profile: {
	accountRoleBadge?: AccountRoleBadge
	role?: string
	hasEnpProfile?: boolean
	rollNumber?: string | null
	commissionNumber?: string | null
	courseCompletedAt?: string | null
	commissionCertificateStatus?: "none" | "pending" | "approved" | "rejected" | "revoked" | null
	commissionValidation?: { blocked?: boolean } | null
	commissionExpiry?: string | null
	lawyerVerificationStatus?: "none" | "pending" | "approved" | "rejected" | null
}): AccountRoleBadge {
	if (profile.accountRoleBadge) return profile.accountRoleBadge
	if (!profile.hasEnpProfile) return "client"
	if (!profile.courseCompletedAt) {
		return profile.lawyerVerificationStatus === "approved" ? "lawyer" : "client"
	}
	if (profile.commissionCertificateStatus !== "approved") return "lawyer"
	const hasRoll = Boolean(profile.rollNumber?.trim())
	const hasNpn = Boolean(profile.commissionNumber?.trim())
	if (!hasRoll || !hasNpn) return "lawyer"
	if (profile.commissionValidation?.blocked) return "lawyer"
	return "enp"
}

/**
 * Label check ("is this account shown as Lawyer?"). Don't use it for gating: T-008 §3.7 moved
 * consultation-only gating to `isConsultationOnlyAccount` (capability, not label).
 */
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

/**
 * T-008 §3.7: ENP portal gating. Has an ENP profile but can't notarize right now, so the portal
 * offers consultations only. Reads the server-computed `notarization` capability; a stale cached
 * payload without it falls back to the old label rule.
 */
export function isConsultationOnlyAccount(
	profile:
		| {
				accountRoleBadge?: AccountRoleBadge
				role?: string
				hasEnpProfile?: boolean
				rollNumber?: string | null
				commissionNumber?: string | null
				commissionValidation?: { blocked?: boolean } | null
				notarization?: { available: boolean } | null
		  }
		| null
		| undefined
): boolean {
	if (!profile) return false
	if (!profile.notarization) return isLawyerAccount(profile)
	return isConsultationOnly(profile)
}

export function isConsultationOnlyPurpose(
	purpose: string | null | undefined
): purpose is "consultation" {
	return (purpose ?? "notarization") === "consultation"
}
