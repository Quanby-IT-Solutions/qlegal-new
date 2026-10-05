import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { useSuperAdminLandingLoginMutation } from "@/features/landing/api/super-admin-login.hooks"

const mocks = vi.hoisted(() => ({
	routerPush: vi.fn(),
	routerRefresh: vi.fn(),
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
	platformAuthFetchOptions: () => ({ headers: { "x-qlegal-platform-id": "notarioph" } }),
	authClient: {
		signIn: {
			email: mocks.signInEmail,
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
})
