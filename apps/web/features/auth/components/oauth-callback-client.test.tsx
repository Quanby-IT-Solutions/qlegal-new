import { render, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { OAuthCallbackClient } from "@/features/auth/components/oauth-callback-client"

const { acceptTerms, ensureClientProfile, requestOtp, replace } = vi.hoisted(() => ({
	acceptTerms: vi.fn(),
	ensureClientProfile: vi.fn(),
	requestOtp: vi.fn(),
	replace: vi.fn(),
}))

vi.mock("next/navigation", () => ({
	useRouter: () => ({ replace }),
}))

vi.mock("motion/react", () => ({
	motion: {
		div: "div",
		svg: "svg",
	},
}))

vi.mock("@/services/better-auth/auth-client", () => ({
	platformAuthFetchOptions: () => ({ headers: { "x-qlegal-platform-id": "notarioph" } }),
	authClient: {
		useSession: () => ({
			data: { user: { id: "user-1" } },
			isPending: false,
		}),
	},
}))

vi.mock("@/services/orpc/client", () => ({
	orpcClient: {
		emailMfa: {
			status: vi.fn().mockResolvedValue({ mfaVerified: true }),
			requestOtp,
		},
		authProfile: {
			acceptTerms,
			ensureClientProfile,
			me: vi.fn().mockResolvedValue({ role: "client" }),
			update: vi.fn(),
		},
	},
}))

describe("OAuthCallbackClient", () => {
	it("does not accept terms from the OAuth callback before platform-entry KYC", async () => {
		sessionStorage.setItem("ql-terms-consented", "1")
		requestOtp.mockResolvedValue({ expiresAt: "", resendAvailableAt: "" })

		render(<OAuthCallbackClient />)

		await waitFor(() => expect(requestOtp).toHaveBeenCalled())
		expect(acceptTerms).not.toHaveBeenCalled()
		expect(sessionStorage.getItem("ql-terms-consented")).toBe("1")
	})
})
