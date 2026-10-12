import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { UserProfile } from "@repo/contracts"

import { SiteNav } from "@/features/navigation/components/site-nav"
import type { SiteRole } from "@/features/navigation/nav-config"

vi.mock("next/image", async () => {
	const React = await import("react")
	return {
		default: ({
			alt,
			priority: _priority,
			src,
			...props
		}: {
			alt: string
			priority?: boolean
			src: string
		}) => React.createElement("img", { alt, src, ...props }),
	}
})

vi.mock("next/navigation", () => ({
	usePathname: () => "/dashboard",
	useRouter: () => ({
		push: vi.fn(),
		replace: vi.fn(),
		refresh: vi.fn(),
	}),
}))

vi.mock("@/features/onboarding/api/profile-onboarding.hooks", () => ({
	useBootstrapRoleMutation: () => ({
		isPending: false,
		mutateAsync: vi.fn().mockResolvedValue(undefined),
	}),
}))

vi.mock("@/features/guided-tours/components/guided-tours-provider", () => ({
	GuidedToursProvider: ({ children }: { children: React.ReactNode }) => children,
}))

vi.mock("@/features/guided-tours/components/book-notarization-tour-launcher", () => ({
	BookNotarizationTourLauncher: () => null,
}))

vi.mock("@/features/guided-tours/components/client-dashboard-tour-launcher", () => ({
	ClientDashboardTourLauncher: () => null,
}))

vi.mock("@/features/guided-tours/components/enp-dashboard-tour-launcher", () => ({
	EnpDashboardTourLauncher: () => null,
}))

vi.mock("@/features/guided-tours/components/ien-live-enp-tour-launcher", () => ({
	IenLiveEnpTourLauncher: () => null,
}))

vi.mock("@/features/guided-tours/components/notarial-book-tour-launcher", () => ({
	NotarialBookTourLauncher: () => null,
}))

vi.mock("@/features/navigation/components/enp-document-upload-notifier", () => ({
	EnpDocumentUploadNotifier: () => null,
}))

vi.mock("@/features/navigation/components/enp-quote-paid-notifier", () => ({
	EnpQuotePaidNotifier: () => null,
}))

vi.mock("@/features/navigation/components/client-enp-reassignment-notifier", () => ({
	ClientEnpReassignmentNotifier: () => null,
}))

vi.mock("@/features/navigation/components/principal-document-approved-notifier", () => ({
	PrincipalDocumentApprovedNotifier: () => null,
}))

vi.mock("@/features/navigation/components/signing-link-sent-notifier", () => ({
	SigningLinkSentNotifier: () => null,
}))

vi.mock("motion/react", async () => {
	const React = await import("react")
	const createMotion = (tag: "button" | "div") => {
		const Component = React.forwardRef<
			HTMLElement,
			Record<string, unknown> & { children?: React.ReactNode }
		>(
			(
				{
					animate: _animate,
					children,
					exit: _exit,
					initial: _initial,
					layout: _layout,
					layoutId: _layoutId,
					transition: _transition,
					whileHover: _whileHover,
					whileTap: _whileTap,
					...props
				},
				ref
			) => React.createElement(tag, { ...props, ref }, children as React.ReactNode)
		)
		Component.displayName = `Motion.${tag}`
		return Component
	}

	return {
		AnimatePresence: ({ children }: { children: React.ReactNode }) =>
			React.createElement(React.Fragment, null, children),
		motion: {
			button: createMotion("button"),
			div: createMotion("div"),
		},
		useInView: () => true,
	}
})

vi.mock("@/core/context/theme-provider", () => ({
	useThemeTransition: () => ({
		resolvedTheme: "light",
		setTheme: vi.fn(),
	}),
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
}))

vi.mock("@/features/navigation/components/site-notifications-menu", () => ({
	SiteNotificationsMenu: () => null,
}))

vi.mock("@/features/navigation/context/navigation-layout-provider", () => ({
	useNavigationLayout: () => ({ layout: "topbar" }),
}))

vi.mock("@/features/realtime/components/site-realtime-client", () => ({
	SiteRealtimeClient: () => null,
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

function renderSiteNav(profileData: UserProfile, roleOverride?: SiteRole) {
	const queryClient = new QueryClient({
		defaultOptions: {
			queries: { retry: false },
		},
	})

	return render(
		<QueryClientProvider client={queryClient}>
			<SiteNav
				user={{
					email: profileData.email,
					image: profileData.avatarUrl,
					name: profileData.name,
				}}
				role={roleOverride ?? (profileData.role === "enp" ? "enp" : "client")}
				profile={profileData}
			/>
		</QueryClientProvider>
	)
}

describe("SiteNav account controls", () => {
	beforeEach(() => {
		Object.defineProperty(window, "matchMedia", {
			configurable: true,
			value: vi.fn(() => ({
				addEventListener: vi.fn(),
				matches: false,
				removeEventListener: vi.fn(),
			})),
		})
	})

	it("shows an ENP application button for non-ENP users and account details in the dialog", async () => {
		const user = userEvent.setup()
		renderSiteNav(profile())

		expect(screen.getByRole("button", { name: /apply as enp/i })).toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: /open account menu/i }))

		expect(screen.getByRole("dialog", { name: /account/i })).toBeInTheDocument()
		expect(screen.getByText("Maya Cruz")).toBeInTheDocument()
		expect(screen.getByText("maya@example.com")).toBeInTheDocument()
		expect(screen.getByText("Client")).toBeInTheDocument()
		expect(screen.getByText("KYC verified")).toBeInTheDocument()
		expect(screen.getByRole("link", { name: /my profile/i })).toHaveAttribute("href", "/profile")
		expect(screen.getByRole("link", { name: /settings/i })).toHaveAttribute("href", "/settings")
		expect(screen.getByRole("link", { name: /compliance & privacy/i })).toHaveAttribute(
			"href",
			"/profile?focus=kyc"
		)
		expect(screen.getByRole("link", { name: /help & support/i })).toHaveAttribute(
			"href",
			"/submit-ticket"
		)
		expect(screen.getByRole("button", { name: /sign out/i })).toBeInTheDocument()
	}, 15_000)

	it("shows an ENP certified badge instead of the application button for ENPs", () => {
		renderSiteNav(
			profile({
				role: "enp",
				hasEnpProfile: true,
				accountRoleBadge: "enp",
				rollNumber: "12345",
				commissionNumber: "NPN-001",
			})
		)

		expect(screen.getByText("ENP Certified")).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /apply as enp/i })).not.toBeInTheDocument()
	})

	it("uses refreshed bootstrap role over stale server role", () => {
		renderSiteNav(
			profile({
				role: "enp",
				hasEnpProfile: true,
				accountRoleBadge: "enp",
				rollNumber: "12345",
				commissionNumber: "NPN-001",
			}),
			"client"
		)

		expect(screen.getByText("ENP Certified")).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /apply as enp/i })).not.toBeInTheDocument()
	})
})
