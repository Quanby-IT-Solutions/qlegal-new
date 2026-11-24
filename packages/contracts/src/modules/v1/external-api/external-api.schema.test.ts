import { describe, expect, it } from "vitest"

import {
	GetIntegrationEnpInputSchema,
	IntegrationEnpProfileSchema,
	IntegrationEnpTaxStatusSchema,
	IntegrationEnterpriseClientSchema,
	IntegrationQreditUsagePaymentSchema,
	ListIntegrationEnpsInputSchema,
	ListIntegrationEnpsResultSchema,
	ListIntegrationEnpTaxStatusInputSchema,
	ListIntegrationEnterpriseClientsInputSchema,
	ListIntegrationQreditUsageInputSchema,
} from "./external-api.schema.js"

describe("ListIntegrationEnpsInputSchema", () => {
	it("applies defaults for page and limit", () => {
		const result = ListIntegrationEnpsInputSchema.parse({})
		expect(result.page).toBe(0)
		expect(result.limit).toBe(20)
		expect(result.includeDeleted).toBe(false)
	})

	it("accepts filters", () => {
		const result = ListIntegrationEnpsInputSchema.parse({
			page: "1",
			limit: "50",
			search: "Juan",
			certificateStatus: "certified",
			scCommissionStatus: "active",
			subOrgId: "sub-1",
			city: "Manila",
		})
		expect(result.page).toBe(1)
		expect(result.limit).toBe(50)
		expect(result.certificateStatus).toBe("certified")
	})

	it("rejects limit above 100", () => {
		expect(() => ListIntegrationEnpsInputSchema.parse({ limit: 101 })).toThrow()
	})
})

describe("IntegrationEnpProfileSchema billing classification", () => {
	const profile = {
		id: "user_abc123",
		email: "enp@example.com",
		isActive: true,
		userCreatedAt: "2024-01-01T00:00:00.000Z",
		userUpdatedAt: "2024-01-02T00:00:00.000Z",
		prefix: "Atty.",
		firstName: "Juan",
		middleName: "Dela",
		lastName: "Cruz",
		suffix: null,
		phoneE164: "+639171234567",
		rollNo: "RN-1",
		rollDate: "2020-01-01T00:00:00.000Z",
		npnCommissionNo: "NPN-1",
		commissionValidUntil: "2099-01-01T00:00:00.000Z",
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
		identityStatus: "verified",
		identityVerifiedAt: "2024-06-01T00:00:00.000Z",
		identityLastExpiredAt: null,
		governmentIdValidUntil: null,
		governmentIdType: "Philippine National ID",
		governmentIdExpiryKind: "unknown",
		certificateStatus: "certified",
		certificateId: "CERT-1",
		certificateFileObjectId: null,
		retakeCount: 0,
		courseCompletedAt: "2026-01-15T00:00:00.000Z",
		kycSkippedAt: null,
		directoryBaseFeePhp: 500,
		directorySpecializations: ["acknowledgment"],
		directoryOfferedModes: ["remote"],
		subOrgId: "sub-personal",
		subOrgName: "Juan Dela Cruz",
		subOrgKind: "personal",
		subOrgJoinedAt: "2024-01-01T00:00:00.000Z",
		onboardingPartnerId: null,
		onboardingPartnerLocked: false,
		tokenPurchaseSupplementAcknowledgedAt: null,
		profileCreatedAt: "2024-01-01T00:00:00.000Z",
		profileUpdatedAt: "2024-01-02T00:00:00.000Z",
		accountRoleBadge: "enp",
		commissionCertificateStatus: "approved",
		lawyerVerificationStatus: "approved",
		accountTier: "enterprise",
		firmSubOrg: {
			id: "firm-acme",
			kind: "firm",
			enterpriseTag: "company",
			parentId: "ent-root",
			status: "active",
		},
	}

	it("accepts the additive billing fields and a null firm", () => {
		expect(IntegrationEnpProfileSchema.parse(profile)).toEqual(profile)
		expect(
			IntegrationEnpProfileSchema.parse({ ...profile, firmSubOrg: null }).firmSubOrg
		).toBeNull()
	})

	it("rejects an unknown badge, tier, or firm kind", () => {
		expect(() =>
			IntegrationEnpProfileSchema.parse({ ...profile, accountRoleBadge: "notary" })
		).toThrow()
		expect(() =>
			IntegrationEnpProfileSchema.parse({ ...profile, accountTier: "premium" })
		).toThrow()
		expect(() =>
			IntegrationEnpProfileSchema.parse({
				...profile,
				firmSubOrg: { ...profile.firmSubOrg, kind: "branch" },
			})
		).toThrow()
	})
})

describe("IntegrationEnterpriseClientSchema", () => {
	const client = {
		id: "user_client_1",
		name: "Maria Santos",
		email: "maria.santos@example.com",
		accountRoleBadge: "client",
		accountTier: "enterprise",
		platformRole: "none",
		relation: "client",
		enterpriseOrg: {
			id: "firm_acme",
			name: "Acme Law",
			kind: "firm",
			enterpriseTag: "company",
			parentId: "ent_root",
			status: "active",
		},
	}

	it("accepts a firm client and a tier-only client with no org", () => {
		expect(IntegrationEnterpriseClientSchema.parse(client)).toEqual(client)
		expect(
			IntegrationEnterpriseClientSchema.parse({
				...client,
				relation: "tier_only",
				accountTier: "enterprise",
				enterpriseOrg: null,
			}).enterpriseOrg
		).toBeNull()
	})

	it("rejects an unknown relation", () => {
		expect(() =>
			IntegrationEnterpriseClientSchema.parse({ ...client, relation: "member" })
		).toThrow()
	})
})

