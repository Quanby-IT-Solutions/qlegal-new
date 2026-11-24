import { resolveAccountRoleBadge, type IntegrationEnpProfile } from "@repo/contracts"

export type EnpJoinRow = {
	userId: string
	email: string
	deletedAt: Date | null
	userCreatedAt: Date
	userUpdatedAt: Date
	prefix: string | null
	firstName: string
	middleName: string
	lastName: string
	suffix: string | null
	phoneE164: string | null
	rollNo: string | null
	rollDate: Date | null
	npnCommissionNo: string | null
	commissionValidUntil: Date | null
	scCommissionStatus: string | null
	scCommissionStatusSyncedAt: Date | null
	scCommissionStatusAdminOverride: boolean
	ptrNo: string | null
	ptrLocation: string | null
	ptrDate: Date | null
	ibpNo: string | null
	ibpDate: string | null
	mcleNo: string | null
	mclePeriod: string | null
	mcleDate: Date | null
	notaryAddress: string | null
	homeStreet: string | null
	barangay: string | null
	cityProvince: string | null
	identityStatus: "unverified" | "pending" | "verified" | "failed"
	identityVerifiedAt: Date | null
	identityLastExpiredAt: Date | null
	governmentIdValidUntil: Date | null
	governmentIdType: string | null
	governmentIdExpiryKind: "dated" | "none" | "unknown"
	certificateStatus: "none" | "certified" | "revoked"
	certificateId: string | null
	certificateFileObjectId: string | null
	retakeCount: number
	courseCompletedAt: Date | null
	kycSkippedAt: Date | null
	directoryBaseFeePhp: number
	directorySpecializations: string[]
	directoryOfferedModes: string[]
	subOrgId: string
	subOrgJoinedAt: Date
	onboardingPartnerId: string | null
	onboardingPartnerLocked: boolean
	tokenPurchaseSupplementAcknowledgedAt: Date | null
	profileCreatedAt: Date
	profileUpdatedAt: Date
	subOrgName: string
	subOrgKind: "personal" | "firm"
	subOrgEnterpriseTag: "department" | "client" | "partner" | "company" | null
	subOrgParentId: string | null
	subOrgStatus: "active" | "suspended" | "archived"
	accountTier: "normal" | "enterprise"
	commissionCertificateStatus: "none" | "pending" | "approved" | "rejected" | "revoked"
	lawyerVerificationStatus: "none" | "pending" | "approved" | "rejected"
	/** `enp_profiles.firm_sub_org_id`. Null means try the legacy firm on `subOrgId`. */
	firmSubOrgId: string | null
	linkedFirmId: string | null
	linkedFirmKind: "personal" | "firm" | null
	linkedFirmEnterpriseTag: "department" | "client" | "partner" | "company" | null
	linkedFirmParentId: string | null
	linkedFirmStatus: "active" | "suspended" | "archived" | null
}

function iso(value: Date): string
function iso(value: Date | null): string | null
function iso(value: Date | null): string | null {
	return value ? value.toISOString() : null
}

/**
 * Firm from `firm_sub_org_id`. When that id is unset, use `sub_org_id` only if that org is a firm.
 */
function resolveFirmSubOrg(row: EnpJoinRow): IntegrationEnpProfile["firmSubOrg"] {
	if (row.firmSubOrgId) {
		if (!row.linkedFirmId || !row.linkedFirmKind || !row.linkedFirmStatus) return null
		return {
			id: row.linkedFirmId,
			kind: row.linkedFirmKind,
			enterpriseTag: row.linkedFirmEnterpriseTag,
			parentId: row.linkedFirmParentId,
			status: row.linkedFirmStatus,
		}
	}
	if (row.subOrgKind !== "firm") return null
	return {
		id: row.subOrgId,
		kind: row.subOrgKind,
		enterpriseTag: row.subOrgEnterpriseTag,
		parentId: row.subOrgParentId,
		status: row.subOrgStatus,
	}
}

export function mapEnpRow(row: EnpJoinRow): IntegrationEnpProfile {
	return {
		id: row.userId,
		email: row.email,
		isActive: row.deletedAt === null,
		userCreatedAt: iso(row.userCreatedAt),
		userUpdatedAt: iso(row.userUpdatedAt),

		prefix: row.prefix,
		firstName: row.firstName,
		middleName: row.middleName,
		lastName: row.lastName,
		suffix: row.suffix,
		phoneE164: row.phoneE164,

		rollNo: row.rollNo,
		rollDate: iso(row.rollDate),
		npnCommissionNo: row.npnCommissionNo,
		commissionValidUntil: iso(row.commissionValidUntil),
		scCommissionStatus:
			(row.scCommissionStatus as IntegrationEnpProfile["scCommissionStatus"]) ?? null,
		scCommissionStatusSyncedAt: iso(row.scCommissionStatusSyncedAt),
		scCommissionStatusAdminOverride: row.scCommissionStatusAdminOverride,

		ptrNo: row.ptrNo,
		ptrLocation: row.ptrLocation,
		ptrDate: iso(row.ptrDate),
		ibpNo: row.ibpNo,
		ibpDate: row.ibpDate,
		mcleNo: row.mcleNo,
		mclePeriod: row.mclePeriod,
		mcleDate: iso(row.mcleDate),

		notaryAddress: row.notaryAddress,
		homeStreet: row.homeStreet,
		barangay: row.barangay,
		cityProvince: row.cityProvince,

		identityStatus: row.identityStatus,
		identityVerifiedAt: iso(row.identityVerifiedAt),
		identityLastExpiredAt: iso(row.identityLastExpiredAt),
		governmentIdValidUntil: iso(row.governmentIdValidUntil),
		governmentIdType: row.governmentIdType,
		governmentIdExpiryKind: row.governmentIdExpiryKind,

		certificateStatus: row.certificateStatus,
		certificateId: row.certificateId,
		certificateFileObjectId: row.certificateFileObjectId,
		retakeCount: row.retakeCount,
		courseCompletedAt: iso(row.courseCompletedAt),
		kycSkippedAt: iso(row.kycSkippedAt),

		directoryBaseFeePhp: row.directoryBaseFeePhp,
		directorySpecializations: row.directorySpecializations ?? [],
		directoryOfferedModes: row.directoryOfferedModes ?? [],

		subOrgId: row.subOrgId,
		subOrgName: row.subOrgName,
		subOrgKind: row.subOrgKind,
		subOrgJoinedAt: iso(row.subOrgJoinedAt),

		onboardingPartnerId: row.onboardingPartnerId,
		onboardingPartnerLocked: row.onboardingPartnerLocked,
		tokenPurchaseSupplementAcknowledgedAt: iso(row.tokenPurchaseSupplementAcknowledgedAt),

		profileCreatedAt: iso(row.profileCreatedAt),
		profileUpdatedAt: iso(row.profileUpdatedAt),

		accountRoleBadge: resolveAccountRoleBadge({
			hasEnpProfile: true,
			rollNumber: row.rollNo,
			npnCommissionNo: row.npnCommissionNo,
			courseCompletedAt: row.courseCompletedAt,
			commissionCertificateStatus: row.commissionCertificateStatus,
			scCommissionStatus: row.scCommissionStatus,
			commissionValidUntil: row.commissionValidUntil,
			lawyerVerificationStatus: row.lawyerVerificationStatus,
		}),
		commissionCertificateStatus: row.commissionCertificateStatus,
		lawyerVerificationStatus: row.lawyerVerificationStatus,
		accountTier: row.accountTier,
		firmSubOrg: resolveFirmSubOrg(row),
	}
}
