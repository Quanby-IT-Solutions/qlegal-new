import type { IntegrationEnpProfile } from "@repo/contracts"

import { mapEnpRow } from "./lib/map-enp-row"
import { mapEnpTaxStatus, type EnpTaxStatusRow } from "./lib/map-enp-tax-status"

describe("mapEnpRow", () => {
	const base = {
		userId: "enp-1",
		email: "enp@example.com",
		deletedAt: null as Date | null,
		userCreatedAt: new Date("2024-01-01T00:00:00.000Z"),
		userUpdatedAt: new Date("2024-01-02T00:00:00.000Z"),
		prefix: "Atty.",
		firstName: "Juan",
		middleName: "Dela",
		lastName: "Cruz",
		suffix: null,
		phoneE164: "+639171234567",
		rollNo: "RN-1",
		rollDate: new Date("2020-01-01T00:00:00.000Z"),
		npnCommissionNo: "NPN-1",
		commissionValidUntil: new Date("2027-01-01T00:00:00.000Z"),
		scCommissionStatus: "active",
		scCommissionStatusSyncedAt: null,
		scCommissionStatusAdminOverride: false,
		ptrNo: null,
		ptrLocation: null,
		ptrDate: null,
		ibpNo: null,
		ibpDate: null,
		mcleNo: null,
		mclePeriod: null,
		mcleDate: null,
		notaryAddress: "123 Main",
		homeStreet: null,
		barangay: null,
		cityProvince: "Manila",
		identityStatus: "verified" as const,
		identityVerifiedAt: new Date("2024-06-01T00:00:00.000Z"),
		identityLastExpiredAt: null,
		governmentIdValidUntil: null,
		governmentIdType: "Philippine National ID",
		governmentIdExpiryKind: "unknown" as const,
		certificateStatus: "certified" as const,
		certificateId: "CERT-1",
		certificateFileObjectId: null,
		retakeCount: 0,
		courseCompletedAt: null,
		kycSkippedAt: null,
		directoryBaseFeePhp: 500,
		directorySpecializations: ["acknowledgment"],
		directoryOfferedModes: ["remote"],
		subOrgId: "sub-1",
		subOrgJoinedAt: new Date("2024-01-01T00:00:00.000Z"),
		onboardingPartnerId: null,
		onboardingPartnerLocked: false,
		tokenPurchaseSupplementAcknowledgedAt: null,
		profileCreatedAt: new Date("2024-01-01T00:00:00.000Z"),
		profileUpdatedAt: new Date("2024-01-02T00:00:00.000Z"),
		subOrgName: "Independent",
		subOrgKind: "personal" as const,
		subOrgEnterpriseTag: null,
		subOrgParentId: null,
		subOrgStatus: "active" as const,
		accountTier: "normal" as const,
		commissionCertificateStatus: "none" as const,
		lawyerVerificationStatus: "none" as const,
		firmSubOrgId: null,
		linkedFirmId: null,
		linkedFirmKind: null,
		linkedFirmEnterpriseTag: null,
		linkedFirmParentId: null,
		linkedFirmStatus: null,
	}

	it("maps full profile fields without invite secrets", () => {
		const mapped: IntegrationEnpProfile = mapEnpRow(base)
		expect(mapped.id).toBe("enp-1")
		expect(mapped.email).toBe("enp@example.com")
		expect(mapped.isActive).toBe(true)
		expect(mapped.certificateStatus).toBe("certified")
		expect(mapped.subOrgKind).toBe("personal")
		expect(mapped.accountRoleBadge).toBe("client")
		expect(mapped.commissionCertificateStatus).toBe("none")
		expect(mapped.lawyerVerificationStatus).toBe("none")
		expect(mapped.accountTier).toBe("normal")
		expect(mapped.firmSubOrg).toBeNull()
		expect(mapped).not.toHaveProperty("clientJoinToken")
		expect(mapped).not.toHaveProperty("bookingInviteTokenHash")
		expect(mapped).not.toHaveProperty("bookingInviteExpiresAt")
	})

	it("marks soft-deleted users inactive", () => {
		const mapped = mapEnpRow({ ...base, deletedAt: new Date("2025-01-01T00:00:00.000Z") })
		expect(mapped.isActive).toBe(false)
	})

	it("classifies a commissioned notary as enp", () => {
		const mapped = mapEnpRow({
			...base,
			accountTier: "enterprise",
			courseCompletedAt: new Date("2026-01-15T00:00:00.000Z"),
			commissionCertificateStatus: "approved",
			lawyerVerificationStatus: "approved",
			commissionValidUntil: new Date("2099-01-01T00:00:00.000Z"),
		})
		expect(mapped.accountRoleBadge).toBe("enp")
		expect(mapped.accountTier).toBe("enterprise")
		expect(mapped.commissionCertificateStatus).toBe("approved")
		expect(mapped.lawyerVerificationStatus).toBe("approved")
		expect(mapped.rollNo).toBe("RN-1")
	})

	it("classifies an approved lawyer verification as lawyer before the course", () => {
		const mapped = mapEnpRow({
			...base,
			rollNo: null,
			npnCommissionNo: null,
			courseCompletedAt: null,
			lawyerVerificationStatus: "approved",
			commissionCertificateStatus: "none",
		})
		expect(mapped.accountRoleBadge).toBe("lawyer")
		expect(mapped.lawyerVerificationStatus).toBe("approved")
	})

	it("classifies a course graduate without an approved commission certificate as lawyer", () => {
		const mapped = mapEnpRow({
			...base,
			courseCompletedAt: new Date("2026-03-01T00:00:00.000Z"),
			commissionCertificateStatus: "pending",
			lawyerVerificationStatus: "none",
		})
		expect(mapped.accountRoleBadge).toBe("lawyer")
		expect(mapped.commissionCertificateStatus).toBe("pending")
		expect(mapped.courseCompletedAt).toBe("2026-03-01T00:00:00.000Z")
	})

	it("classifies setup started without approval or a completed course as client", () => {
		const mapped = mapEnpRow({
			...base,
			courseCompletedAt: null,
			lawyerVerificationStatus: "pending",
			commissionCertificateStatus: "none",
		})
		expect(mapped.accountRoleBadge).toBe("client")
	})

	it("leaves firmSubOrg null for an independent personal org", () => {
		const mapped = mapEnpRow(base)
		expect(mapped.firmSubOrg).toBeNull()
		expect(mapped.subOrgId).toBe("sub-1")
		expect(mapped.subOrgKind).toBe("personal")
	})

	it("resolves firmSubOrg from firm_sub_org_id", () => {
		const mapped = mapEnpRow({
			...base,
			subOrgKind: "firm",
			subOrgId: "legacy-firm",
			subOrgEnterpriseTag: "company",
			firmSubOrgId: "firm-acme",
			linkedFirmId: "firm-acme",
			linkedFirmKind: "firm",
			linkedFirmEnterpriseTag: "client",
			linkedFirmParentId: "ent-root",
			linkedFirmStatus: "active",
		})
		expect(mapped.firmSubOrg).toEqual({
			id: "firm-acme",
			kind: "firm",
			enterpriseTag: "client",
			parentId: "ent-root",
			status: "active",
		})
		expect(mapped.subOrgId).toBe("legacy-firm")
	})

	it("falls back to sub_org_id only when that org is a firm", () => {
		const mapped = mapEnpRow({
			...base,
			firmSubOrgId: null,
			subOrgId: "firm-legacy",
			subOrgKind: "firm",
			subOrgEnterpriseTag: "company",
			subOrgParentId: "ent-root",
			subOrgStatus: "suspended",
		})
		expect(mapped.firmSubOrg).toEqual({
			id: "firm-legacy",
			kind: "firm",
			enterpriseTag: "company",
			parentId: "ent-root",
			status: "suspended",
		})
	})

	it("does not fall back to a firm sub org when firm_sub_org_id is set but missing", () => {
		const mapped = mapEnpRow({
			...base,
			firmSubOrgId: "firm-missing",
			subOrgKind: "firm",
			linkedFirmId: null,
		})
		expect(mapped.firmSubOrg).toBeNull()
	})
})

