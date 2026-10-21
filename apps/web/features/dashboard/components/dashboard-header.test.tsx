/// <reference types="@testing-library/jest-dom" />

import { render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { UserProfile } from "@repo/contracts"

import { DashboardHeader } from "./dashboard-header"

vi.mock("next/navigation", () => ({
	useRouter: () => ({
		push: vi.fn(),
		replace: vi.fn(),
		refresh: vi.fn(),
	}),
}))

vi.mock("nextstepjs", () => ({
	useNextStep: () => ({
		startNextStep: vi.fn(),
	}),
}))

vi.mock("@/features/guided-tours/lib/guided-tours-enabled", () => ({
	GUIDED_TOURS_ENABLED: true,
}))

vi.mock("@/features/onboarding/api/profile-onboarding.hooks", () => ({
	useBootstrapRoleMutation: () => ({
		isPending: false,
		mutateAsync: vi.fn().mockResolvedValue(undefined),
	}),
}))

vi.mock("@/features/kyc/hooks/use-hyperverge-sdk", () => ({
	useHyperVergeSdk: () => ({
		error: null,
		isLoading: false,
		launch: vi.fn(),
	}),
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
		name: "Maya Cruz",
		firstName: "Maya",
		lastName: "Cruz",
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
		role: "client",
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

describe("DashboardHeader", () => {
	it("shows only the tour action in the desktop client action group", () => {
		render(<DashboardHeader initialProfile={profile()} />)

		expect(screen.getByRole("heading", { name: "Welcome back, Maya Cruz" })).toBeInTheDocument()

		const actions = screen.getByLabelText("Dashboard quick actions")

		expect(within(actions).getByText("Take a Tour")).toBeInTheDocument()
		expect(within(actions).queryByText("Apply as ENP")).not.toBeInTheDocument()
	})

	it("keeps the ENP application action in the mobile client action group", () => {
		render(<DashboardHeader initialProfile={profile()} />)

		const actions = screen.getByLabelText("Dashboard mobile quick actions")

		expect(within(actions).getByRole("button", { name: "Apply as ENP" })).toBeInTheDocument()
		expect(within(actions).getByText("Take a Tour")).toBeInTheDocument()
	})

	it("greets ENPs as Atty with their last name", () => {
		render(
			<DashboardHeader
				initialProfile={profile({
					role: "enp",
					accountRoleBadge: "lawyer",
					hasEnpProfile: true,
					name: "Clarence Vega",
					firstName: "Clarence",
					lastName: "Vega",
				})}
			/>
		)

		expect(screen.getByRole("heading", { name: "Welcome back, Atty Vega" })).toBeInTheDocument()
	})

	it("greets ENPs with the stored last name when the display name is surname-first", () => {
		render(
			<DashboardHeader
				initialProfile={profile({
					role: "enp",
					accountRoleBadge: "enp",
					hasEnpProfile: true,
					name: "VEGA, CLARENCE BALLERAS",
					firstName: "CLARENCE",
					middleName: "BALLERAS",
					lastName: "VEGA",
				})}
			/>
		)

		expect(screen.getByRole("heading", { name: "Welcome back, Atty VEGA" })).toBeInTheDocument()
	})

	it("greets clients with first and last name when the display name is surname-first", () => {
		render(
			<DashboardHeader
				initialProfile={profile({
					name: "VEGA, CLARENCE BALLERAS",
					firstName: "CLARENCE",
					middleName: "BALLERAS",
					lastName: "VEGA",
				})}
			/>
		)

		expect(screen.getByRole("heading", { name: "Welcome back, CLARENCE VEGA" })).toBeInTheDocument()
	})
})
