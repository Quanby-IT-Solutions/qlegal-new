import { describe, expect, it } from "vitest"

import type { SessionBootstrap } from "@repo/contracts"

import {
	canCompletePlatformEntry,
	isPlatformEntryKycExempt,
	needsPlatformEntryModal,
	resolveTermsModalIdentityStatus,
} from "@/features/auth/lib/terms-platform-entry-gate"

function bootstrap(overrides: Partial<SessionBootstrap> = {}): SessionBootstrap {
	return {
		id: "user-1",
		email: "user@example.com",
		name: "User",
		role: "client",
		accountRoleBadge: "client",
		avatarUrl: null,
		termsAcceptedAt: null,
		hasEnpProfile: false,
		onboardingStep: "complete",
		identityStatus: "unverified",
		dailyLivenessRequired: false,
		dailyLivenessComplete: true,
		dailyLivenessValidForDate: null,
		complianceAuditAccess: false,
		commissionApplicationsModuleEnabled: false,
		notarizeModuleEnabled: true,
		appointmentsModuleEnabled: true,
		tokenPurchaseModuleEnabled: true,
		paymentsModuleEnabled: true,
		firmBranding: null,
		activeContext: "personal",
		availableContexts: { personal: true, firm: null },
		...overrides,
	}
}

describe("needsPlatformEntryModal", () => {
	it("requires modal when terms are not accepted", () => {
		expect(needsPlatformEntryModal(bootstrap())).toBe(true)
	})

	it("requires modal when terms accepted but identity is unverified", () => {
		expect(
			needsPlatformEntryModal(
				bootstrap({ termsAcceptedAt: "2026-01-01T00:00:00.000Z", identityStatus: "unverified" })
			)
		).toBe(true)
	})

	it("skips the KYC modal for an invited enterprise admin after terms are accepted", () => {
		expect(
			needsPlatformEntryModal(
				bootstrap({ role: "sub_org_admin", termsAcceptedAt: "2026-01-01T00:00:00.000Z" })
			)
		).toBe(false)
	})

	it("clears modal when terms accepted and identity verified", () => {
		expect(
			needsPlatformEntryModal(
				bootstrap({ termsAcceptedAt: "2026-01-01T00:00:00.000Z", identityStatus: "verified" })
			)
		).toBe(false)
	})

	it("clears modal for sub_org_admin with accepted terms, even without KYC", () => {
		expect(
			needsPlatformEntryModal(
				bootstrap({
					role: "sub_org_admin",
					termsAcceptedAt: "2026-01-01T00:00:00.000Z",
					identityStatus: "unverified",
				})
			)
		).toBe(false)
	})

	it("clears modal for the Operations Admin (maxwell) with accepted terms, even without KYC (T-008 D4)", () => {
		expect(isPlatformEntryKycExempt("maxwell")).toBe(true)
		expect(
			needsPlatformEntryModal(
				bootstrap({
					role: "maxwell",
					termsAcceptedAt: "2026-01-01T00:00:00.000Z",
					identityStatus: "unverified",
				})
			)
		).toBe(false)
		// Terms are still required, like every other admin role.
		expect(needsPlatformEntryModal(bootstrap({ role: "maxwell", termsAcceptedAt: null }))).toBe(
			true
		)
	})

	it("still requires modal for sub_org_admin when terms not accepted", () => {
		expect(
			needsPlatformEntryModal(bootstrap({ role: "sub_org_admin", termsAcceptedAt: null }))
		).toBe(true)
	})
})

describe("canCompletePlatformEntry", () => {
	it("requires acknowledgement when terms are not yet accepted", () => {
		expect(
			canCompletePlatformEntry({
				isFinalStep: true,
				kycVerified: true,
				termsAlreadyAccepted: false,
				acknowledgementChecked: false,
			})
		).toBe(false)
		expect(
			canCompletePlatformEntry({
				isFinalStep: true,
				kycVerified: true,
				termsAlreadyAccepted: false,
				acknowledgementChecked: true,
			})
		).toBe(true)
	})

	it("allows OAuth pre-consent path when terms already accepted and KYC verified", () => {
		expect(
			canCompletePlatformEntry({
				isFinalStep: true,
				kycVerified: true,
				termsAlreadyAccepted: true,
				acknowledgementChecked: false,
			})
		).toBe(true)
	})

	it("blocks accept until KYC is verified", () => {
		expect(
			canCompletePlatformEntry({
				isFinalStep: true,
				kycVerified: false,
				termsAlreadyAccepted: false,
				acknowledgementChecked: true,
			})
		).toBe(false)
	})

	it("unlocks accept after a healed live verified status", () => {
		const identityStatus = resolveTermsModalIdentityStatus("verified", "unverified")
		expect(identityStatus).toBe("verified")
		expect(
			canCompletePlatformEntry({
				isFinalStep: true,
				kycVerified: identityStatus === "verified",
				termsAlreadyAccepted: false,
				acknowledgementChecked: true,
			})
		).toBe(true)
	})
})

describe("resolveTermsModalIdentityStatus", () => {
	it("keeps bootstrap status until a live status arrives", () => {
		expect(resolveTermsModalIdentityStatus(undefined, "unverified")).toBe("unverified")
	})

	it("adopts a live verified status after the already-verified heal path", () => {
		expect(resolveTermsModalIdentityStatus("verified", "unverified")).toBe("verified")
	})
})
