import { describe, expect, it } from "vitest"

import type { UserProfile } from "@repo/contracts"

import { authProfileShouldPreferIncoming } from "./auth-profile-cache"

function profile(overrides: Partial<UserProfile> = {}): UserProfile {
	const { firmBranding = null, ...rest } = overrides
	return {
		avatarUrl: null,
		certificateId: null,
		certificateStatus: "none",
		commissionArea: null,
		commissionExpiry: null,
		commissionNumber: null,
		commissionValidation: null,
		complianceAuditAccess: false,
		createdAt: "2026-01-01T00:00:00.000Z",
		directorySpecializations: [],
		email: "maya@example.com",
		emailVerified: true,
		governmentIdExpiry: null,
		governmentIdType: null,
		governmentIdExpiryKind: null,
		governmentIdValidation: null,
		hasEnpProfile: false,
		accountRoleBadge: "client",
		ibpDate: null,
		ibpNumber: null,
		id: "user-1",
		identityLastExpiredAt: null,
		identityStatus: "verified",
		dailyLivenessRequired: false,
		dailyLivenessComplete: true,
		dailyLivenessValidForDate: null,
		identityVerificationValidityDays: 14,
		lastName: "Santos",
		lmsCertificationEnabled: false,
		commissionApplicationsModuleEnabled: false,
		mcleDate: null,
		mcleNumber: null,
		mclePeriod: null,
		firstName: "Maya",
		middleName: "",
		name: "Maya Santos",
		namePrefix: null,
		notarizeModuleEnabled: true,
		appointmentsModuleEnabled: true,
		officeAddress: null,
		onboardingStep: "complete",
		organization: null,
		paymentsModuleEnabled: false,
		phone: null,
		position: null,
		ptrDate: null,
		ptrLocation: null,
		ptrNumber: null,
		regionProvinceCity: null,
		residentialAddress: null,
		role: "client",
		rollDate: null,
		rollNumber: null,
		subOrgId: null,
		subOrgName: null,
		termsAcceptedAt: null,
		tokenGrantFromSubOrg: false,
		requiresTokenPurchaseSupplementAcknowledgement: false,
		tokenPurchaseModuleEnabled: false,
		updatedAt: "2026-01-01T00:00:00.000Z",
		firmBranding,
		activeContext: "personal" as const,
		availableContexts: { personal: true, firm: null },
		...rest,
	}
}

describe("authProfileShouldPreferIncoming", () => {
	it("replaces an empty cache", () => {
		expect(authProfileShouldPreferIncoming(undefined, profile())).toBe(true)
	})

	it("keeps cached data when firm membership is unchanged", () => {
		const cached = profile()
		expect(authProfileShouldPreferIncoming(cached, profile())).toBe(false)
	})

	it("replaces a cache that is missing firm branding", () => {
		const incoming = profile({
			firmBranding: {
				subOrgId: "firm-1",
				name: "Armando Law",
				primaryColor: null,
				accentColor: null,
				logoUrl: null,
			},
			subOrgName: "Armando Law",
		})
		expect(authProfileShouldPreferIncoming(profile(), incoming)).toBe(true)
	})
})
