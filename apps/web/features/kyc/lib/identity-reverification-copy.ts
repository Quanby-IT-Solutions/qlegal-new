import {
	identitySupportTicketUrl,
	kycDeclinedCustomerMessage,
	kycDuplicateCustomerMessage,
	kycUnderReviewCustomerMessage,
	type KycClientReasonCode,
	type UserProfile,
} from "@repo/contracts"

export const IDENTITY_RENEWAL_TITLE = "Please verify your identity again"

/** Copy for a lapsed verification that isn't the new-flow reset (e.g. an expired government ID). */
export const IDENTITY_RENEWAL_DESCRIPTION =
	"Your identity verification is no longer active. Complete identity verification again to keep using bookings and meetings."

export const IDENTITY_RENEWAL_BANNER_MESSAGE =
	"Your identity verification is no longer active. Verify your identity again to keep using bookings and meetings."

export const FLOW_UPGRADE_RENEWAL_TITLE = IDENTITY_RENEWAL_TITLE

export const FLOW_UPGRADE_RENEWAL_DESCRIPTION =
	"We've implemented a new flow for identity verification. Please complete identity verification one more time. After this, your face is used to confirm it's you during liveness checks."

export const FLOW_UPGRADE_RENEWAL_BANNER_MESSAGE =
	"We've implemented a new flow for identity verification. Verify your identity again to keep using bookings and meetings."

export type IdentityRenewalCopy = {
	title: string
	description: string
	bannerMessage: string
}

/** Renewal copy for why identity must be verified again: new verification flow or a lapsed verification. */
export function identityRenewalCopy(
	profile: Pick<UserProfile, "identityReverifyReason">
): IdentityRenewalCopy {
	if (profile.identityReverifyReason === "flow_upgrade") {
		return {
			title: FLOW_UPGRADE_RENEWAL_TITLE,
			description: FLOW_UPGRADE_RENEWAL_DESCRIPTION,
			bannerMessage: FLOW_UPGRADE_RENEWAL_BANNER_MESSAGE,
		}
	}
	return {
		title: IDENTITY_RENEWAL_TITLE,
		description: IDENTITY_RENEWAL_DESCRIPTION,
		bannerMessage: IDENTITY_RENEWAL_BANNER_MESSAGE,
	}
}

/** Badge shown next to a verified identity status; null when there is nothing to highlight. */
export function identityReverificationBadgeLabel(profile: {
	identityDedupeEnrolled?: boolean
}): string | null {
	return profile.identityDedupeEnrolled ? "Face authentication enabled" : null
}

export const PENDING_IDENTITY_DESCRIPTION = kycUnderReviewCustomerMessage(
	identitySupportTicketUrl()
)

export const IDENTITY_PROCESSING_DESCRIPTION =
	"Your identity verification is still processing. This page updates automatically once it's decided. No action needed."

/**
 * API conflict from `startHypervergeAttempt` when HyperVerge is still deciding.
 * Must match `KYC_AWAITING_REVIEW_MESSAGE` in the onboarding service.
 */
export const KYC_AWAITING_REVIEW_MESSAGE =
	"Your identity verification is being reviewed. You can start a new verification once the review is complete."

export function isKycAwaitingReviewMessage(message: string): boolean {
	return message === KYC_AWAITING_REVIEW_MESSAGE
}

/**
 * API conflict from `startHypervergeAttempt` when effective identity is already verified.
 * Must match the message in `OnboardingService.startHypervergeAttempt`.
 */
export const KYC_ALREADY_VERIFIED_MESSAGE = "Your identity is already verified."

export const KYC_ALREADY_VERIFIED_TOAST_DESCRIPTION =
	"Your status is up to date. You can continue with platform entry."

export function isKycAlreadyVerifiedMessage(message: string): boolean {
	return message === KYC_ALREADY_VERIFIED_MESSAGE
}

export const IDENTITY_DUPLICATE_BLOCKED_TITLE = "Identity already registered"

export function identityDecisionTicketUrl(
	profile?: {
		identityBlockedReference?: string | null
		identityDeclineReason?: string | null
	} | null
): string {
	return identitySupportTicketUrl({
		reference: profile?.identityBlockedReference,
		reasonCode: profile?.identityDeclineReason,
	})
}

export const IDENTITY_DUPLICATE_BLOCKED_DESCRIPTION = kycDuplicateCustomerMessage(
	identitySupportTicketUrl({ reasonCode: "duplicate_account" })
)

export const IDENTITY_DUPLICATE_BLOCKED_BANNER_MESSAGE = kycDuplicateCustomerMessage(
	identitySupportTicketUrl({ reasonCode: "duplicate_account" })
)

export const IDENTITY_SUPPORT_EMAIL = "support@quanbyit.com"

export function identityDuplicateSupportMailto(reference: string | null | undefined): string {
	return identitySupportTicketUrl({ reference, reasonCode: "duplicate_account" })
}

export function declinedIdentityMessage(
	reason: KycClientReasonCode | null | undefined,
	link: string
): string {
	return kycDeclinedCustomerMessage(reason ?? "other", link)
}

/** Notice for the profile card, terms pop-up, toasts, and the gate. */
export function identityCustomerNotice(
	profile:
		| Pick<
				UserProfile,
				| "identityStatus"
				| "identityReviewReason"
				| "identityDeclineReason"
				| "identityPendingKind"
				| "identityBlockedReference"
		  >
		| null
		| undefined
): { kind: "duplicate" | "declined" | "under_review" | "processing"; text: string } | null {
	if (!profile) return null
	const link = identityDecisionTicketUrl(profile)
	const duplicate =
		profile.identityReviewReason === "dedupe_match" ||
		profile.identityDeclineReason === "duplicate_account"
	if (duplicate) return { kind: "duplicate", text: kycDuplicateCustomerMessage(link) }
	if (profile.identityStatus === "rejected") {
		return {
			kind: "declined",
			text: kycDeclinedCustomerMessage(profile.identityDeclineReason ?? "other", link),
		}
	}
	if (profile.identityStatus === "pending" && profile.identityPendingKind === "processing") {
		return { kind: "processing", text: IDENTITY_PROCESSING_DESCRIPTION }
	}
	if (profile.identityStatus === "pending") {
		return { kind: "under_review", text: kycUnderReviewCustomerMessage(link) }
	}
	return null
}
