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

/** Badge shown next to a verified identity status. */
export function identityReverificationBadgeLabel(profile: {
	identityDedupeEnrolled?: boolean
	identityVerificationValidityDays: number
}): string {
	return profile.identityDedupeEnrolled
		? "Face authentication — no periodic reverification"
		: `${profile.identityVerificationValidityDays}-day reverification window`
}

export const PENDING_IDENTITY_DESCRIPTION =
	"Your verification is being reviewed. This page updates automatically once it's complete."

export const IDENTITY_DUPLICATE_BLOCKED_TITLE = "Identity already registered"

export const IDENTITY_DUPLICATE_BLOCKED_DESCRIPTION =
	"This identity is already registered to another QLegal account. Each person can verify only one account. You can try again, or contact support if you believe this is a mistake."

export const IDENTITY_DUPLICATE_BLOCKED_BANNER_MESSAGE =
	"Identity verification blocked: this identity is already registered to another QLegal account."

export const IDENTITY_SUPPORT_EMAIL = "support@quanbyit.com"

export function identityDuplicateSupportMailto(reference: string | null | undefined): string {
	const subject = reference
		? `Identity already registered (reference ${reference})`
		: "Identity already registered"
	return `mailto:${IDENTITY_SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`
}
