import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { useBusinessRegisterMutation } from "./business-register.hooks"

const mocks = vi.hoisted(() => ({
	authProfileAcceptTerms: vi.fn(),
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

vi.mock("@/features/auth/lib/complete-provisioned-sub-org-admin-signup", () => ({
	completeProvisionedSubOrgAdminSignup: vi.fn().mockResolvedValue(false),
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
		mocks.emailMfaRequestOtp.mockResolvedValue({})
		mocks.ensureGuestAuthOrNavigate.mockResolvedValue(true)
		mocks.signUpEmail.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null })
	})

	it("uses a document reload after successful business email sign-up", async () => {
		const { result } = renderHook(() => useBusinessRegisterMutation(), { wrapper })

		await result.current.mutateAsync({
			businessName: "Example LLC",
			email: "owner@example.com",
			firstName: "Owner",
			lastName: "One",
			mobileNumber: "09181234567",
			password: "password123",
		})

		expect(mocks.signUpEmail).toHaveBeenCalledWith({
			name: "Owner One",
			email: "owner@example.com",
			password: "password123",
			mobileNumber: "09181234567",
		})
		expect(mocks.authProfileUpdate).toHaveBeenCalledWith({
			firstName: "Owner",
			lastName: "One",
			organization: "Example LLC",
			phone: "+639181234567",
		})

		await waitFor(() => {
			expect(mocks.navigateToMfa).toHaveBeenCalledWith(expect.anything(), undefined, {
				documentReload: true,
			})
		})
	})
})
