import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { useAdminLoginMutation } from "./admin-login.hooks"

const mocks = vi.hoisted(() => ({
	emailMfaRequestOtp: vi.fn(),
	ensureGuestAuthOrNavigate: vi.fn(),
	navigateToMfa: vi.fn(),
	routerReplace: vi.fn(),
	savePostLoginRedirect: vi.fn(),
	signOut: vi.fn(),
	signInEmail: vi.fn(),
}))

vi.mock("next/navigation", () => ({
	useRouter: () => ({
		replace: mocks.routerReplace,
	}),
}))

vi.mock("@/services/better-auth/auth-client", () => ({
	platformAuthFetchOptions: () => ({ headers: { "x-qlegal-platform-id": "notarioph" } }),
	authClient: {
		signOut: mocks.signOut,
		signIn: {
			email: mocks.signInEmail,
		},
	},
}))

vi.mock("@/services/orpc/client", () => ({
	orpcClient: {
		emailMfa: {
			requestOtp: mocks.emailMfaRequestOtp,
		},
	},
}))

vi.mock("@/features/auth/lib/navigate-after-auth", () => ({
	ensureGuestAuthOrNavigate: mocks.ensureGuestAuthOrNavigate,
	navigateToMfa: mocks.navigateToMfa,
}))

vi.mock("@/features/auth/lib/post-login-redirect", () => ({
	savePostLoginRedirect: mocks.savePostLoginRedirect,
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

describe("useAdminLoginMutation (ATH-2)", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		mocks.ensureGuestAuthOrNavigate.mockResolvedValue(true)
		mocks.emailMfaRequestOtp.mockResolvedValue({})
		mocks.signOut.mockResolvedValue({ data: null, error: null })
		mocks.signInEmail.mockResolvedValue({ data: { user: { id: "admin-1" } }, error: null })
	})

	it("clears the previous server session before admin email sign-in", async () => {
		const { result } = renderHook(() => useAdminLoginMutation(), { wrapper })

		await result.current.mutateAsync({
			password: "password123",
			username: "admin",
		})

		expect(mocks.signOut).toHaveBeenCalled()
		const signOutOrder = mocks.signOut.mock.invocationCallOrder[0]
		const signInOrder = mocks.signInEmail.mock.invocationCallOrder[0]
		expect(signOutOrder).toBeDefined()
		expect(signInOrder).toBeDefined()
		expect(signOutOrder!).toBeLessThan(signInOrder!)
	})

	it("routes through real MFA OTP instead of admin-session/verify", async () => {
		const fetchSpy = vi.fn()
		vi.stubGlobal("fetch", fetchSpy)

		const { result } = renderHook(() => useAdminLoginMutation(), { wrapper })

		await result.current.mutateAsync({
			password: "password123",
			username: "admin",
		})

		await waitFor(() => {
			expect(mocks.savePostLoginRedirect).toHaveBeenCalledWith("/admin")
			expect(mocks.emailMfaRequestOtp).toHaveBeenCalled()
			expect(mocks.navigateToMfa).toHaveBeenCalledWith(expect.anything(), "/admin", {
				documentReload: true,
			})
		})
		expect(fetchSpy).not.toHaveBeenCalled()
	})
})
