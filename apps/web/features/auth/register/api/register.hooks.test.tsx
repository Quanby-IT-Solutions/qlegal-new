import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { useRegisterMutation } from "./register.hooks"

const mocks = vi.hoisted(() => ({
	authProfileAcceptTerms: vi.fn(),
	authProfileEnsureClientProfile: vi.fn(),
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
			ensureClientProfile: mocks.authProfileEnsureClientProfile,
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

describe("useRegisterMutation", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		mocks.authProfileAcceptTerms.mockResolvedValue({})
		mocks.authProfileEnsureClientProfile.mockResolvedValue({})
		mocks.authProfileUpdate.mockResolvedValue({})
		mocks.ensureGuestAuthOrNavigate.mockResolvedValue(true)
		mocks.signUpEmail.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null })
	})

	it("sends new email sign-ups to email verification (ATH-6)", async () => {
		const { result } = renderHook(() => useRegisterMutation(), { wrapper })

		await result.current.mutateAsync({
			email: "user@example.com",
			name: "User One",
			phone: "09171234567",
			password: "password123",
		})

		expect(mocks.signUpEmail).toHaveBeenCalledWith({
			email: "user@example.com",
			name: "User One",
			password: "password123",
		})
		expect(mocks.authProfileEnsureClientProfile).toHaveBeenCalled()
		expect(mocks.authProfileUpdate).toHaveBeenCalledWith({ phone: "+639171234567" })
		expect(mocks.savePendingEmailVerification).toHaveBeenCalledWith("user@example.com")

		await waitFor(() => {
			expect(mocks.navigateToEmailVerification).toHaveBeenCalledWith(expect.anything(), {
				documentReload: true,
			})
		})
	})
})
