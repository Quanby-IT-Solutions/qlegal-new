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
	it("includes identity renewal banner when a previous verification lapsed", () => {
		const items = collectExpiryHeaderBannerItems(
			profile({
				identityStatus: "unverified",
				identityLastExpiredAt: "2026-08-08T00:00:00.000Z",
			})
		)

		const message = items.find(item => item.id === "identity-renewal")?.message
		expect(message).toContain("no longer active")
		expect(message).not.toMatch(/\bdays?\b/i)
	})

	it("uses new-flow copy when identity was reset for the new flow", () => {
		const items = collectExpiryHeaderBannerItems(
			profile({
				identityStatus: "unverified",
				identityLastExpiredAt: "2026-08-08T00:00:00.000Z",
				identityReverifyReason: "flow_upgrade",
			})
		)

		const message = items.find(item => item.id === "identity-renewal")?.message
		expect(message).toContain("new flow for identity verification")
		expect(message).not.toMatch(/\bdays?\b/i)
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

	it("says the ID expires today on the Manila expiry date", () => {
		const items = collectExpiryHeaderBannerItems(
			profile({
				governmentIdValidation: {
					status: "expires_today",
					daysRemaining: 0,
					warningTier: null,
					expiresToday: true,
					withinGrace: false,
					blocked: false,
					lapseIdentity: false,
					blockReason: null,
					governmentIdExpiry: "2026-11-10",
					pendingReview: false,
					gracePeriodDays: 3,
				},
			})
		)
		const message = items.find(item => item.id === "government-id")?.message
		expect(message).toContain("expires today")
		expect(message).toContain("2026-11-10")
		expect(message).not.toContain("1 calendar day")
	})

	it("keeps the 1-day warning on the Manila day before expiry", () => {
		const items = collectExpiryHeaderBannerItems(
			profile({
				governmentIdValidation: {
					status: "expiring",
					daysRemaining: 1,
					warningTier: 1,
					expiresToday: false,
					withinGrace: false,
					blocked: false,
					lapseIdentity: false,
					blockReason: null,
					governmentIdExpiry: "2026-11-10",
					pendingReview: false,
					gracePeriodDays: 3,
				},
			})
		)
		expect(items.find(item => item.id === "government-id")?.message).toContain("1 calendar day")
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
