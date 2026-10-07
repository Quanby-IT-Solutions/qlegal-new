import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { PASSWORD_RESET_REDIRECT_PATH, useForgotPasswordMutation } from "./forgot-password.hooks"

const mocks = vi.hoisted(() => ({
	requestPasswordReset: vi.fn(),
}))

vi.mock("@/services/better-auth/auth-client", () => ({
	platformAuthFetchOptions: () => ({ headers: { "x-qlegal-platform-id": "notarioph" } }),
	authClient: {
		requestPasswordReset: mocks.requestPasswordReset,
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

describe("useForgotPasswordMutation", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		mocks.requestPasswordReset.mockResolvedValue({ data: { status: true }, error: null })
	})

	it("requests a reset email for email and Google accounts", async () => {
		const { result } = renderHook(() => useForgotPasswordMutation(), { wrapper })

		await result.current.mutateAsync({ email: "enp@example.com" })

		expect(mocks.requestPasswordReset).toHaveBeenCalledWith({
			email: "enp@example.com",
			redirectTo: PASSWORD_RESET_REDIRECT_PATH,
			fetchOptions: { headers: { "x-qlegal-platform-id": "notarioph" } },
		})
	})

	it("throws when Better Auth returns an error", async () => {
		mocks.requestPasswordReset.mockResolvedValue({
			data: null,
			error: { message: "Reset password isn't enabled" },
		})

		const { result } = renderHook(() => useForgotPasswordMutation(), { wrapper })

		await expect(result.current.mutateAsync({ email: "enp@example.com" })).rejects.toThrow(
			"Reset password isn't enabled"
		)
	})
})
