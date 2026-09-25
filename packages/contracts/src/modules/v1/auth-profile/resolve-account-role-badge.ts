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
 * - Lawyer — applied as ENP but cannot notarize yet (missing Roll Number / NPN,
 *   or commission expired / SC-blocked). Consultation-only accounts.
 * - ENP — applied as ENP with Roll Number + NPN and a non-blocked commission window
 */
export function resolveAccountRoleBadge(input: {
	hasEnpProfile: boolean
	/** IBP roll number from `enp_profiles.roll_no` / profile `rollNumber` */
	rollNumber?: string | null
	/** NPN commission number from `enp_profiles.npn_commission_no` / profile `commissionNumber` */
	npnCommissionNo?: string | null
	scCommissionStatus?: string | null
	commissionValidUntil?: Date | string | null
	now?: Date
}): AccountRoleBadge {
	if (!input.hasEnpProfile) return "client"

	const hasRoll = hasCredential(input.rollNumber)
	const hasNpn = hasCredential(input.npnCommissionNo)
	if (!hasRoll || !hasNpn) return "lawyer"

	if (
		isCommissionBlockedForBadge({
			scCommissionStatus: input.scCommissionStatus,
			commissionValidUntil: input.commissionValidUntil,
			now: input.now,
		})
	) {
		return "lawyer"
	}

	return "enp"
}
