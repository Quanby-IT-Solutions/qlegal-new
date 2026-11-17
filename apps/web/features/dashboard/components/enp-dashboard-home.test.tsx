/// <reference types="@testing-library/jest-dom" />

import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { UserProfile } from "@repo/contracts"

import { bookAppointmentHref } from "@/features/notary-directory/lib/book-appointment-tabs"

import { EnpDashboardHome } from "./enp-dashboard-home"

vi.mock("@/features/guided-tours/components/start-enp-dashboard-tour-button", () => ({
	StartEnpDashboardTourButton: () => null,
}))

function profile(overrides: Partial<UserProfile> = {}): UserProfile {
	const { firmBranding = null, ...profileOverrides } = overrides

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
		email: "enp@example.com",
		emailVerified: true,
		governmentIdExpiry: null,
		governmentIdType: null,
		governmentIdExpiryKind: null,
		governmentIdValidation: null,
		hasEnpProfile: true,
		accountRoleBadge: "enp",
		ibpDate: null,
		ibpNumber: null,
		id: "enp-1",
		identityLastExpiredAt: null,
		identityStatus: "verified",
		dailyLivenessRequired: false,
		dailyLivenessComplete: true,
		dailyLivenessValidForDate: null,
		lmsCertificationEnabled: false,
		commissionApplicationsModuleEnabled: false,
		notarizeModuleEnabled: false,
		appointmentsModuleEnabled: false,
		tokenPurchaseModuleEnabled: false,
		tokenGrantFromSubOrg: false,
		requiresTokenPurchaseSupplementAcknowledgement: false,
		paymentsModuleEnabled: false,
		mcleDate: null,
		mcleNumber: null,
		mclePeriod: null,
		name: "Christian ENP",
		firstName: "Christian",
		lastName: "ENP",
		namePrefix: null,
		officeAddress: null,
		onboardingStep: "complete",
		organization: null,
		phone: null,
		position: null,
		ptrDate: null,
		ptrLocation: null,
		ptrNumber: null,
		regionProvinceCity: null,
		residentialAddress: null,
		role: "enp",
		rollDate: null,
		rollNumber: null,
		subOrgId: null,
		termsAcceptedAt: null,
		updatedAt: "2026-01-01T00:00:00.000Z",
		...profileOverrides,
		firmBranding,
		activeContext: "personal" as const,
		availableContexts: { personal: true, firm: null },
	}
}

function renderHome(overrides: Partial<UserProfile> = {}) {
	return render(
		<EnpDashboardHome
			profile={profile(overrides)}
			appointments={[]}
			appointmentsLoading={false}
			pendingCount={0}
			activeCount={0}
			upcomingCount={0}
			completedCount={0}
			appointmentTotal={0}
			quotedTotal={0}
			certificationLabel="Certified"
			onboardingLabel="Complete"
			scLabel="Active"
			scHint=""
			certId=""
			certified
			certificateHint={null}
			canViewCertificate={false}
			certificateViewDisabled
			onViewCertificate={() => undefined}
			onDownloadCertificate={() => undefined}
			onRefreshCertificate={() => undefined}
			refreshing={false}
			courseHref={null}
			verifyHref={null}
			commissionHref={"/profile"}
			commissionLabel="Commission"
			showCommission={false}
		/>
	)
}

describe("EnpDashboardHome welcome header", () => {
	it("renders a Book a Notarization button to the Transactions find-notary tab", () => {
		renderHome()

		expect(
			screen.getByRole("heading", { name: "Welcome back, Atty. Christian ENP!" })
		).toBeVisible()
		const link = screen.getByRole("link", { name: "Book a Notarization" })
		expect(link).toHaveAttribute("href", bookAppointmentHref("find-notary"))
		expect(link).toHaveAttribute("href", "/transactions?tab=find-notary")
	})
})
