import type { IntegrationEnpProfile } from "@repo/contracts"

import { mapEnpRow } from "./lib/map-enp-row"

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
	}

	it("maps full profile fields without invite secrets", () => {
		const mapped: IntegrationEnpProfile = mapEnpRow(base)
		expect(mapped.id).toBe("enp-1")
		expect(mapped.email).toBe("enp@example.com")
		expect(mapped.isActive).toBe(true)
		expect(mapped.certificateStatus).toBe("certified")
		expect(mapped.subOrgKind).toBe("personal")
		expect(mapped).not.toHaveProperty("clientJoinToken")
		expect(mapped).not.toHaveProperty("bookingInviteTokenHash")
		expect(mapped).not.toHaveProperty("bookingInviteExpiresAt")
	})

	it("marks soft-deleted users inactive", () => {
		const mapped = mapEnpRow({ ...base, deletedAt: new Date("2025-01-01T00:00:00.000Z") })
		expect(mapped.isActive).toBe(false)
	})
})
