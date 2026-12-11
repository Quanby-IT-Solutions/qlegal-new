/// <reference types="@testing-library/jest-dom" />

import { render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { UserProfile } from "@repo/contracts"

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
	it("greets the ENP without a client Notarize a Document CTA", () => {
		renderHome()

		expect(
			screen.getByRole("heading", { name: "Welcome back, Atty. Christian ENP!" })
		).toBeVisible()
		expect(screen.queryByRole("link", { name: "Notarize a Document" })).not.toBeInTheDocument()
	})
})

describe("EnpDashboardHome overview stats", () => {
	function stats() {
		const root = document.getElementById("enp-overview-stats")
		if (!root) throw new Error("missing enp-overview-stats")
		return within(root)
	}

	function valueClass(label: string) {
		return stats().getByRole("link", { name: new RegExp(label) }).querySelector("p")?.className ?? ""
	}

	it("applies the approved tinted surfaces to all four summary cards", () => {
		renderHome()

		const action = stats().getByRole("link", { name: /Action Required/ })
		expect(action.className).toContain("bg-[#FDEEEE]")
		expect(action.className).toContain("dark:bg-[#3A1E2B]")
		expect(action.className).toContain("[--flat-accent:#B42323]")
		expect(action.className).toContain("dark:[--flat-accent-ink:#F28B8B]")
		expect(valueClass("Action Required")).toContain("text-foreground")
		expect(valueClass("Action Required")).not.toContain("text-[var(--flat-accent)]")

		const appointments = stats().getByRole("link", { name: /Appointments/ })
		expect(appointments.className).toContain("bg-[#F3EFFB]")
		expect(appointments.className).toContain("dark:bg-[#261F55]")
		expect(appointments.className).toContain("[--flat-accent:#5A3A9E]")
		expect(appointments.className).toContain("dark:[--flat-accent-ink:#B9A5F0]")
		expect(valueClass("Appointments")).toContain("text-[var(--flat-accent)]")

		const earnings = stats().getByRole("link", { name: /Quoted earnings/ })
		expect(earnings.className).toContain("bg-[#EDF3FE]")
		expect(earnings.className).toContain("dark:bg-[#182D5E]")
		expect(earnings.className).toContain("[--flat-accent:#1F4FB8]")
		expect(earnings.className).toContain("dark:[--flat-accent-ink:#8FB4F5]")
		expect(valueClass("Quoted earnings")).toContain("text-[var(--flat-accent)]")

		const sessions = stats().getByRole("link", { name: /Active sessions/ })
		expect(sessions.className).toContain("bg-[#EAF6F4]")
		expect(sessions.className).toContain("dark:bg-[#133A47]")
		expect(sessions.className).toContain("[--flat-accent:#1C6E64]")
		expect(sessions.className).toContain("dark:[--flat-accent-ink:#7FD4C8]")
		expect(valueClass("Active sessions")).toContain("text-[var(--flat-accent)]")
	})

	it("turns the Action Required number red only when there is pending work", () => {
		const { unmount } = renderHome()
		expect(valueClass("Action Required")).toContain("text-foreground")
		expect(valueClass("Action Required")).not.toContain("text-[var(--flat-accent)]")
		unmount()

		render(
			<EnpDashboardHome
				profile={profile()}
				appointments={[]}
				appointmentsLoading={false}
				pendingCount={2}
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

		expect(valueClass("Action Required")).toContain("text-[var(--flat-accent)]")
		expect(valueClass("Action Required")).toContain(
			"dark:text-[var(--flat-accent-ink,var(--flat-accent))]"
		)
		expect(valueClass("Action Required")).not.toContain("text-foreground")
		expect(valueClass("Action Required")).not.toContain("--brand-red")
	})
})
