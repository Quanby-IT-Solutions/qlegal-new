import type { UserProfile } from "@repo/contracts"

import {
	enpCommissionBlockedAction,
	enpCommissionBlockedBody,
} from "@/features/dashboard/lib/enp-commission-gate"
import {
	identityRenewalProfileRoles,
	isIdentityBlockedAsDuplicate,
	isIdentityRenewalPending,
} from "@/features/kyc/lib/identity-renewal-pending"
import {
	IDENTITY_DUPLICATE_BLOCKED_BANNER_MESSAGE,
	identityRenewalCopy,
} from "@/features/kyc/lib/identity-reverification-copy"
import { profilePath } from "@/features/profile/lib/profile-routes"

export type ExpiryHeaderBannerItem = {
	id: "government-id" | "commission" | "identity-renewal" | "identity-blocked"
	message: string
	linkHref: string
	linkLabel: string
}

function showGovernmentIdExpiringBanner(
	validation: NonNullable<UserProfile["governmentIdValidation"]>
): boolean {
	if (validation.blocked) return false
	if (validation.status === "expiring" && validation.warningTier !== null) return true
	const days = validation.daysRemaining
	return days !== null && days > 0 && days <= 30 && validation.warningTier === null
}

export function governmentIdExpiringBannerMessage(
	validation: NonNullable<UserProfile["governmentIdValidation"]>,
	expiryLabel: string
): string {
	if (validation.expiresToday || validation.daysRemaining === 0) {
		return `Your government-issued ID expires today (valid until ${expiryLabel}). Renew your ID and complete identity verification again.`
	}
	const days = validation.daysRemaining ?? validation.warningTier
	if (days === null || days < 0) {
		return `Your government-issued ID has expired (valid until ${expiryLabel}). Renew your ID and complete identity verification again.`
	}
	return `Your government-issued ID expires in ${days} calendar day${days === 1 ? "" : "s"} (valid until ${expiryLabel}). Renew your ID and complete identity verification again.`
}

function showCommissionSuppressedBanner(
	validation: NonNullable<UserProfile["commissionValidation"]>
): boolean {
	if (validation.blocked || validation.status === "expiring") return false
	const days = validation.daysRemaining
	return days !== null && days > 0 && days <= 30 && validation.warningTier === null
}

function commissionSuppressedBannerMessage(
	validation: NonNullable<UserProfile["commissionValidation"]>,
	expiryLabel: string
): string {
	const days = validation.daysRemaining
	if (days === null) {
		return `Your notarial commission is expiring soon (valid until ${expiryLabel}). Renew with the Supreme Court and update your profile.`
	}
	return `Your notarial commission expires in ${days} calendar day${days === 1 ? "" : "s"} (valid until ${expiryLabel}). Renew with the Supreme Court and update your profile.`
}

/** Inline header banners (blocked, or within 30 days after dismiss/snooze). */
export function collectExpiryHeaderBannerItems(
	profile: UserProfile | undefined
): ExpiryHeaderBannerItem[] {
	if (!profile) return []

	const items: ExpiryHeaderBannerItem[] = []

	if (identityRenewalProfileRoles(profile) && isIdentityBlockedAsDuplicate(profile)) {
		items.push({
			id: "identity-blocked",
			message: IDENTITY_DUPLICATE_BLOCKED_BANNER_MESSAGE,
			linkHref: profilePath(profile.role, { focus: "kyc" }),
			linkLabel: "Identity verification",
		})
	} else if (identityRenewalProfileRoles(profile) && isIdentityRenewalPending(profile)) {
		items.push({
			id: "identity-renewal",
			message: identityRenewalCopy(profile).bannerMessage,
			linkHref: profilePath(profile.role, { focus: "kyc" }),
			linkLabel: "Identity verification",
		})
	}

	if (profile.role === "enp" || profile.role === "client") {
		const validation = profile.governmentIdValidation
		if (validation?.pendingReview || (validation?.blocked && !validation.governmentIdExpiry)) {
			items.push({
				id: "government-id",
				message:
					validation.blockReason ??
					"Your government-issued ID has no expiry date on file and is waiting for manual review.",
				linkHref: "/profile?focus=kyc",
				linkLabel: "Identity verification",
			})
		} else if (validation?.governmentIdExpiry) {
			const expiryLabel = validation.governmentIdExpiry
			const identityVerified = profile.identityStatus === "verified"
			const expiresToday = validation.expiresToday || validation.daysRemaining === 0
			const inGrace = validation.withinGrace

			if (validation.blocked) {
				items.push({
					id: "government-id",
					message:
						validation.blockReason ??
						"Your government-issued ID has expired. Complete identity verification again with your renewed ID.",
					linkHref: "/profile?focus=kyc",
					linkLabel: "Identity verification",
				})
			} else if (expiresToday || inGrace) {
				items.push({
					id: "government-id",
					message: governmentIdExpiringBannerMessage(validation, expiryLabel),
					linkHref: "/profile?focus=kyc",
					linkLabel: "Identity verification",
				})
			} else if (identityVerified && showGovernmentIdExpiringBanner(validation)) {
				items.push({
					id: "government-id",
					message: governmentIdExpiringBannerMessage(validation, expiryLabel),
					linkHref: "/profile?focus=kyc",
					linkLabel: "Identity verification",
				})
			}
		}
	}

	if (profile.role === "enp") {
		const validation = profile.commissionValidation
		if (validation) {
			const expiryLabel = validation.commissionExpiry ?? profile.commissionExpiry ?? "—"

			if (validation.blocked) {
				const action = enpCommissionBlockedAction(profile)
				items.push({
					id: "commission",
					message: enpCommissionBlockedBody(profile),
					linkHref: action.href,
					linkLabel: action.label,
				})
			} else if (showCommissionSuppressedBanner(validation)) {
				items.push({
					id: "commission",
					message: commissionSuppressedBannerMessage(validation, expiryLabel),
					linkHref: "/profile?focus=notarial",
					linkLabel: "Update profile",
				})
			}
		}
	}

	return items
}
