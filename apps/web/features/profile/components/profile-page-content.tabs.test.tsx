/// <reference types="@testing-library/jest-dom" />

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { UserProfile } from "@repo/contracts"

import { PROFILE_JUMP_HIGHLIGHT_CLASS } from "@/features/profile/lib/profile-tabs"

import { ProfilePageContent } from "./profile-page-content"

const nav = vi.hoisted(() => ({
	params: new URLSearchParams(),
	replace: vi.fn(),
}))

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
	IdentityVerificationCard: () => <div id="profile-kyc-verification">Identity verification</div>,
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

function enpProfile(): UserProfile {
	return baseProfile({
		role: "enp",
		accountRoleBadge: "enp",
		hasEnpProfile: true,
		rollNumber: "12345",
		commissionNumber: "NPN-001",
		notarization: { available: true },
	} as Partial<UserProfile>)
}

describe("Profile page jump buttons", () => {
	beforeEach(() => {
		nav.params = new URLSearchParams()
		nav.replace.mockClear()
		profile.current = baseProfile()
		window.history.replaceState(null, "", "/profile")
		vi.stubGlobal(
			"matchMedia",
			vi.fn().mockReturnValue({
				matches: false,
				addEventListener: vi.fn(),
				removeEventListener: vi.fn(),
			})
		)
	})

	it("shows the full client profile with no jump row or hidden panels", () => {
		renderPage()

		expect(screen.getByText("Personal Information")).toBeInTheDocument()
		expect(screen.queryByRole("navigation", { name: "Profile sections" })).not.toBeInTheDocument()
		expect(screen.queryByRole("tab")).not.toBeInTheDocument()
	})

	it("shows the full lawyer profile with no jump row", () => {
		profile.current = baseProfile({
			role: "enp",
			accountRoleBadge: "lawyer",
			hasEnpProfile: true,
			notarization: { available: false },
		} as Partial<UserProfile>)
		renderPage()

		expect(screen.getByText("Practice readiness")).toBeInTheDocument()
		expect(screen.getByText("Your details")).toBeInTheDocument()
		expect(screen.getByText("Consultation booking")).toBeInTheDocument()
		expect(screen.queryByText("Client reviews")).not.toBeInTheDocument()
		expect(screen.queryByText("Client feedback")).not.toBeInTheDocument()
		expect(screen.queryByRole("navigation", { name: "Profile sections" })).not.toBeInTheDocument()
	})

	it("keeps incomplete ENP applicants on the client profile without Lawyer portal or Qredits", () => {
		profile.current = baseProfile({
			role: "client",
			accountRoleBadge: "client",
			hasEnpProfile: true,
			notarization: { available: false, reason: "missing_roll" },
		} as Partial<UserProfile>)
		renderPage()

		expect(screen.getByText("Personal Information")).toBeInTheDocument()
		expect(screen.queryByText(/Lawyer portal/i)).not.toBeInTheDocument()
		expect(screen.queryByText("Practice readiness")).not.toBeInTheDocument()
		expect(screen.queryByTestId("tokens-summary")).not.toBeInTheDocument()
		expect(screen.queryByText("Qredits bank transfer")).not.toBeInTheDocument()
	})

	it("shows every ENP section at once, with Signature in the jump row", () => {
		profile.current = enpProfile()
		renderPage()

		expect(screen.getByRole("navigation", { name: "Profile sections" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Signature" })).toBeInTheDocument()
		expect(document.getElementById("enp-profile-readiness")).toHaveTextContent("Practice readiness")
		expect(document.getElementById("enp-profile-details")).toHaveTextContent("Your details")
		expect(document.getElementById("enp-profile-feedback")).toBeNull()
		expect(screen.queryByRole("button", { name: "Client Feedback" })).not.toBeInTheDocument()
		expect(screen.queryByText("Client feedback")).not.toBeInTheDocument()
		expect(screen.queryByText("Client reviews")).not.toBeInTheDocument()
		expect(document.getElementById("enp-profile-schedule")).toHaveTextContent("Availability")
		expect(document.getElementById("enp-profile-toolkit")).toHaveTextContent("Notarial Act")
		expect(document.getElementById("enp-profile-signature")).toHaveTextContent("Signature")
		expect(screen.getByText("Saved signature")).toBeInTheDocument()
		expect(screen.getByText("Personal Information")).toBeInTheDocument()
		expect(screen.queryByRole("tab")).not.toBeInTheDocument()
	})

	it("jumps to Signature, sets the hash, and highlights the section", async () => {
		const user = userEvent.setup()
		profile.current = enpProfile()
		HTMLElement.prototype.scrollIntoView = vi.fn()
		renderPage()

		await user.click(screen.getByRole("button", { name: "Signature" }))

		expect(window.location.hash).toBe("#signature")
		const section = document.querySelector("[data-profile-jump='signature']")
		expect(section).toHaveClass(PROFILE_JUMP_HIGHLIGHT_CLASS)
		expect(document.getElementById("enp-profile-signature")).toHaveFocus()
		expect(HTMLElement.prototype.scrollIntoView).toHaveBeenCalled()
	})

	it("highlights the containing section for ?focus=kyc", async () => {
		profile.current = enpProfile()
		nav.params = new URLSearchParams("focus=kyc")
		HTMLElement.prototype.scrollIntoView = vi.fn()
		renderPage()

		await waitFor(() => {
			expect(document.querySelector("[data-profile-jump='practice-readiness']")).toHaveClass(
				PROFILE_JUMP_HIGHLIGHT_CLASS
			)
		})
	})
})
