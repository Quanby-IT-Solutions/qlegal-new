/// <reference types="@testing-library/jest-dom" />

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { UserProfile } from "@repo/contracts"

import { ProfilePageContent } from "./profile-page-content"

const nav = vi.hoisted(() => {
	const state = {
		params: new URLSearchParams(),
		replace: vi.fn((url: string) => {
			const query = url.includes("?") ? url.slice(url.indexOf("?") + 1) : ""
			state.params = new URLSearchParams(query)
		}),
	}
	return state
})

const profile = vi.hoisted(() => ({
	current: {} as UserProfile,
}))

function baseProfile(overrides: Partial<UserProfile> = {}): UserProfile {
	return {
		id: "user-1",
		email: "ana@example.com",
		emailVerified: true,
		name: "Ana Cruz Jr.",
		firstName: "Ana",
		middleName: "",
		lastName: "Cruz",
		nameSuffix: "Jr.",
		role: "client",
		accountRoleBadge: "client",
		complianceAuditAccess: false,
		avatarUrl: null,
		phone: "09171234567",
		organization: null,
		position: null,
		namePrefix: null,
		identityStatus: "verified",
		dailyLivenessRequired: false,
		dailyLivenessComplete: true,
		dailyLivenessValidForDate: null,
		certificateStatus: "none",
		onboardingStep: "complete",
		rollNumber: null,
		rollDate: null,
		regionProvinceCity: null,
		officeAddress: null,
		commissionNumber: null,
		commissionExpiry: null,
		ptrNumber: null,
		ptrLocation: null,
		ptrDate: null,
		ibpNumber: null,
		ibpDate: null,
		mclePeriod: null,
		mcleNumber: null,
		mcleDate: null,
		residentialAddress: "123 Rizal Avenue",
		residentialBarangay: "San Antonio",
		residentialCityProvince: "Quezon City, Metro Manila",
		commissionArea: null,
		certificateId: null,
		subOrgId: null,
		identityLastExpiredAt: null,
		hasEnpProfile: false,
		lmsCertificationEnabled: false,
		termsAcceptedAt: "2026-01-01T00:00:00.000Z",
		commissionApplicationsModuleEnabled: false,
		notarizeModuleEnabled: false,
		appointmentsModuleEnabled: false,
		tokenPurchaseModuleEnabled: false,
		paymentsModuleEnabled: false,
		governmentIdExpiry: null,
		governmentIdType: null,
		governmentIdExpiryKind: null,
		createdAt: "2025-01-15T00:00:00.000Z",
		updatedAt: "2026-11-14T00:00:00.000Z",
		activeContext: "personal",
		availableContexts: { personal: true, firm: null },
		...overrides,
	} as UserProfile
}

vi.mock("next/navigation", () => ({
	useSearchParams: () => nav.params,
	useRouter: () => ({ push: vi.fn(), replace: nav.replace, refresh: vi.fn() }),
	usePathname: () => "/profile",
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({
		isPending: false,
		isError: false,
		data: profile.current,
		refetch: vi.fn(),
	}),
}))

vi.mock("@/features/onboarding/api/profile-onboarding.hooks", () => ({
	useUpdateAuthProfileMutation: () => ({
		mutateAsync: vi.fn(async () => ({})),
		isPending: false,
	}),
}))

vi.mock("@/features/firm-client-invite/api/firm-client-invite.hooks", () => ({
	useLeaveFirmOrganizationMutation: () => ({
		mutateAsync: vi.fn(),
		isPending: false,
	}),
}))

