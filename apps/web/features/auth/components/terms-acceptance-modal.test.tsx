import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { brand } from "@/core/brand/brand"
import { TermsAcceptanceModal } from "@/features/auth/components/terms-acceptance-modal"

const { acceptTerms, refresh, signOutMutate } = vi.hoisted(() => ({
	acceptTerms: vi.fn(),
	refresh: vi.fn(),
	signOutMutate: vi.fn(),
}))

vi.mock("next/navigation", () => ({
	useRouter: () => ({
		refresh,
	}),
}))

vi.mock("@/services/orpc/client", () => ({
	orpcClient: {
		authProfile: {
			acceptTerms,
		},
	},
}))

vi.mock("@/features/kyc/components/kyc-name-review-dialog", () => ({
	KycNameReviewDialog: () => null,
}))

vi.mock("@/features/kyc/hooks/use-hyperverge-sdk", () => ({
	useHyperVergeSdk: () => ({
		error: null,
		isLoading: false,
		launch: vi.fn(),
	}),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({
		data: undefined,
		refetch: vi.fn(),
	}),
}))

vi.mock("@/features/kyc/hooks/use-pending-identity-status-refresh", () => ({
	usePendingIdentityStatusRefresh: vi.fn(),
}))

vi.mock("@/features/kyc/api/identity-workflow-flags.hooks", () => ({
	useIdentityLatestWorkflowFlagsQuery: () => ({
		data: { workflowFlags: [] },
		isLoading: false,
		refetch: vi.fn(),
	}),
}))

vi.mock("@/features/auth/api/session.hooks", () => ({
	useSignOutMutation: () => ({
		isPending: false,
		mutate: signOutMutate,
	}),
}))

function renderModal() {
	const queryClient = new QueryClient({
		defaultOptions: {
			mutations: { retry: false },
			queries: { retry: false },
		},
	})

	return render(
		<QueryClientProvider client={queryClient}>
			<TermsAcceptanceModal
				initialTermsAcceptedAt={null}
				initialIdentityStatus="verified"
				role="client"
			/>
		</QueryClientProvider>
	)
}

describe("TermsAcceptanceModal", () => {
	beforeEach(() => {
		acceptTerms.mockReset()
		refresh.mockReset()
		signOutMutate.mockReset()
		sessionStorage.clear()
	})

	it("shows the consent checkbox only after all three documents are reached", async () => {
		const user = userEvent.setup()
		renderModal()

		expect(screen.getByRole("heading", { name: /before you enter the platform/i })).toBeTruthy()
		expect(
			screen.getByText(/read all 3 documents, verify your identity on the final step/i)
		).toBeInTheDocument()
		expect(screen.queryByText(/document 1 of 3/i)).toBeNull()
		expect(screen.getByText(/republic act no\. 10173/i)).toBeInTheDocument()
		expect(screen.queryByRole("checkbox", { name: /i have read and accept the terms/i })).toBeNull()

		const firstContinue = screen.getByRole("button", { name: /continue to next document/i })
		expect(firstContinue).toBeEnabled()
		await user.click(firstContinue)

		expect(screen.queryByText(/document 2 of 3/i)).toBeNull()
		expect(screen.getByText(/^Electronic Notarization Data Sharing$/i)).toBeInTheDocument()
		expect(screen.queryByRole("checkbox", { name: /i have read and accept the terms/i })).toBeNull()
		const secondContinue = screen.getByRole("button", { name: /continue to next document/i })
		expect(secondContinue).toBeEnabled()
		await user.click(secondContinue)

		expect(screen.queryByText(/document 3 of 3/i)).toBeNull()
		expect(
			screen.getByText(new RegExp(`${brand.shortName} platform terms of use`, "i"))
		).toBeInTheDocument()

		const acceptButton = screen.getByRole("button", { name: /accept.*enter platform/i })
		expect(acceptButton).toBeDisabled()

		const finalConsentCheckbox = screen.getByRole("checkbox", {
			name: /i have read and accept the terms/i,
		})
		expect(finalConsentCheckbox).toHaveClass("border-primary")
		expect(finalConsentCheckbox.closest("label")).toHaveClass("border-primary")

		await user.click(finalConsentCheckbox)

		expect(acceptButton).toBeEnabled()
	})

	it("uses OAuth pre-consent to enable final acceptance after identity is verified", async () => {
		const user = userEvent.setup()
		sessionStorage.setItem("ql-terms-consented", "1")

		renderModal()

		await user.click(screen.getByRole("button", { name: /continue to next document/i }))
		await user.click(screen.getByRole("button", { name: /continue to next document/i }))

		expect(
			screen.getByRole("checkbox", { name: /i have read and accept the terms/i })
		).toBeChecked()
		expect(screen.getByRole("button", { name: /accept.*enter platform/i })).toBeEnabled()
		expect(sessionStorage.getItem("ql-terms-consented")).toBeNull()
	})
})
