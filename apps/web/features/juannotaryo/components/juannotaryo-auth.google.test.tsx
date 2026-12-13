import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { signInSocial, prepareFreshOAuthSignIn, savePostLoginRedirect, saveOAuthSignupPhone } =
	vi.hoisted(() => ({
		signInSocial: vi.fn(),
		prepareFreshOAuthSignIn: vi.fn(),
		savePostLoginRedirect: vi.fn(),
		saveOAuthSignupPhone: vi.fn(),
	}))

vi.mock("@/services/better-auth/auth-client", () => ({
	authClient: { signIn: { social: signInSocial } },
}))
vi.mock("@/features/auth/lib/prepare-fresh-oauth-sign-in", () => ({ prepareFreshOAuthSignIn }))
vi.mock("@/features/auth/lib/post-login-redirect", () => ({ savePostLoginRedirect }))
vi.mock("@/features/auth/lib/oauth-signup-phone", () => ({ saveOAuthSignupPhone }))
vi.mock("@/features/auth/lib/oauth-urls", () => ({
	getOAuthCallbackUrl: () => "http://localhost:3001/oauth/callback",
	getOAuthErrorUrl: () => "http://localhost:3001/oauth/error",
}))
vi.mock("@/features/auth/login/api/login.hooks", () => ({
	useLoginMutation: () => ({ isPending: false, mutate: vi.fn() }),
}))
vi.mock("@/features/auth/register/api/register.hooks", () => ({
	useRegisterMutation: () => ({ isPending: false, mutate: vi.fn() }),
}))

import { DFA_BRAND } from "@/features/dfa/lib/dfa-brand"
import { PRC_BRAND } from "@/features/prc/lib/prc-brand"

import { ChannelBrandProvider } from "./channel-brand-context"
import { JuanNotaryoAuth } from "./juannotaryo-auth"

function renderAuth(
	brand: typeof DFA_BRAND,
	signUp: boolean,
	pending: { label: string; path: string } | null = null
) {
	return render(
		<ChannelBrandProvider brand={brand}>
			<JuanNotaryoAuth
				signUp={signUp}
				pending={pending}
				onBack={() => {}}
				onModeChange={() => {}}
			/>
		</ChannelBrandProvider>
	)
}

describe("channel auth Continue with Google", () => {
	beforeEach(() => {
		signInSocial.mockReset().mockResolvedValue({ data: { url: "https://accounts.google.com" } })
		prepareFreshOAuthSignIn.mockReset().mockResolvedValue(undefined)
		savePostLoginRedirect.mockReset()
		saveOAuthSignupPhone.mockReset()
		sessionStorage.clear()
	})

	it.each([
		["DFA", () => DFA_BRAND, "dfa"],
		["PRC", () => PRC_BRAND, "prc"],
	])("shows the button on the %s sign-in and sign-up tabs", async (_name, brand, channel) => {
		const user = userEvent.setup()
		for (const signUp of [false, true]) {
			const { unmount } = renderAuth(brand(), signUp)
			const button = screen.getByTestId("channel-continue-with-google")
			expect(button).toHaveTextContent("Continue with Google")
			if (signUp) {
				await user.type(screen.getByLabelText("Mobile number"), "09171234567")
			}
			fireEvent.click(button)
			await waitFor(() => expect(signInSocial).toHaveBeenCalledTimes(1))
			expect(signInSocial).toHaveBeenCalledWith({
				provider: "google",
				callbackURL: "http://localhost:3001/oauth/callback",
				errorCallbackURL: "http://localhost:3001/oauth/error",
				additionalData: { signupChannel: channel },
			})
			expect(prepareFreshOAuthSignIn).toHaveBeenCalledTimes(1)
			expect(sessionStorage.getItem("ql-terms-consented")).toBe(signUp ? "1" : null)
			if (signUp) {
				expect(saveOAuthSignupPhone).toHaveBeenCalledWith("+639171234567")
			} else {
				expect(saveOAuthSignupPhone).not.toHaveBeenCalled()
			}
			unmount()
			signInSocial.mockClear()
			prepareFreshOAuthSignIn.mockClear()
			saveOAuthSignupPhone.mockClear()
			sessionStorage.clear()
		}
	})

	it("requires a mobile number before Google sign-up", async () => {
		renderAuth(DFA_BRAND, true)
		fireEvent.click(screen.getByTestId("channel-continue-with-google"))
		expect(await screen.findByRole("alert")).toHaveTextContent(/contact number is required/i)
		expect(signInSocial).not.toHaveBeenCalled()
		expect(saveOAuthSignupPhone).not.toHaveBeenCalled()
	})

	it("keeps a pending booking as the post-login redirect, after clearing stale auth state", async () => {
		const order: string[] = []
		prepareFreshOAuthSignIn.mockImplementation(async () => {
			order.push("prepare")
		})
		savePostLoginRedirect.mockImplementation(() => {
			order.push("save")
		})
		renderAuth(DFA_BRAND, false, { label: "Atty. Cruz", path: "/find-notary/enp-1?book=1" })
		fireEvent.click(screen.getByTestId("channel-continue-with-google"))
		await waitFor(() => expect(signInSocial).toHaveBeenCalledTimes(1))
		expect(savePostLoginRedirect).toHaveBeenCalledWith("/find-notary/enp-1?book=1")
		expect(order).toEqual(["prepare", "save"])
	})

	it("shows an error and re-enables the button when Google sign-in cannot start", async () => {
		signInSocial.mockResolvedValue({ error: { message: "Provider not configured" } })
		renderAuth(PRC_BRAND, false)
		fireEvent.click(screen.getByTestId("channel-continue-with-google"))
		expect(await screen.findByRole("alert")).toHaveTextContent("Provider not configured")
		expect(screen.getByTestId("channel-continue-with-google")).not.toBeDisabled()
	})
})