vi.mock("./identity-verification-card", () => ({
	IdentityVerificationCard: () => <div>Identity verification</div>,
}))
vi.mock("./daily-liveness-card", () => ({
	DailyLivenessCard: () => <div>Daily liveness</div>,
}))
vi.mock("./profile-avatar-uploader", () => ({
	ProfileAvatarUploader: () => <div data-testid="avatar-uploader" />,
}))
vi.mock("./enp-availability-calendar-card", () => ({
	EnpAvailabilityCalendarCard: () => <div>Availability calendar</div>,
}))
vi.mock("./enp-bionote-card", () => ({ EnpBionoteCard: () => <div>Bionote</div> }))
vi.mock("./enp-payment-policy-card", () => ({
	EnpPaymentPolicyCard: () => <div>Payment policy</div>,
}))
vi.mock("./enp-document-types-card", () => ({
	EnpDocumentTypesCard: () => <div>Document types</div>,
}))
vi.mock("./enp-legal-specializations-card", () => ({
	EnpLegalSpecializationsCard: () => <div>Specializations</div>,
}))
vi.mock("./enp-notarial-act-rates-card", () => ({
	EnpNotarialActRatesCard: () => <div>Act rates</div>,
}))
vi.mock("./enp-profile-complete-cta", () => ({
	EnpProfileCompleteCta: () => <div>Complete profile</div>,
}))
vi.mock("./enp-qredits-bank-transfer-card", () => ({
	EnpQreditsBankTransferCard: () => <div>Qredits bank transfer</div>,
}))
vi.mock("./enp-reviews-card", () => ({ EnpReviewsCard: () => <div>Client reviews</div> }))
vi.mock("./enp-services-provided-card", () => ({
	EnpServicesProvidedCard: () => <div>Services provided</div>,
}))
vi.mock("./enp-tax-information-card", () => ({
	EnpTaxInformationCard: () => <div>Tax information</div>,
}))
vi.mock("./attestation-template-profile-card", () => ({
	AttestationTemplateProfileCard: () => <div>Attestation template</div>,
}))
vi.mock("./lawyer-unlock-enp-cta", () => ({
	LawyerUnlockEnpCta: () => <div>Unlock ENP</div>,
}))
vi.mock("./saved-signature-card", () => ({
	SavedSignatureCard: () => <div>Saved signature</div>,
}))
vi.mock("./enp-notarial-seal-card", () => ({
	EnpNotarialSealBesideName: () => <div data-testid="notarial-seal" />,
}))
vi.mock("@/features/tokens/components/tokens-content", () => ({
	TokensContent: () => <div data-testid="tokens-summary">Tokens</div>,
}))
vi.mock("@/features/enp-commission-certificate/components/enp-commission-certificate-card", () => ({
	EnpCommissionCertificateCard: () => <div>Commission certificate</div>,
}))
vi.mock("@/features/firm-client-invite/components/firm-client-invite-qr-card", () => ({
	FirmClientInviteQrCard: () => <div>Firm invite</div>,
}))
vi.mock("@/features/enp-client-invite/components/enp-client-invite-qr-card", () => ({
	EnpClientInviteQrCard: () => <div>Client invite</div>,
}))
vi.mock("./public-page-card", () => ({
	PUBLIC_PAGE_BIONOTE_ANCHOR: "tour-public-bionote",
	PublicPageCard: () => <div>Public page</div>,
}))

function renderPage() {
	const client = new QueryClient({
		defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
	})
	return render(
		<QueryClientProvider client={client}>
			<ProfilePageContent />
		</QueryClientProvider>
	)
}

function selectedTabName() {
	return screen.getAllByRole("tab").find(tab => tab.getAttribute("aria-selected") === "true")
		?.textContent
}

