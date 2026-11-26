/// <reference types="@testing-library/jest-dom" />

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { UserProfile } from "@repo/contracts"

import { ProfilePageContent } from "./profile-page-content"

const updateProfile = vi.hoisted(() => vi.fn(async () => ({})))

const profile = vi.hoisted(() => ({
	current: {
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
	} as UserProfile,
}))

vi.mock("next/navigation", () => ({
	useSearchParams: () => new URLSearchParams("tab=your-details"),
	useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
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
		mutateAsync: updateProfile,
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
	IdentityVerificationCard: () => null,
}))

vi.mock("./daily-liveness-card", () => ({
	DailyLivenessCard: () => null,
}))

vi.mock("./profile-avatar-uploader", () => ({
	ProfileAvatarUploader: () => <div data-testid="avatar-uploader" />,
}))

vi.mock("./enp-availability-calendar-card", () => ({
	EnpAvailabilityCalendarCard: () => null,
}))
vi.mock("./enp-bionote-card", () => ({ EnpBionoteCard: () => null }))
vi.mock("./enp-payment-policy-card", () => ({ EnpPaymentPolicyCard: () => null }))
vi.mock("./enp-document-types-card", () => ({ EnpDocumentTypesCard: () => null }))
vi.mock("./enp-legal-specializations-card", () => ({ EnpLegalSpecializationsCard: () => null }))
vi.mock("./enp-notarial-act-rates-card", () => ({ EnpNotarialActRatesCard: () => null }))
vi.mock("./enp-profile-bento", () => ({ EnpProfileBento: () => null }))
vi.mock("./enp-profile-complete-cta", () => ({ EnpProfileCompleteCta: () => null }))
vi.mock("./enp-qredits-bank-transfer-card", () => ({ EnpQreditsBankTransferCard: () => null }))
vi.mock("./enp-reviews-card", () => ({ EnpReviewsCard: () => null }))
vi.mock("./enp-services-provided-card", () => ({ EnpServicesProvidedCard: () => null }))
vi.mock("./enp-tax-information-card", () => ({ EnpTaxInformationCard: () => null }))
vi.mock("./lawyer-profile-bento", () => ({ LawyerProfileBento: () => null }))
vi.mock("./lawyer-unlock-enp-cta", () => ({ LawyerUnlockEnpCta: () => null }))
vi.mock("./attestation-template-profile-card", () => ({
	AttestationTemplateProfileCard: () => null,
}))
vi.mock("@/features/enp-commission-certificate/components/enp-commission-certificate-card", () => ({
	EnpCommissionCertificateCard: () => null,
}))
vi.mock("@/features/firm-client-invite/components/firm-client-invite-qr-card", () => ({
	FirmClientInviteQrCard: () => null,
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

describe("Profile personal information suffix", () => {
	beforeEach(() => {
		updateProfile.mockClear()
		updateProfile.mockResolvedValue({})
		profile.current = {
			...profile.current,
			name: "Ana Cruz Jr.",
			firstName: "Ana",
			middleName: "",
			lastName: "Cruz",
			nameSuffix: "Jr.",
			phone: "09171234567",
		}
	})

	it("shows the current suffix in the personal information card", () => {
		renderPage()
		const card = screen.getByText("Personal Information").closest("div")
		expect(card).not.toBeNull()
		expect(screen.getByText("Suffix (optional)")).toBeInTheDocument()
		expect(screen.getByText("Jr.")).toBeInTheDocument()
	})

	it("saves an edited suffix through the profile update", async () => {
		const user = userEvent.setup()
		renderPage()

		await user.click(screen.getByRole("button", { name: "Edit" }))
		const suffix = screen.getByLabelText("Suffix (optional)")
		expect(suffix).toHaveValue("Jr.")
		await user.clear(suffix)
		await user.type(suffix, "III")
		await user.click(screen.getByRole("button", { name: "Save" }))

		await waitFor(() => expect(updateProfile).toHaveBeenCalledTimes(1))
		expect(updateProfile).toHaveBeenCalledWith(
			expect.objectContaining({
				firstName: "Ana",
				middleName: "",
				lastName: "Cruz",
				suffix: "III",
			})
		)
	})

	it("clears the suffix when the field is left empty", async () => {
		const user = userEvent.setup()
		renderPage()

		await user.click(screen.getByRole("button", { name: "Edit" }))
		await user.clear(screen.getByLabelText("Suffix (optional)"))
		await user.click(screen.getByRole("button", { name: "Save" }))

		await waitFor(() => expect(updateProfile).toHaveBeenCalledTimes(1))
		expect(updateProfile).toHaveBeenCalledWith(expect.objectContaining({ suffix: "" }))
	})
})
