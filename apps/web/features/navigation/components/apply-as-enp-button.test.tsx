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

	it("does not render while the profile is unavailable", () => {
		render(<ApplyAsEnpButton profile={null} visibility="mobile" />)

		expect(screen.queryByRole("button", { name: /apply as enp/i })).not.toBeInTheDocument()
	})

	it("does not render for certified ENP profiles", () => {
		render(
			<ApplyAsEnpButton
				profile={profile({
					accountRoleBadge: "enp",
					certificateStatus: "certified",
					hasEnpProfile: true,
					identityStatus: "verified",
					onboardingStep: "complete",
					role: "enp",
				})}
				visibility="mobile"
			/>
		)

		expect(screen.queryByRole("button", { name: /apply as enp/i })).not.toBeInTheDocument()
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

	it("bootstraps ENP and redirects to onboarding when KYC is verified", async () => {
		mutateAsync.mockResolvedValue(undefined)
		const user = userEvent.setup()
		render(
			<ApplyAsEnpButton profile={profile({ identityStatus: "verified" })} visibility="mobile" />
		)

		await user.click(screen.getByRole("button", { name: /apply as enp/i }))

		await waitFor(() => {
			expect(mutateAsync).toHaveBeenCalledWith({ role: "enp" })
		})
		expect(push).toHaveBeenCalledWith("/onboarding")
		expect(screen.queryByRole("heading", { name: /choose your partner group/i })).toBeNull()
	})

	it("forwards invite-link partner cookie on bootstrap", async () => {
		mutateAsync.mockResolvedValue(undefined)
		document.cookie = "enp_onboarding_sub_org=suborg_notario; path=/"
		document.cookie = "enp_onboarding_sub_org_locked=1; path=/"
		const user = userEvent.setup()
		render(
			<ApplyAsEnpButton profile={profile({ identityStatus: "verified" })} visibility="mobile" />
		)

		await user.click(screen.getByRole("button", { name: /apply as enp/i }))

		await waitFor(() => {
			expect(mutateAsync).toHaveBeenCalledWith({
				role: "enp",
				enpOnboardingSubOrgId: "suborg_notario",
				enpOnboardingSubOrgLocked: true,
			})
		})
		expect(push).toHaveBeenCalledWith("/onboarding")
	})

	it("continues in-progress ENP setup without re-bootstrapping", async () => {
		mutateAsync.mockResolvedValue(undefined)
		const user = userEvent.setup()
		render(
			<ApplyAsEnpButton
				profile={profile({
					identityStatus: "verified",
					hasEnpProfile: true,
					onboardingStep: "professional_profile",
					role: "client",
					subOrgId: "suborg_quanby",
					subOrgName: "Quanby Legal",
				})}
				visibility="mobile"
			/>
		)

		await user.click(screen.getByRole("button", { name: /continue enp setup/i }))

		await waitFor(() => {
			expect(push).toHaveBeenCalledWith("/onboarding")
		})
		expect(mutateAsync).not.toHaveBeenCalled()
		expect(screen.queryByRole("heading", { name: /your partner group/i })).toBeNull()
	})
})