describe("Profile page section tabs", () => {
	beforeEach(() => {
		nav.params = new URLSearchParams()
		nav.replace.mockClear()
		profile.current = baseProfile()
	})

	it("selects Overview by default and only shows Overview and Your Details for clients", () => {
		renderPage()

		expect(selectedTabName()).toBe("Overview")
		expect(screen.getByRole("tab", { name: "Your Details" })).toBeInTheDocument()
		expect(screen.queryByRole("tab", { name: "Practice Readiness" })).not.toBeInTheDocument()
		expect(screen.queryByRole("tab", { name: "Client Feedback" })).not.toBeInTheDocument()
		expect(screen.queryByRole("tab", { name: "Consultation Booking" })).not.toBeInTheDocument()
		expect(screen.queryByRole("tab", { name: "Notarial Act" })).not.toBeInTheDocument()
		expect(screen.queryByText("Personal Information")).not.toBeInTheDocument()
	})

	it("opens Your Details from the tab and writes ?tab= to the URL", async () => {
		const user = userEvent.setup()
		const view = renderPage()

		await user.click(screen.getByRole("tab", { name: "Your Details" }))
		expect(nav.replace).toHaveBeenCalled()
		const url = String(nav.replace.mock.calls.at(-1)?.[0])
		expect(url).toContain("tab=your-details")

		view.rerender(
			<QueryClientProvider
				client={
					new QueryClient({
						defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
					})
				}
			>
				<ProfilePageContent />
			</QueryClientProvider>
		)

		expect(selectedTabName()).toBe("Your Details")
		expect(screen.getByText("Personal Information")).toBeInTheDocument()
	})

	it("restores the tab from ?tab= after a refresh", () => {
		nav.params = new URLSearchParams("tab=your-details")
		renderPage()
		expect(selectedTabName()).toBe("Your Details")
		expect(screen.getByText("Personal Information")).toBeInTheDocument()
	})

	it("falls back to Overview for invalid or forbidden client tabs and does not show ENP cards", () => {
		nav.params = new URLSearchParams("tab=practice-readiness")
		renderPage()

		expect(selectedTabName()).toBe("Overview")
		expect(screen.queryByText("Practice readiness")).not.toBeInTheDocument()
		expect(nav.replace).toHaveBeenCalled()
		expect(String(nav.replace.mock.calls.at(-1)?.[0])).toContain("tab=overview")
	})

	it("opens the tab that contains a focus target even when tab disagrees", () => {
		nav.params = new URLSearchParams("tab=overview&focus=kyc")
		renderPage()

		expect(selectedTabName()).toBe("Your Details")
		expect(screen.getByText("Identity verification")).toBeInTheDocument()
	})

	it("shows the five lawyer tabs and not Notarial Act or Signature", async () => {
		const user = userEvent.setup()
		profile.current = baseProfile({
			role: "enp",
			accountRoleBadge: "lawyer",
			hasEnpProfile: true,
			notarization: { available: false },
		} as Partial<UserProfile>)
		nav.params = new URLSearchParams("tab=client-feedback")
		renderPage()

		expect(screen.getByRole("tab", { name: "Overview" })).toBeInTheDocument()
		expect(screen.getByRole("tab", { name: "Practice Readiness" })).toBeInTheDocument()
		expect(screen.getByRole("tab", { name: "Your Details" })).toBeInTheDocument()
		expect(screen.getByRole("tab", { name: "Client Feedback" })).toBeInTheDocument()
		expect(screen.getByRole("tab", { name: "Consultation Booking" })).toBeInTheDocument()
		expect(screen.queryByRole("tab", { name: "Notarial Act" })).not.toBeInTheDocument()
		expect(screen.queryByRole("tab", { name: "Signature" })).not.toBeInTheDocument()
		expect(selectedTabName()).toBe("Client Feedback")
		expect(screen.getByText("Client reviews")).toBeInTheDocument()

		await user.click(screen.getByRole("tab", { name: "Consultation Booking" }))
		expect(String(nav.replace.mock.calls.at(-1)?.[0])).toContain("tab=consultation-booking")
	})

	it("shows Notarial Act and Signature tabs for ENP accounts", () => {
		profile.current = baseProfile({
			role: "enp",
			accountRoleBadge: "enp",
			hasEnpProfile: true,
			rollNumber: "12345",
			commissionNumber: "NPN-001",
			notarization: { available: true },
		} as Partial<UserProfile>)
		nav.params = new URLSearchParams("tab=signature")
		renderPage()

		expect(screen.getByRole("tab", { name: "Notarial Act" })).toBeInTheDocument()
		expect(screen.getByRole("tab", { name: "Signature" })).toBeInTheDocument()
		expect(selectedTabName()).toBe("Signature")
		expect(screen.getByText("Saved signature")).toBeInTheDocument()
	})

	it("opens Notarial Act when focus=attestation is set on an ENP profile", () => {
		profile.current = baseProfile({
			role: "enp",
			accountRoleBadge: "enp",
			hasEnpProfile: true,
			rollNumber: "12345",
			commissionNumber: "NPN-001",
			notarization: { available: true },
		} as Partial<UserProfile>)
		nav.params = new URLSearchParams("tab=overview&focus=attestation")
		renderPage()

		expect(selectedTabName()).toBe("Notarial Act")
		expect(screen.getByText("Attestation template")).toBeInTheDocument()
	})
})
