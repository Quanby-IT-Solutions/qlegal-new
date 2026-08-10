import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { UserProfile } from "@repo/contracts"

import { ClientSidebarShell } from "@/features/navigation/components/client-sidebar-shell"

vi.mock("next/navigation", () => ({
	usePathname: () => "/dashboard",
	useRouter: () => ({
		push: vi.fn(),
		replace: vi.fn(),
		refresh: vi.fn(),
	}),
}))

vi.mock("@/core/components/mode-toggle", () => ({
	ThemeSwitcher: () => null,
}))

vi.mock("@/features/auth/api/session.hooks", () => ({
	useSignOutMutation: () => ({
		isPending: false,
		mutate: vi.fn(),
	}),
}))

vi.mock("@/features/messages/api/messages.hooks", () => ({
	useConversationsQuery: () => ({ data: [] }),
}))

vi.mock("@/features/navigation/components/header-expiry-warnings", () => ({
	HeaderExpiryWarningIndicator: () => null,
	HeaderExpiryWarningStrip: () => null,
}))

vi.mock("@/features/navigation/components/site-notifications-menu", () => ({
	SiteNotificationsMenu: () => null,
}))

vi.mock("@/features/onboarding/api/profile-onboarding.hooks", () => ({
	useBootstrapRoleMutation: () => ({
		isPending: false,
		mutateAsync: vi.fn().mockResolvedValue(undefined),
	}),
}))

vi.mock("@/features/realtime/components/site-realtime-client", () => ({
	SiteRealtimeClient: () => null,
}))

vi.mock("motion/react", async () => {
	const React = await import("react")
	return {
		motion: {
			div: ({
				animate: _animate,
				children,
				initial: _initial,
				transition: _transition,
				...props
			}: React.ComponentProps<"div"> & {
				animate?: unknown
				initial?: unknown
				transition?: unknown
			}) => <div {...props}>{children}</div>,
		},
	}
})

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
		governmentIdValidation: null,
		hasEnpProfile: false,
		ibpDate: null,
		ibpNumber: null,
		id: "user-1",
		identityLastExpiredAt: null,
		identityStatus: "verified",
		identityVerificationValidityDays: 365,
		lmsCertificationEnabled: false,
		commissionApplicationsModuleEnabled: false,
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
		...overrides,
	}
}

function renderClientShell(profileData: UserProfile) {
	const queryClient = new QueryClient({
		defaultOptions: {
			queries: { retry: false },
		},
	})

	return render(
		<QueryClientProvider client={queryClient}>
			<ClientSidebarShell
				user={{
					email: profileData.email,
					image: profileData.avatarUrl,
					name: profileData.name,
				}}
				profile={profileData}
			>
				<div>Dashboard</div>
			</ClientSidebarShell>
		</QueryClientProvider>
	)
}

describe("ClientSidebarShell", () => {
	it("keeps the ENP application action available in the client account shell", () => {
		renderClientShell(profile())

		const mobileAction = screen.getByLabelText("Mobile ENP application action")
		expect(within(mobileAction).getByRole("button", { name: /apply as enp/i })).toBeInTheDocument()
	})
})