describe("mapEnpTaxStatus", () => {
	const row: EnpTaxStatusRow = {
		userId: "user_abc123",
		prefix: "Atty.",
		firstName: "Juan",
		middleName: "Dela",
		lastName: "Cruz",
		suffix: null,
		vatRegistrationType: "vat",
		tin: "123-456-789-000",
		updatedAt: new Date("2026-03-01T00:00:00.000Z"),
	}

	it("maps a VAT-registered ENP onto the billing item", () => {
		expect(mapEnpTaxStatus(row)).toEqual({
			enpId: "user_abc123",
			userId: "user_abc123",
			name: "Atty. Juan Dela Cruz",
			vatRegistrationType: "vat",
			vatRegistered: true,
			vatRate: 0.12,
			tin: "123-456-789-000",
			updatedAt: "2026-03-01T00:00:00.000Z",
		})
	})

	it("maps non-VAT ENPs to a zero rate and keeps a missing TIN null", () => {
		expect(
			mapEnpTaxStatus({
				...row,
				prefix: null,
				middleName: "",
				suffix: "Jr.",
				vatRegistrationType: "non_vat",
				tin: "   ",
			})
		).toEqual({
			enpId: "user_abc123",
			userId: "user_abc123",
			name: "Juan Cruz Jr.",
			vatRegistrationType: "non_vat",
			vatRegistered: false,
			vatRate: 0,
			tin: null,
			updatedAt: "2026-03-01T00:00:00.000Z",
		})
	})

	it("uses the same user id listEnps returns as enpId", () => {
		const mapped = mapEnpTaxStatus(row)
		expect(mapped.enpId).toBe(mapped.userId)
		expect(mapped.enpId).toBe(row.userId)
	})
})
