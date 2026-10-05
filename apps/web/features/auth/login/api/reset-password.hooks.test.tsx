import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { useResetPasswordMutation } from "./reset-password.hooks"

const mocks = vi.hoisted(() => ({
	resetPassword: vi.fn(),
}))

vi.mock("@/services/better-auth/auth-client", () => ({
	platformAuthFetchOptions: () => ({ headers: { "x-qlegal-platform-id": "notarioph" } }),
	authClient: {
		resetPassword: mocks.resetPassword,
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

describe("useResetPasswordMutation", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		mocks.resetPassword.mockResolvedValue({ data: { status: true }, error: null })
	})

	it("sets the new password with the email token", async () => {
		const { result } = renderHook(() => useResetPasswordMutation(), { wrapper })

		await result.current.mutateAsync({ password: "new-password-1", token: "reset-token" })

		expect(mocks.resetPassword).toHaveBeenCalledWith({
			newPassword: "new-password-1",
			token: "reset-token",
		})
	})

	it("throws when the token is invalid", async () => {
		mocks.resetPassword.mockResolvedValue({
			data: null,
			error: { message: "invalid token" },
		})

		const { result } = renderHook(() => useResetPasswordMutation(), { wrapper })

		await expect(
			result.current.mutateAsync({ password: "new-password-1", token: "expired" })
		).rejects.toThrow("invalid token")
	})
})
