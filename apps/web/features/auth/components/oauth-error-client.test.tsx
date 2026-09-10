import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { OAuthErrorClient } from "./oauth-error-client"

const mocks = vi.hoisted(() => ({
	prepareFreshOAuthSignIn: vi.fn(),
	signInSocial: vi.fn(),
	savePostLoginRedirect: vi.fn(),
	assign: vi.fn(),
	searchParams: "error=state_mismatch",
}))

vi.mock("next/navigation", () => ({
	useSearchParams: () => new URLSearchParams(mocks.searchParams),
}))

vi.mock("@/services/better-auth/auth-client", () => ({
	authClient: {
		signIn: {
			social: mocks.signInSocial,
		},
	},
}))

vi.mock("@/features/auth/lib/prepare-fresh-oauth-sign-in", () => ({
	prepareFreshOAuthSignIn: mocks.prepareFreshOAuthSignIn,
}))

vi.mock("@/features/auth/lib/post-login-redirect", () => ({
	savePostLoginRedirect: mocks.savePostLoginRedirect,
}))

vi.mock("@/features/auth/components/auth-brand-shell", () => ({
	AuthBrandShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

vi.mock("@/features/auth/components/social-icons", () => ({
	GoogleIcon: () => null,
}))

vi.mock("@/features/auth/lib/oauth-urls", async importOriginal => {
	const actual = await importOriginal<typeof import("@/features/auth/lib/oauth-urls")>()
	return {
		...actual,
		getOAuthCallbackUrl: () => "https://app.test/oauth/callback",
	}
})

describe("OAuthErrorClient", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		mocks.searchParams = "error=state_mismatch"
		mocks.prepareFreshOAuthSignIn.mockResolvedValue(undefined)
		mocks.signInSocial.mockResolvedValue({
			data: { url: "https://accounts.google.com/o/oauth2/v2/auth?state=fresh", redirect: false },
			error: null,
		})
		vi.stubGlobal("location", { ...window.location, assign: mocks.assign })
	})

	it("keeps default back-to-login on /login for non-accounting errors", async () => {
		render(<OAuthErrorClient />)

		expect(screen.getByTestId("oauth-error-back-to-login")).toHaveAttribute("href", "/login")

		await waitFor(() => {
			expect(screen.getByTestId("oauth-error-retry-google")).toBeEnabled()
		})
	})

	it("for accounting invalid_code, recovers to /accounting/signin", async () => {
		mocks.searchParams =
			"error=invalid_code&returnTo=%2Faccounting%2Fsignin&next=%2Faccounting"

		render(<OAuthErrorClient />)

		expect(screen.getByText(/Sign-in needs a fresh start/i)).toBeInTheDocument()
		expect(screen.getByText(/Code: invalid_code/i)).toBeInTheDocument()
		expect(screen.getByTestId("oauth-error-back-to-login")).toHaveAttribute(
			"href",
			"/accounting/signin"
		)

		await waitFor(() => {
			expect(screen.getByTestId("oauth-error-retry-google")).toBeEnabled()
		})
	})

	it("awaits cookie cleanup before claiming old sign-in data was cleared", async () => {
		let resolvePrepare: (() => void) | undefined
		mocks.prepareFreshOAuthSignIn.mockImplementation(
			() =>
				new Promise<void>(resolve => {
					resolvePrepare = resolve
				})
		)

		render(<OAuthErrorClient />)

		expect(screen.getByText(/Clearing old browser sign-in cookies/i)).toBeInTheDocument()
		expect(screen.getByTestId("oauth-error-retry-google")).toBeDisabled()

		resolvePrepare?.()

		await waitFor(() => {
			expect(screen.getByText(/We’ve cleared the old browser sign-in cookies/i)).toBeInTheDocument()
		})
		expect(screen.getByTestId("oauth-error-retry-google")).toBeEnabled()
	})

	it("clears again then navigates to Google on retry", async () => {
		const user = userEvent.setup()
		render(<OAuthErrorClient />)

		await waitFor(() => {
			expect(screen.getByTestId("oauth-error-retry-google")).toBeEnabled()
		})

		await user.click(screen.getByTestId("oauth-error-retry-google"))

		await waitFor(() => {
			expect(mocks.prepareFreshOAuthSignIn).toHaveBeenCalled()
			expect(mocks.savePostLoginRedirect).not.toHaveBeenCalled()
			expect(mocks.signInSocial).toHaveBeenCalledWith(
				expect.objectContaining({
					provider: "google",
					disableRedirect: true,
				})
			)
			expect(mocks.assign).toHaveBeenCalledWith(
				"https://accounts.google.com/o/oauth2/v2/auth?state=fresh"
			)
		})
	})

	it("on accounting retry, restores /accounting post-login redirect", async () => {
		mocks.searchParams =
			"error=invalid_code&returnTo=%2Faccounting%2Fsignin&next=%2Faccounting"
		const user = userEvent.setup()
		render(<OAuthErrorClient />)

		await waitFor(() => {
			expect(screen.getByTestId("oauth-error-retry-google")).toBeEnabled()
		})

		await user.click(screen.getByTestId("oauth-error-retry-google"))

		await waitFor(() => {
			expect(mocks.savePostLoginRedirect).toHaveBeenCalledWith("/accounting")
		})
	})
})
