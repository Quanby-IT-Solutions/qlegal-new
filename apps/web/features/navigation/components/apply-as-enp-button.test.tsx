import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { UserProfile } from "@repo/contracts"

import { ApplyAsEnpButton } from "@/features/navigation/components/apply-as-enp-button"

const push = vi.fn()
const mutateAsync = vi.fn()
const launchHyperverge = vi.fn()

vi.mock("next/navigation", () => ({
	useRouter: () => ({
		push,
		replace: vi.fn(),
		refresh: vi.fn(),
	}),
}))

vi.mock("sonner", () => ({
	toast: {
		message: vi.fn(),
		error: vi.fn(),
	},
}))

vi.mock("@/features/kyc/hooks/use-hyperverge-sdk", () => ({
	useHyperVergeSdk: () => ({
		error: null,
		isLoading: false,
		launch: launchHyperverge,
	}),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({
		data: undefined,
		refetch: vi.fn(),
	}),
}))

vi.mock("@/features/onboarding/api/profile-onboarding.hooks", () => ({
	useBootstrapRoleMutation: () => ({
		isPending: false,
		mutateAsync,
	}),
}))

vi.mock("@/features/enp-onboarding/api/enp-onboarding-sub-orgs.hooks", () => ({
	useEnpOnboardingSubOrgsQuery: () => ({
		isPending: false,
		isError: false,
		data: {
			items: [
				{ id: "suborg_quanby", name: "Quanby Legal" },
				{ id: "suborg_notario", name: "NotarioPH" },
			],
		},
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
		identityStatus: "unverified",
		dailyLivenessRequired: false,
		dailyLivenessComplete: true,
		dailyLivenessValidForDate: null,
		identityVerificationValidityDays: 365,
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

describe("ApplyAsEnpButton", () => {
	beforeEach(() => {
		push.mockReset()
		mutateAsync.mockReset()
		launchHyperverge.mockReset()
		document.cookie = "enp_onboarding_sub_org=; path=/; max-age=0"
		document.cookie = "enp_onboarding_sub_org_locked=; path=/; max-age=0"
	})

	it("opens KYC dialog instead of bootstrapping when unverified", async () => {
		const user = userEvent.setup()
		render(<ApplyAsEnpButton profile={profile()} visibility="mobile" />)

		await user.click(screen.getByRole("button", { name: /apply as enp/i }))

		expect(mutateAsync).not.toHaveBeenCalled()
		expect(push).not.toHaveBeenCalled()
		expect(screen.getByRole("heading", { name: /identity verification required/i })).toBeTruthy()
		expect(
			screen.getByText(/we need to verify your identity before you can apply as an enp/i)
		).toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: /verify identity/i }))

		expect(launchHyperverge).toHaveBeenCalledTimes(1)
	})

	it("opens partner dialog then bootstraps ENP when KYC is verified", async () => {
		mutateAsync.mockResolvedValue(undefined)
		const user = userEvent.setup()
		render(
			<ApplyAsEnpButton profile={profile({ identityStatus: "verified" })} visibility="mobile" />
		)

		await user.click(screen.getByRole("button", { name: /apply as enp/i }))

		expect(mutateAsync).not.toHaveBeenCalled()
		expect(screen.getByRole("heading", { name: /choose your partner group/i })).toBeTruthy()

		await user.click(screen.getByRole("button", { name: /^continue$/i }))

		await waitFor(() => {
			expect(mutateAsync).toHaveBeenCalledWith({
				role: "enp",
				enpOnboardingSubOrgId: "suborg_quanby",
				enpOnboardingSubOrgLocked: false,
			})
		})
		expect(push).toHaveBeenCalledWith("/onboarding")
	})

	it("allows no partner group and assigns Quanby Legal by default", async () => {
		mutateAsync.mockResolvedValue(undefined)
		const user = userEvent.setup()
		render(
			<ApplyAsEnpButton profile={profile({ identityStatus: "verified" })} visibility="mobile" />
		)

		await user.click(screen.getByRole("button", { name: /apply as enp/i }))

		expect(screen.getByRole("combobox", { name: /partner group/i })).toHaveTextContent(
			"No partner group"
		)

		await user.click(screen.getByRole("button", { name: /^continue$/i }))

		await waitFor(() => {
			expect(mutateAsync).toHaveBeenCalledWith({
				role: "enp",
				enpOnboardingSubOrgId: "suborg_quanby",
				enpOnboardingSubOrgLocked: false,
			})
		})
		expect(push).toHaveBeenCalledWith("/onboarding")
	})

	it("opens partner dialog for in-progress ENP and saves partner before onboarding", async () => {
		mutateAsync.mockResolvedValue(undefined)
		const user = userEvent.setup()
		render(
			<ApplyAsEnpButton
				profile={profile({
					identityStatus: "verified",
					hasEnpProfile: true,
					onboardingStep: "professional_profile",
					role: "enp",
					subOrgId: "suborg_quanby",
					subOrgName: "Quanby Legal",
				})}
				visibility="mobile"
			/>
		)

		await user.click(screen.getByRole("button", { name: /continue enp setup/i }))

		expect(screen.getByRole("heading", { name: /your partner group/i })).toBeTruthy()
		expect(screen.getByText(/Current assignment:/i)).toHaveTextContent("Quanby Legal")

		await user.click(screen.getByRole("button", { name: /continue to onboarding/i }))

		await waitFor(() => {
			expect(mutateAsync).toHaveBeenCalledWith({
				role: "enp",
				enpOnboardingSubOrgId: "suborg_quanby",
				enpOnboardingSubOrgLocked: false,
			})
		})
		expect(push).toHaveBeenCalledWith("/onboarding")
	})
})
