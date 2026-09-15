/**
 * Copy for users whose identity verification lapsed after the configured validity window
 * (see `UserProfile.identityVerificationValidityDays`).
 */
export function identityExpiryRenewalTitle(validityDays: number): string {
	return `${validityDays}-day verification period ended`
}

export function identityExpiryRenewalDescription(validityDays: number): string {
	return `For security and to align with our verification provider's data retention, identity checks are only considered valid for about ${validityDays} days. Your previous verification period has ended, so we need a fresh verification.`
}

export function identityExpiryRenewalBannerMessage(validityDays: number): string {
	return `Your identity verification period (${validityDays} days) has ended. Complete HyperVerge identity verification again to continue using bookings and meetings.`
}
