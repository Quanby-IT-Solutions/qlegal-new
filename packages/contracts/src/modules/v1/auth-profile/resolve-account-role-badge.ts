import type { AccountRoleBadge } from "../shared/enums.js"

function hasCredential(value: string | null | undefined): boolean {
	return String(value ?? "").trim().length > 0
}

function isCommissionBlockedForBadge(input: {
	scCommissionStatus?: string | null
	commissionValidUntil?: Date | string | null
	now?: Date
}): boolean {
	const sc = String(input.scCommissionStatus ?? "")
		.trim()
		.toLowerCase()
	if (
		sc === "inactive" ||
		sc === "cancelled" ||
		sc === "canceled" ||
		sc === "revoked" ||
		sc === "disqualified" ||
		sc === "suspended" ||
		sc === "unknown"
	) {
		return true
	}

	const raw = input.commissionValidUntil
	if (raw === null || raw === undefined || raw === "") return false
	const end = raw instanceof Date ? raw : new Date(raw)
	if (Number.isNaN(end.getTime())) return false
	const now = input.now ?? new Date()
	const endOfDay = new Date(end)
	endOfDay.setUTCHours(23, 59, 59, 999)
	return endOfDay.getTime() < now.getTime()
}

/**
 * Derive the Client / Lawyer / ENP display badge.
 *
 * - Client — has not applied as ENP
 * - Lawyer — completed the certification course but has not received commission-certificate approval,
 *   or cannot notarize yet. Consultation-only accounts.
 * - ENP — has an approved commission certificate, complete credentials, and a non-blocked commission window
 */
export function resolveAccountRoleBadge(input: {
	hasEnpProfile: boolean
	/** IBP roll number from `enp_profiles.roll_no` / profile `rollNumber` */
	rollNumber?: string | null
	/** NPN commission number from `enp_profiles.npn_commission_no` / profile `commissionNumber` */
	npnCommissionNo?: string | null
	/** Course completion is required before an applicant can be shown as a lawyer. */
	courseCompletedAt?: Date | string | null
	/** Superadmin-reviewed commission certificate status. */
	commissionCertificateStatus?: "none" | "pending" | "approved" | "rejected" | null
	scCommissionStatus?: string | null
	commissionValidUntil?: Date | string | null
	/** `enp_profiles.lawyer_verification_status`. Starting ENP setup does not set this. */
	lawyerVerificationStatus?: "none" | "pending" | "approved" | "rejected" | null
	now?: Date
}): AccountRoleBadge {
	if (!input.hasEnpProfile) return "client"
	if (!input.courseCompletedAt) return "client"
	if (input.commissionCertificateStatus !== "approved") return "lawyer"

	const hasRoll = hasCredential(input.rollNumber)
	const hasNpn = hasCredential(input.npnCommissionNo)
	const commissionBlocked = isCommissionBlockedForBadge({
		scCommissionStatus: input.scCommissionStatus,
		commissionValidUntil: input.commissionValidUntil,
		now: input.now,
	})

	if (hasRoll && hasNpn && !commissionBlocked) return "enp"
	if (input.lawyerVerificationStatus === "approved") return "lawyer"
	if (hasRoll && hasNpn) return "lawyer"

	return "client"
}
