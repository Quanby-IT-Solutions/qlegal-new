import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { useRegisterMutation } from "./register.hooks"

const mocks = vi.hoisted(() => ({
	authProfileAcceptTerms: vi.fn(),
	authProfileEnsureClientProfile: vi.fn(),
	authProfileUpdate: vi.fn(),
	completeProvisionedSubOrgAdminSignup: vi.fn(),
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

vi.mock("@/features/auth/lib/complete-provisioned-sub-org-admin-signup", () => ({
	completeProvisionedSubOrgAdminSignup: mocks.completeProvisionedSubOrgAdminSignup,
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
		mocks.completeProvisionedSubOrgAdminSignup.mockResolvedValue(false)
		mocks.emailMfaRequestOtp.mockResolvedValue({})
		mocks.ensureGuestAuthOrNavigate.mockResolvedValue(true)
		mocks.signUpEmail.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null })
	})

	it("rejects a missing mobile number before email sign-up", async () => {
		const { result } = renderHook(() => useRegisterMutation(), { wrapper })
		await expect(
			result.current.mutateAsync({
				email: "user@example.com",
				firstName: "User",
				middleName: "",
				lastName: "One",
				suffix: "",
				mobileNumber: "",
				password: "password123",
			})
		).rejects.toThrow(/contact number is required/i)
		expect(mocks.signUpEmail).not.toHaveBeenCalled()
	})

	it("rejects an invalid mobile number before email sign-up", async () => {
		const { result } = renderHook(() => useRegisterMutation(), { wrapper })
		await expect(
			result.current.mutateAsync({
				email: "user@example.com",
				firstName: "User",
				middleName: "",
				lastName: "One",
				suffix: "",
				mobileNumber: "+14155552671",
				password: "password123",
			})
		).rejects.toThrow(/valid philippine mobile number/i)
		expect(mocks.signUpEmail).not.toHaveBeenCalled()
		expect(mocks.authProfileUpdate).not.toHaveBeenCalled()
	})

	it("uses a document reload after successful email sign-up", async () => {
		const { result } = renderHook(() => useRegisterMutation(), { wrapper })

		await result.current.mutateAsync({
			email: "user@example.com",
			firstName: "User",
			middleName: "",
			lastName: "One",
			suffix: "",
			mobileNumber: "09171234567",
			password: "password123",
		})

		expect(mocks.signUpEmail).toHaveBeenCalledWith({
			email: "user@example.com",
			name: "User One",
			password: "password123",
			mobileNumber: "09171234567",
		})
		expect(mocks.authProfileEnsureClientProfile).toHaveBeenCalled()
		expect(mocks.authProfileUpdate).toHaveBeenCalledWith({
			firstName: "User",
			middleName: "",
			lastName: "One",
			phone: "+639171234567",
		})

		await waitFor(() => {
			expect(mocks.navigateToMfa).toHaveBeenCalledWith(expect.anything(), undefined, {
				documentReload: true,
			})
		})
	})

	it("carries the invitation destination into post-signup verification", async () => {
		const path = "/appointments/appointment-1/meeting?guest=exact%2Btoken"
		const { result } = renderHook(() => useRegisterMutation({ postAuthRedirectPath: path }), {
			wrapper,
		})
		await result.current.mutateAsync({
			email: "invited@example.com",
			firstName: "Invited",
			middleName: "",
			lastName: "Client",
			suffix: "",
			mobileNumber: "09171234567",
			password: "password123",
		})
		await waitFor(() =>
			expect(mocks.navigateToMfa).toHaveBeenCalledWith(expect.anything(), path, {
				documentReload: true,
			})
		)
	})

	it("includes middle name and suffix in the display name", async () => {
		const { result } = renderHook(() => useRegisterMutation(), { wrapper })

		await result.current.mutateAsync({
			email: "user@example.com",
			firstName: "Juan",
			middleName: "Santos",
			lastName: "Dela Cruz",
			suffix: "Jr.",
			mobileNumber: "+63 917 123 4567",
			password: "password123",
		})

		expect(mocks.signUpEmail).toHaveBeenCalledWith({
			email: "user@example.com",
			name: "Juan Santos Dela Cruz Jr.",
			password: "password123",
			mobileNumber: "+63 917 123 4567",
		})
		expect(mocks.authProfileUpdate).toHaveBeenCalledWith({
			firstName: "Juan",
			middleName: "Santos",
			lastName: "Dela Cruz Jr.",
			phone: "+639171234567",
		})
	})

	it("completes a provisioned sub-org admin when sign-up says the user already exists", async () => {
		mocks.signUpEmail.mockResolvedValue({
			data: null,
			error: { message: "User already exists. Use another email." },
		})
		mocks.completeProvisionedSubOrgAdminSignup.mockResolvedValue(true)

		const { result } = renderHook(() => useRegisterMutation(), { wrapper })

		await result.current.mutateAsync({
			email: "maria@firm.ph",
			firstName: "Maria",
			middleName: "",
			lastName: "Santos",
			suffix: "",
			mobileNumber: "09171234567",
			password: "password123",
		})

		expect(mocks.completeProvisionedSubOrgAdminSignup).toHaveBeenCalledWith({
			email: "maria@firm.ph",
			password: "password123",
			name: "Maria Santos",
			signUpError: { message: "User already exists. Use another email." },
		})
		await waitFor(() => {
			expect(mocks.navigateToMfa).toHaveBeenCalled()
		})
	})

	it("tags a JuanNotario sign-up with the channel header and keeps the normal flow", async () => {
		const { result } = renderHook(
			() =>
				useRegisterMutation({
					postAuthRedirectPath: "/u/enp-1?action=book",
					signupChannel: "juannotaryo",
				}),
			{ wrapper }
		)
		await result.current.mutateAsync({
			email: "juan@example.com",
			firstName: "Juan",
			middleName: "",
			lastName: "Dela Cruz",
			suffix: "",
			mobileNumber: "09171234567",
			password: "password123",
		})

		expect(mocks.signUpEmail).toHaveBeenCalledWith({
			email: "juan@example.com",
			name: "Juan Dela Cruz",
			password: "password123",
			mobileNumber: "09171234567",
			fetchOptions: { headers: { "x-qlegal-signup-channel": "juannotaryo" } },
		})
		await waitFor(() => {
			expect(mocks.authProfileAcceptTerms).toHaveBeenCalled()
			expect(mocks.navigateToMfa).toHaveBeenCalledWith(expect.anything(), "/u/enp-1?action=book", {
				documentReload: true,
			})
		})
	})

	it("tags a PRC sign-up with the prc channel header", async () => {
		const { result } = renderHook(() => useRegisterMutation({ signupChannel: "prc" }), { wrapper })
		await result.current.mutateAsync({
			email: "pro@example.com",
			firstName: "Ana",
			middleName: "",
			lastName: "Reyes",
			suffix: "",
			mobileNumber: "09171234567",
			password: "password123",
		})

		expect(mocks.signUpEmail).toHaveBeenCalledWith({
			email: "pro@example.com",
			name: "Ana Reyes",
			password: "password123",
			mobileNumber: "09171234567",
			fetchOptions: { headers: { "x-qlegal-signup-channel": "prc" } },
		})
	})

	it("tags a DFA sign-up with the dfa channel header", async () => {
		const { result } = renderHook(() => useRegisterMutation({ signupChannel: "dfa" }), { wrapper })
		await result.current.mutateAsync({
			email: "ofw@example.com",
			firstName: "Ben",
			middleName: "",
			lastName: "Cruz",
			suffix: "",
			mobileNumber: "09171234567",
			password: "password123",
		})

		expect(mocks.signUpEmail).toHaveBeenCalledWith({
			email: "ofw@example.com",
			name: "Ben Cruz",
			password: "password123",
			mobileNumber: "09171234567",
			fetchOptions: { headers: { "x-qlegal-signup-channel": "dfa" } },
		})
	})
})
