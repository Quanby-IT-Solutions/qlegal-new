import type { IdentityStatus } from "@repo/contracts"

import { KYC_VERIFICATION_TEMPORARILY_DISABLED } from "@/features/kyc/lib/kyc-verification-gate"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"

const PLATFORM_ENTRY_EXEMPT_ROLES = new Set([
	"admin",
	"super_admin",
	"sub_org_admin",
	"secretary",
	"warehouse",
	"accounting",
	"sales",
])

/** True when the terms modal must block site chrome (documents and/or KYC incomplete). */
export function needsPlatformEntryModal(bootstrap: {
	termsAcceptedAt: string | null
	identityStatus: IdentityStatus
	role?: string | null
}): boolean {
	if (bootstrap.role && PLATFORM_ENTRY_EXEMPT_ROLES.has(bootstrap.role)) return false
	if (!bootstrap.termsAcceptedAt) return true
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
