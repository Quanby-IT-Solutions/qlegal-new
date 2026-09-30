/**
 * Profiles enrolled in HyperVerge dedupe re-prove identity with face auth on every liveness check.
 */
export function isDedupeEnrolled(profile: {
	hypervergeDedupeEnrolledAt?: Date | null
	hypervergeDedupeUid?: string | null
}): boolean {
	return Boolean(profile.hypervergeDedupeEnrolledAt && profile.hypervergeDedupeUid?.trim())
}
