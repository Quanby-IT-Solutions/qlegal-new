import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { useSuperAdminLandingLoginMutation } from "@/features/landing/api/super-admin-login.hooks"

const mocks = vi.hoisted(() => ({
	routerPush: vi.fn(),
	routerRefresh: vi.fn(),
	signUpEmail: vi.fn(),
	signInEmail: vi.fn(),
	signOut: vi.fn(),
}))

vi.mock("next/navigation", () => ({
	useRouter: () => ({
		push: mocks.routerPush,
		refresh: mocks.routerRefresh,
	}),
}))

vi.mock("@/services/better-auth/auth-client", () => ({
	authClient: {
		signIn: {
			email: mocks.signInEmail,
		},
		signUp: {
			email: mocks.signUpEmail,
		},
		signOut: mocks.signOut,
	},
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

describe("useSuperAdminLandingLoginMutation", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		mocks.signOut.mockResolvedValue({ data: null, error: null })
		mocks.signUpEmail.mockResolvedValue({ data: { user: { id: "created-super-admin" } }, error: null })
		mocks.signInEmail.mockResolvedValue({ data: { user: { id: "super-admin-1" } }, error: null })
	})

	it("clears the previous server session before landing super admin email sign-in", async () => {
		const { result } = renderHook(() => useSuperAdminLandingLoginMutation(), { wrapper })

		await result.current.mutateAsync({
			username: "owner",
			password: "password123",
		})

		expect(mocks.signOut).toHaveBeenCalled()
		const signOutOrder = mocks.signOut.mock.invocationCallOrder[0]
		const signInOrder = mocks.signInEmail.mock.invocationCallOrder[0]
		expect(signOutOrder).toBeDefined()
		expect(signInOrder).toBeDefined()
		expect(signOutOrder!).toBeLessThan(signInOrder!)
	})

	it("does not create a super admin account when sign-in fails", async () => {
		mocks.signInEmail.mockResolvedValue({
			data: null,
			error: { message: "Invalid email or password" },
		})
		const { result } = renderHook(() => useSuperAdminLandingLoginMutation(), { wrapper })

		await expect(
			result.current.mutateAsync({
				username: "superadmin",
				password: "wrong-password",
			})
		).rejects.toThrow("Invalid username or password.")

		expect(mocks.signUpEmail).not.toHaveBeenCalled()
	})

	it("does not call the dev role sync endpoint after sign-in", async () => {
		const fetchSpy = vi.fn()
		vi.stubGlobal("fetch", fetchSpy)
		const { result } = renderHook(() => useSuperAdminLandingLoginMutation(), { wrapper })

		await result.current.mutateAsync({
			username: "superadmin",
			password: "password123",
		})

		expect(fetchSpy).not.toHaveBeenCalled()
	})
})
