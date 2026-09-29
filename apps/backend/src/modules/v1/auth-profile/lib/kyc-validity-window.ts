import { env } from "@/config/env.config"

export function kycValidityMs(): number {
	const days = Number(env.KYC_VERIFICATION_VALIDITY_DAYS)
	const safeDays = Number.isFinite(days) && days > 0 ? days : 14
	return safeDays * 24 * 60 * 60 * 1000
}

/**
 * Profiles enrolled in HyperVerge dedupe re-prove identity with face auth on every liveness check,
 * so the time-based KYC window no longer applies to them (government-ID expiry still does).
 */
export function isDedupeEnrolled(profile: {
	hypervergeDedupeEnrolledAt?: Date | null
	hypervergeDedupeUid?: string | null
}): boolean {
	return Boolean(profile.hypervergeDedupeEnrolledAt && profile.hypervergeDedupeUid?.trim())
}

/** True when `verifiedAt` is still inside the KYC window, or the profile is dedupe-enrolled. */
export function isInsideKycValidityWindow(
	verifiedAt: Date | null,
	profile: { hypervergeDedupeEnrolledAt?: Date | null; hypervergeDedupeUid?: string | null },
	now = new Date()
): boolean {
	if (isDedupeEnrolled(profile)) return true
	if (!verifiedAt) return false
	return now.getTime() - verifiedAt.getTime() < kycValidityMs()
}
