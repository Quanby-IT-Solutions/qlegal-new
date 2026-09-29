import type { UserProfile } from "@repo/contracts"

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

export const FLOW_UPGRADE_RENEWAL_TITLE = "Please verify your identity again"

export const FLOW_UPGRADE_RENEWAL_DESCRIPTION =
	"We've implemented a new flow for identity verification. Please complete identity verification one more time. After this, your face is used to confirm it's you during liveness checks, so you won't need to re-verify every few days."

export const FLOW_UPGRADE_RENEWAL_BANNER_MESSAGE =
	"We've implemented a new flow for identity verification. Verify your identity again to keep using bookings and meetings."

export type IdentityRenewalCopy = {
	title: string
	description: string
	bannerMessage: string
}

/** Renewal copy for why identity must be verified again: new verification flow or lapsed validity window. */
export function identityRenewalCopy(
	profile: Pick<UserProfile, "identityReverifyReason" | "identityVerificationValidityDays">
): IdentityRenewalCopy {
	if (profile.identityReverifyReason === "flow_upgrade") {
		return {
			title: FLOW_UPGRADE_RENEWAL_TITLE,
			description: FLOW_UPGRADE_RENEWAL_DESCRIPTION,
			bannerMessage: FLOW_UPGRADE_RENEWAL_BANNER_MESSAGE,
		}
	}
	const days = profile.identityVerificationValidityDays
	return {
		title: identityExpiryRenewalTitle(days),
		description: identityExpiryRenewalDescription(days),
		bannerMessage: identityExpiryRenewalBannerMessage(days),
	}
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
