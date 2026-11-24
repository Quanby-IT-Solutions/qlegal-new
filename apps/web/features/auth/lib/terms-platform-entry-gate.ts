import type { IdentityStatus, SessionBootstrap, UserRole } from "@repo/contracts"

import { KYC_VERIFICATION_TEMPORARILY_DISABLED } from "@/features/kyc/lib/kyc-verification-gate"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"

const PLATFORM_ENTRY_KYC_EXEMPT_ROLES = new Set<UserRole>([
	"admin",
	"super_admin",
	// T-008 D4: the Operations Admin is an admin role too (lands on /admin/messages).
	"maxwell",
	"sub_org_admin",
	"secretary",
	"warehouse",
	"accounting",
	"sales",
])

export function isPlatformEntryKycExempt(role: UserRole): boolean {
	return PLATFORM_ENTRY_KYC_EXEMPT_ROLES.has(role)
}

/** True when the terms modal must block site chrome (documents and/or KYC incomplete). */
export function needsPlatformEntryModal(
	bootstrap: Pick<SessionBootstrap, "termsAcceptedAt" | "identityStatus" | "role">
): boolean {
	if (!bootstrap.termsAcceptedAt) return true
	if (isPlatformEntryKycExempt(bootstrap.role)) return false
	if (KYC_VERIFICATION_TEMPORARILY_DISABLED) return false
	return !isProfileKycVerified(bootstrap.identityStatus)
}

export function canCompletePlatformEntry(input: {
	isFinalStep: boolean
	kycVerified: boolean
	termsAlreadyAccepted: boolean
	acknowledgementChecked: boolean
}): boolean {
	if (!input.isFinalStep || !input.kycVerified) return false
	return input.termsAlreadyAccepted || input.acknowledgementChecked
}

export function resolveTermsModalIdentityStatus(
	liveStatus: IdentityStatus | undefined,
	initialStatus: IdentityStatus
): IdentityStatus {
	return liveStatus ?? initialStatus
}
