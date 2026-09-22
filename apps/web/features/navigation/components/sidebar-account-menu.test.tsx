import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { UserProfile } from "@repo/contracts"

import { SidebarAccountMenu } from "@/features/navigation/components/sidebar-account-menu"

const { launchHyperverge, mutateAsync, push, toastError } = vi.hoisted(() => ({
	launchHyperverge: vi.fn(),
	mutateAsync: vi.fn(),
	push: vi.fn(),
	toastError: vi.fn(),
}))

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
		error: toastError,
	},
}))

vi.mock("@/features/kyc/hooks/use-hyperverge-sdk", () => ({
	useHyperVergeSdk: () => ({
		error: null,
		isLoading: false,
		launch: launchHyperverge,
	}),
}))

vi.mock("@/features/auth/api/session.hooks", () => ({
	useSignOutMutation: () => ({
		isPending: false,
		mutate: vi.fn(),
	}),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useSessionBootstrapQuery: (initialProfile?: UserProfile | null) => ({
		data: initialProfile,
	}),
	useAuthProfileMeQuery: () => ({
		data: undefined,
		refetch: vi.fn(),
	}),
	useSwitchWorkspaceMutation: () => ({
		isPending: false,
		mutateAsync: vi.fn(),
	}),
}))

vi.mock("@tanstack/react-query", async () => {
	const actual = await vi.importActual<typeof import("@tanstack/react-query")>(
		"@tanstack/react-query"
	)
	return {
		...actual,
		useQueryClient: () => ({
			invalidateQueries: vi.fn(),
			setQueryData: vi.fn(),
			getQueryData: vi.fn(),
		}),
	}
})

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

describe("SidebarAccountMenu", () => {
	beforeEach(() => {
		push.mockReset()
		mutateAsync.mockReset()
		toastError.mockReset()
		launchHyperverge.mockReset()
	})

	it("opens the KYC dialog instead of showing the bootstrap error toast for unverified users", async () => {
		mutateAsync.mockRejectedValue(
			new Error("Complete identity verification on your Profile before applying as an ENP.")
		)
		const user = userEvent.setup()
		const unverifiedProfile = profile()

		render(
			<SidebarAccountMenu
				user={{ name: unverifiedProfile.name, email: unverifiedProfile.email }}
				profile={unverifiedProfile}
				role="client"
			/>
		)

		await user.click(screen.getByRole("button", { name: /apply as enp/i }))

		expect(mutateAsync).not.toHaveBeenCalled()
		expect(toastError).not.toHaveBeenCalled()
		expect(screen.getByRole("heading", { name: /identity verification required/i })).toBeTruthy()
		await user.click(screen.getByRole("button", { name: /verify identity/i }))

		expect(launchHyperverge).toHaveBeenCalledTimes(1)
	})
})
