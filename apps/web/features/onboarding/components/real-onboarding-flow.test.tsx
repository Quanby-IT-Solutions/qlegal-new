import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { UserProfile } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { RealOnboardingFlow } from "@/features/onboarding/components/real-onboarding-flow"

const replace = vi.fn()
const updateProfileMutateAsync = vi.fn()

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: vi.fn(), replace }),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: vi.fn(),
}))

vi.mock("@/features/onboarding/components/certification-course-step", () => ({
	CertificationCourseStep: () => <div>Certification course</div>,
}))

vi.mock("@/features/onboarding/components/enp-cert-exam-step", () => ({
	EnpCertExamStep: () => <div>Certification exam</div>,
}))

vi.mock("@/features/onboarding/api/profile-onboarding.hooks", () => ({
	useBootstrapRoleMutation: () => ({
		isPending: false,
		mutateAsync: vi.fn(),
	}),
	useCancelEnpOnboardingMutation: () => ({
		isPending: false,
		mutateAsync: vi.fn(),
	}),
	useUpdateAuthProfileMutation: () => ({
		isPending: false,
		mutateAsync: updateProfileMutateAsync,
	}),
}))

vi.mock("@/features/enp-onboarding/api/enp-onboarding-sub-orgs.hooks", () => ({
	useEnpOnboardingSubOrgsQuery: () => ({
		isPending: false,
		isError: false,
		data: {
			items: [{ id: "suborg_quanby", name: "Quanby Legal" }],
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
		hasEnpProfile: true,
		accountRoleBadge: "lawyer",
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
		onboardingStep: "professional_profile",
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

async function renderFlow(profileData: UserProfile) {
	const { useAuthProfileMeQuery } = await import("@/features/dashboard/api/dashboard.hooks")
	vi.mocked(useAuthProfileMeQuery).mockReturnValue({
		data: profileData,
		isError: false,
		isPending: false,
		refetch: vi.fn(),
	} as unknown as ReturnType<typeof useAuthProfileMeQuery>)

	const queryClient = new QueryClient({
		defaultOptions: {
			queries: { retry: false },
		},
	})

	return render(
		<QueryClientProvider client={queryClient}>
			<RealOnboardingFlow />
		</QueryClientProvider>
	)
}

async function chooseNotCommissioned() {
	await userEvent.setup().click(screen.getByRole("button", { name: /not commissioned yet/i }))
}

describe("RealOnboardingFlow", () => {
	beforeEach(() => {
		replace.mockReset()
		updateProfileMutateAsync.mockReset()
	})

	it("places cancel beside save and continue on the practice details step", async () => {
		await renderFlow(profile())
		await chooseNotCommissioned()

		const cancels = screen.getAllByRole("button", { name: /cancel enp setup/i })
		const save = screen.getByRole("button", { name: /save and continue/i })
		const footer = save.closest("div")

		expect(screen.queryByText("Clicked by mistake?")).not.toBeInTheDocument()
		expect(cancels).toHaveLength(2)
		expect(footer).toContainElement(cancels[0]!)
		expect(footer).toContainElement(save)
		expect(footer).not.toContainElement(cancels[1]!)
	})

	it("requires Profile KYC before showing ENP setup steps", async () => {
		await renderFlow(profile({ identityStatus: "unverified" }))

		expect(screen.getByText("Identity verification required")).toBeInTheDocument()
		expect(
			screen.getByText(/we need to verify your identity before you can apply as an enp/i)
		).toBeInTheDocument()
		expect(screen.getByRole("link", { name: /go to profile verification/i })).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /save and continue/i })).not.toBeInTheDocument()
	})

	it("shows the partner group card only on the first ENP step", async () => {
		const { unmount } = await renderFlow(profile())
		await chooseNotCommissioned()

		expect(screen.getAllByText("Partner group")).not.toHaveLength(0)

		unmount()
		await renderFlow(profile({ onboardingStep: "certification_course" }))

		expect(screen.queryByText("Partner group")).not.toBeInTheDocument()
		expect(screen.getByRole("heading", { name: "Certification course" })).toBeInTheDocument()
	})

	it("blocks practice profile save when phone does not have nine local digits", async () => {
		const user = userEvent.setup()
		await renderFlow(profile())
		await chooseNotCommissioned()

		const phone = screen.getByLabelText("Phone")
		await user.clear(phone)
		await user.type(phone, "171234")
		await user.click(screen.getByRole("button", { name: /save and continue/i }))

		expect(updateProfileMutateAsync).not.toHaveBeenCalled()
		expect(screen.getByText("Enter the 9 digits after +639 (e.g. 171234567).")).toBeInTheDocument()
	})

	it("submits practice profile phone with the fixed +639 prefix", async () => {
		updateProfileMutateAsync.mockResolvedValue(undefined)
		const user = userEvent.setup()
		await renderFlow(profile({ phone: null }))
		await chooseNotCommissioned()

		expect(screen.getByText("+639")).toBeInTheDocument()

		const phone = screen.getByLabelText("Phone")
		await user.type(phone, "171234567")
		await user.click(screen.getByRole("button", { name: /save and continue/i }))

		expect(updateProfileMutateAsync).toHaveBeenCalledWith(
			expect.objectContaining({ phone: "+639171234567" })
		)
	})

	it("asks how to apply before showing the stepper", async () => {
		await renderFlow(profile())

		expect(
			screen.getByRole("heading", { name: "How would you like to apply?" })
		).toBeInTheDocument()
		expect(
			screen.getByRole("button", { name: /already a supreme court commissioned enp/i })
		).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /save and continue/i })).not.toBeInTheDocument()
	})

	it("shows only the certificate upload on the commissioned path and returns on Back", async () => {
		const user = userEvent.setup()
		await renderFlow(profile())

		await user.click(
			screen.getByRole("button", { name: /already a supreme court commissioned enp/i })
		)

		expect(screen.getByText("Attach Supreme Court ENP Commission Certificate")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: /submit for review/i })).toBeDisabled()
		expect(screen.queryByText("Partner group")).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /save and continue/i })).not.toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: /back/i }))
		expect(
			screen.getByRole("heading", { name: "How would you like to apply?" })
		).toBeInTheDocument()
	})

	it("hides the certificate card on the not-commissioned stepper", async () => {
		await renderFlow(profile())
		await chooseNotCommissioned()

		expect(screen.queryByText(/commission certificate/i)).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: /save and continue/i })).toBeInTheDocument()
	})

	it("skips the choice once the stepper is past step 1", async () => {
		await renderFlow(profile({ onboardingStep: "certification_course" }))

		expect(screen.queryByText("How would you like to apply?")).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /back/i })).not.toBeInTheDocument()
	})

	it("shows the pending certificate without redirecting while it awaits review", async () => {
		await renderFlow(
			profile({
				onboardingStep: "review",
				enpCommissionCertificate: {
					status: "pending",
					fileObjectId: null,
					submittedAt: null,
					reviewedAt: null,
					rejectionReason: null,
				} as unknown as UserProfile["enpCommissionCertificate"],
			})
		)

		// T-008 §6: role-neutral copy; the reviewer is the brand team, not "Superadmin".
		expect(
			screen.getByText(`. It is pending review by the ${brand.shortName} team.`, { exact: false })
		).toBeInTheDocument()
		expect(screen.queryByText("How would you like to apply?")).not.toBeInTheDocument()
		expect(replace).not.toHaveBeenCalled()
	})
})
