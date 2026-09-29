import { describe, expect, it } from "vitest"

import type { UserProfile } from "@repo/contracts"

import { collectExpiryHeaderBannerItems } from "./expiry-header-banner-items"

function profile(overrides: Partial<UserProfile> = {}): UserProfile {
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
		firmBranding: null,
		activeContext: "personal",
		availableContexts: { personal: true, firm: null },
		...overrides,
	}
}

describe("collectExpiryHeaderBannerItems", () => {
	it("includes identity renewal banner when the KYC window lapsed", () => {
		const items = collectExpiryHeaderBannerItems(
			profile({
				identityStatus: "unverified",
				identityLastExpiredAt: "2026-08-08T00:00:00.000Z",
			})
		)

		expect(items.some(item => item.id === "identity-renewal")).toBe(true)
		expect(items.find(item => item.id === "identity-renewal")?.message).toContain("14 days")
	})

	it("uses new-flow copy instead of the validity window when identity was reset for the new flow", () => {
		const items = collectExpiryHeaderBannerItems(
			profile({
				identityStatus: "unverified",
				identityLastExpiredAt: "2026-08-08T00:00:00.000Z",
				identityReverifyReason: "flow_upgrade",
			})
		)

		const message = items.find(item => item.id === "identity-renewal")?.message
		expect(message).toContain("new flow for identity verification")
		expect(message).not.toContain("14 days")
	})

	it("omits identity renewal banner when identity is still verified", () => {
		const items = collectExpiryHeaderBannerItems(profile())
		expect(items.some(item => item.id === "identity-renewal")).toBe(false)
	})

	it("omits identity renewal banner for roles outside client/enp", () => {
		const items = collectExpiryHeaderBannerItems(
			profile({
				role: "admin",
				accountRoleBadge: "client",
				identityStatus: "unverified",
				identityLastExpiredAt: "2026-08-08T00:00:00.000Z",
			})
		)
		expect(items.some(item => item.id === "identity-renewal")).toBe(false)
	})

	it("omits identity renewal banner for dedupe-enrolled users with a stale expiry marker", () => {
		const items = collectExpiryHeaderBannerItems(
			profile({
				identityStatus: "unverified",
				identityLastExpiredAt: "2026-08-08T00:00:00.000Z",
				identityDedupeEnrolled: true,
			})
		)
		expect(items.some(item => item.id === "identity-renewal")).toBe(false)
	})

	it("shows the blocked banner instead of renewal when the identity is a duplicate", () => {
		const items = collectExpiryHeaderBannerItems(
			profile({
				identityStatus: "rejected",
				identityLastExpiredAt: "2026-08-08T00:00:00.000Z",
				identityReviewReason: "dedupe_match",
			})
		)
		expect(items.find(item => item.id === "identity-blocked")?.message).toContain(
			"already registered"
		)
		expect(items.some(item => item.id === "identity-renewal")).toBe(false)
	})
})
