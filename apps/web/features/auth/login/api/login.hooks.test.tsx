import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { useLoginMutation } from "./login.hooks"

const mocks = vi.hoisted(() => ({
	emailMfaRequestOtp: vi.fn(),
	ensureGuestAuthOrNavigate: vi.fn(),
	navigateToEmailVerification: vi.fn(),
	navigateToMfa: vi.fn(),
	routerReplace: vi.fn(),
	savePendingEmailVerification: vi.fn(),
	signOut: vi.fn(),
	signInEmail: vi.fn(),
}))

vi.mock("next/navigation", () => ({
	useRouter: () => ({
		replace: mocks.routerReplace,
	}),
}))

vi.mock("@/services/better-auth/auth-client", () => ({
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
	navigateToEmailVerification: mocks.navigateToEmailVerification,
	navigateToMfa: mocks.navigateToMfa,
}))

vi.mock("@/features/auth/lib/pending-email-verification", async importOriginal => {
	const actual = await importOriginal<typeof import("@/features/auth/lib/pending-email-verification")>()
	return {
		...actual,
		savePendingEmailVerification: mocks.savePendingEmailVerification,
	}
})

function wrapper({ children }: { children: React.ReactNode }) {
	const queryClient = new QueryClient({
		defaultOptions: {
			mutations: { retry: false },
			queries: { retry: false },
		},
	})

	return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}

describe("useLoginMutation", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		mocks.ensureGuestAuthOrNavigate.mockResolvedValue(true)
		mocks.emailMfaRequestOtp.mockResolvedValue({})
		mocks.signOut.mockResolvedValue({ data: null, error: null })
		mocks.signInEmail.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null })
	})

	it("clears the previous server session before email sign-in", async () => {
		const { result } = renderHook(() => useLoginMutation(), { wrapper })

		await result.current.mutateAsync({
			email: "user@example.com",
			password: "password123",
		})

		expect(mocks.signOut).toHaveBeenCalled()
		const signOutOrder = mocks.signOut.mock.invocationCallOrder[0]
		const signInOrder = mocks.signInEmail.mock.invocationCallOrder[0]
		expect(signOutOrder).toBeDefined()
		expect(signInOrder).toBeDefined()
		expect(signOutOrder!).toBeLessThan(signInOrder!)
	})

	it("uses a document reload after successful email sign-in", async () => {
		const { result } = renderHook(() => useLoginMutation(), { wrapper })

		await result.current.mutateAsync({
			email: "user@example.com",
			password: "password123",
		})

		await waitFor(() => {
			expect(mocks.navigateToMfa).toHaveBeenCalledWith(expect.anything(), undefined, {
				documentReload: true,
			})
		})
	})

	it("sends unverified accounts to email verification instead of signing in (ATH-6)", async () => {
		mocks.signInEmail.mockResolvedValue({
			data: null,
			error: { code: "EMAIL_NOT_VERIFIED", message: "Email not verified" },
		})

		const { result } = renderHook(() => useLoginMutation(), { wrapper })

		await result.current.mutateAsync({
			email: "unverified@example.com",
			password: "password123",
		})

		expect(mocks.savePendingEmailVerification).toHaveBeenCalledWith("unverified@example.com")
		expect(mocks.navigateToEmailVerification).toHaveBeenCalledWith(expect.anything(), {
			documentReload: true,
		})
		expect(mocks.navigateToMfa).not.toHaveBeenCalled()
	})
})
