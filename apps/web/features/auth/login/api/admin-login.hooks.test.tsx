import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { useAdminLoginMutation } from "./admin-login.hooks"

const mocks = vi.hoisted(() => ({
	ensureGuestAuthOrNavigate: vi.fn(),
	fetch: vi.fn(),
	routerRefresh: vi.fn(),
	routerReplace: vi.fn(),
	signInEmail: vi.fn(),
}))

vi.mock("next/navigation", () => ({
	useRouter: () => ({
		refresh: mocks.routerRefresh,
		replace: mocks.routerReplace,
	}),
}))

vi.mock("@/core/lib/utils", () => ({
	getApiUrl: () => "http://localhost:3080/api/v1",
}))

vi.mock("@/services/better-auth/auth-client", () => ({
	authClient: {
		signIn: {
			email: mocks.signInEmail,
		},
	},
}))

vi.mock("@/features/auth/lib/navigate-after-auth", () => ({
	ensureGuestAuthOrNavigate: mocks.ensureGuestAuthOrNavigate,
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

describe("useAdminLoginMutation", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		mocks.ensureGuestAuthOrNavigate.mockResolvedValue(true)
		mocks.fetch.mockResolvedValue({ ok: true })
		mocks.signInEmail.mockResolvedValue({ data: { user: { id: "admin-1" } }, error: null })
		vi.stubGlobal("fetch", mocks.fetch)
		vi.stubGlobal("location", { replace: vi.fn() })
	})

	it("uses a document reload after successful admin sign-in", async () => {
		const { result } = renderHook(() => useAdminLoginMutation(), { wrapper })

		await result.current.mutateAsync({
			password: "password123",
			username: "admin",
		})

		await waitFor(() => {
			expect(window.location.replace).toHaveBeenCalledWith("/admin")
		})
		expect(mocks.routerReplace).not.toHaveBeenCalled()
		expect(mocks.routerRefresh).not.toHaveBeenCalled()
	})
})