describe("ListIntegrationEnterpriseClientsInputSchema", () => {
	it("paginates like the ENP list", () => {
		expect(ListIntegrationEnterpriseClientsInputSchema.parse({}).page).toBe(0)
		expect(ListIntegrationEnterpriseClientsInputSchema.parse({}).limit).toBe(20)
		expect(
			ListIntegrationEnterpriseClientsInputSchema.parse({ page: "1", limit: "50" })
		).toMatchObject({ page: 1, limit: 50 })
		expect(() => ListIntegrationEnterpriseClientsInputSchema.parse({ limit: 101 })).toThrow()
	})
})

describe("GetIntegrationEnpInputSchema", () => {
	it("requires id", () => {
		expect(GetIntegrationEnpInputSchema.parse({ id: "user-1" })).toEqual({ id: "user-1" })
		expect(() => GetIntegrationEnpInputSchema.parse({})).toThrow()
	})
})

describe("ListIntegrationEnpsResultSchema", () => {
	it("accepts empty page", () => {
		const result = ListIntegrationEnpsResultSchema.parse({
			items: [],
			total: 0,
			page: 0,
			limit: 20,
		})
		expect(result.items).toEqual([])
	})
})

describe("ListIntegrationQreditUsageInputSchema", () => {
	const period = { from: "2026-10-01T00:00:00+08:00", to: "2026-11-01T00:00:00+08:00" }

	it("excludes unfinished sessions unless includeUnfinished is exactly true", () => {
		expect(ListIntegrationQreditUsageInputSchema.parse(period).includeUnfinished).toBe(false)
		expect(
			ListIntegrationQreditUsageInputSchema.parse({ ...period, includeUnfinished: "false" })
				.includeUnfinished
		).toBe(false)
		expect(
			ListIntegrationQreditUsageInputSchema.parse({ ...period, includeUnfinished: "true" })
				.includeUnfinished
		).toBe(true)
	})

	it("rejects a period whose end is not after its start", () => {
		expect(() =>
			ListIntegrationQreditUsageInputSchema.parse({ from: period.to, to: period.from })
		).toThrow()
	})

	it("accepts a session status filter and rejects unknown statuses", () => {
		expect(
			ListIntegrationQreditUsageInputSchema.parse({ ...period, appointmentStatus: "cancelled" })
				.appointmentStatus
		).toBe("cancelled")
		expect(() =>
			ListIntegrationQreditUsageInputSchema.parse({ ...period, appointmentStatus: "nope" })
		).toThrow()
	})

	it("accepts the KYC service filter", () => {
		expect(ListIntegrationQreditUsageInputSchema.parse({ ...period, service: "KYC" }).service).toBe(
			"KYC"
		)
	})
})

describe("ListIntegrationEnpTaxStatusInputSchema", () => {
	it("paginates like the ENP list", () => {
		expect(ListIntegrationEnpTaxStatusInputSchema.parse({}).page).toBe(0)
		expect(ListIntegrationEnpTaxStatusInputSchema.parse({}).limit).toBe(20)
		expect(ListIntegrationEnpTaxStatusInputSchema.parse({ page: "1", limit: "50" })).toMatchObject({
			page: 1,
			limit: 50,
		})
		expect(() => ListIntegrationEnpTaxStatusInputSchema.parse({ limit: 101 })).toThrow()
	})

	it("accepts enp, VAT, and updatedSince filters", () => {
		expect(
			ListIntegrationEnpTaxStatusInputSchema.parse({
				enpId: "user_abc123",
				vatRegistrationType: "non_vat",
				updatedSince: "2026-03-01T00:00:00.000Z",
			})
		).toMatchObject({
			enpId: "user_abc123",
			vatRegistrationType: "non_vat",
			updatedSince: "2026-03-01T00:00:00.000Z",
		})
	})

	it("rejects an unknown VAT registration type", () => {
		expect(() =>
			ListIntegrationEnpTaxStatusInputSchema.parse({ vatRegistrationType: "exempt" })
		).toThrow()
	})
})

describe("IntegrationEnpTaxStatusSchema", () => {
	const item = {
		enpId: "user_abc123",
		userId: "user_abc123",
		name: "Atty. Juan Dela Cruz",
		vatRegistrationType: "vat" as const,
		vatRegistered: true,
		vatRate: 0.12,
		tin: "123-456-789-000",
		updatedAt: "2026-03-01T00:00:00.000Z",
	}

	it("accepts a VAT-registered ENP and a non-VAT ENP with no TIN", () => {
		expect(IntegrationEnpTaxStatusSchema.parse(item)).toEqual(item)
		expect(
			IntegrationEnpTaxStatusSchema.parse({
				...item,
				vatRegistrationType: "non_vat",
				vatRegistered: false,
				vatRate: 0,
				tin: null,
			}).tin
		).toBeNull()
	})

	it("rejects a VAT rate other than 0 or 0.12", () => {
		expect(() => IntegrationEnpTaxStatusSchema.parse({ ...item, vatRate: 0.1 })).toThrow()
	})
})

describe("IntegrationQreditUsagePaymentSchema", () => {
	it("accepts a refunded session payment", () => {
		const payment = {
			status: "refunded",
			amountPhp: 1500,
			refundedPhp: 1500,
			refundedAt: "2026-10-07T00:00:00.000Z",
			refundReason: "Admin refund",
			openRefundRequestStatus: null,
		}
		expect(IntegrationQreditUsagePaymentSchema.parse(payment)).toEqual(payment)
	})

	it("rejects an unknown payment status", () => {
		expect(() =>
			IntegrationQreditUsagePaymentSchema.parse({
				status: "chargeback",
				amountPhp: 1500,
				refundedPhp: 0,
				refundedAt: null,
				refundReason: null,
				openRefundRequestStatus: null,
			})
		).toThrow()
	})
})
