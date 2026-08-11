import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { useRegisterMutation } from "./register.hooks"

const mocks = vi.hoisted(() => ({
	authProfileAcceptTerms: vi.fn(),
	authProfileEnsureClientProfile: vi.fn(),
	authProfileUpdate: vi.fn(),
	emailMfaRequestOtp: vi.fn(),
	ensureGuestAuthOrNavigate: vi.fn(),
	navigateToMfa: vi.fn(),
	routerReplace: vi.fn(),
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
		emailMfa: {
			requestOtp: mocks.emailMfaRequestOtp,
		},
	},
}))

vi.mock("@/features/auth/lib/navigate-after-auth", () => ({
	ensureGuestAuthOrNavigate: mocks.ensureGuestAuthOrNavigate,
	navigateToMfa: mocks.navigateToMfa,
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
		mocks.emailMfaRequestOtp.mockResolvedValue({})
		mocks.ensureGuestAuthOrNavigate.mockResolvedValue(true)
		mocks.signUpEmail.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null })
	})

	it("uses a document reload after successful email sign-up", async () => {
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

		await waitFor(() => {
			expect(mocks.navigateToMfa).toHaveBeenCalledWith(expect.anything(), undefined, {
				documentReload: true,
			})
		})
	})
})
