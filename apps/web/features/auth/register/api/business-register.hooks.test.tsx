import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { useBusinessRegisterMutation } from "./business-register.hooks"

const mocks = vi.hoisted(() => ({
	authProfileAcceptTerms: vi.fn(),
	authProfileUpdate: vi.fn(),
	ensureGuestAuthOrNavigate: vi.fn(),
	navigateToEmailVerification: vi.fn(),
	routerReplace: vi.fn(),
	savePendingEmailVerification: vi.fn(),
	signUpEmail: vi.fn(),
}))

vi.mock("next/navigation", () => ({
	useRouter: () => ({
		replace: mocks.routerReplace,
	}),
}))

vi.mock("@/services/better-auth/auth-client", () => ({
	authClient: {
		signUp: {
			email: mocks.signUpEmail,
		},
	},
}))

vi.mock("@/services/orpc/client", () => ({
	orpcClient: {
		authProfile: {
			acceptTerms: mocks.authProfileAcceptTerms,
			update: mocks.authProfileUpdate,
		},
	},
}))

vi.mock("@/features/auth/lib/navigate-after-auth", () => ({
	ensureGuestAuthOrNavigate: mocks.ensureGuestAuthOrNavigate,
	navigateToEmailVerification: mocks.navigateToEmailVerification,
}))

vi.mock("@/features/auth/lib/pending-email-verification", () => ({
	savePendingEmailVerification: mocks.savePendingEmailVerification,
}))

function wrapper({ children }: { children: React.ReactNode }) {
	const queryClient = new QueryClient({
		defaultOptions: {
			mutations: { retry: false },
			queries: { retry: false },
		},
	})

	return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}

describe("useBusinessRegisterMutation", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		mocks.authProfileAcceptTerms.mockResolvedValue({})
		mocks.authProfileUpdate.mockResolvedValue({})
		mocks.ensureGuestAuthOrNavigate.mockResolvedValue(true)
		mocks.signUpEmail.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null })
	})

	it("sends business email sign-ups to email verification (ATH-6)", async () => {
		const { result } = renderHook(() => useBusinessRegisterMutation(), { wrapper })

		await result.current.mutateAsync({
			businessName: "Example LLC",
			email: "owner@example.com",
			firstName: "Owner",
			lastName: "One",
			password: "password123",
		})

		expect(mocks.savePendingEmailVerification).toHaveBeenCalledWith("owner@example.com")
		await waitFor(() => {
			expect(mocks.navigateToEmailVerification).toHaveBeenCalledWith(expect.anything(), {
				documentReload: true,
			})
		})
	})
})
