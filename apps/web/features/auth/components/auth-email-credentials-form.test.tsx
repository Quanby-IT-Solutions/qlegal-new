import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AuthEmailCredentialsForm } from "./auth-email-credentials-form"

const { loginMutate, registerMutate, saveOAuthSignupPhone } = vi.hoisted(() => ({
	loginMutate: vi.fn(),
	registerMutate: vi.fn(),
	saveOAuthSignupPhone: vi.fn(),
}))

vi.mock("@/features/auth/login/api/login.hooks", () => ({
	useLoginMutation: () => ({
		isPending: false,
		isError: false,
		error: null,
		mutateAsync: loginMutate,
	}),
}))

vi.mock("@/features/auth/register/api/register.hooks", () => ({
	useRegisterMutation: () => ({
		isPending: false,
		isError: false,
		error: null,
		mutateAsync: registerMutate,
	}),
}))

vi.mock("@/features/auth/lib/oauth-signup-phone", () => ({
	saveOAuthSignupPhone,
}))

function following(earlier: Node, later: Node) {
	return Boolean(earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING)
}

describe("AuthEmailCredentialsForm register", () => {
	beforeEach(() => {
		loginMutate.mockReset()
		registerMutate.mockReset()
		saveOAuthSignupPhone.mockReset()
	})

	it("requires a mobile number before Continue with Google and does not validate the rest of the form", async () => {
		const user = userEvent.setup()
		const onGoogleSignIn = vi.fn()
		render(<AuthEmailCredentialsForm mode="register" onGoogleSignIn={onGoogleSignIn} />)

		const google = screen.getByTestId("continue-with-google")
		const createAccount = screen.getByRole("button", { name: "Create account" })
		expect(google).toBeEnabled()
		expect(createAccount).toBeDisabled()

		await user.click(google)
		expect(onGoogleSignIn).not.toHaveBeenCalled()
		expect(saveOAuthSignupPhone).not.toHaveBeenCalled()
		expect(screen.getByText(/contact number is required/i)).toBeInTheDocument()
		expect(registerMutate).not.toHaveBeenCalled()
		expect(screen.queryByText(/first name is required/i)).not.toBeInTheDocument()

		await user.type(screen.getByLabelText("Mobile number"), "09171234567")
		await user.click(google)
		expect(saveOAuthSignupPhone).toHaveBeenCalledWith("+639171234567")
		expect(onGoogleSignIn).toHaveBeenCalledTimes(1)
	})

	it("places terms, mobile, Google, and the or divider above the name fields", () => {
		render(<AuthEmailCredentialsForm mode="register" onGoogleSignIn={vi.fn()} />)

		const checkbox = screen.getByRole("checkbox", {
			name: /agree to terms of use and privacy policy/i,
		})
		const phone = screen.getByLabelText("Mobile number")
		const google = screen.getByTestId("continue-with-google")
		const divider = screen.getByText(/^or$/i)
		const firstName = screen.getByLabelText("First name")
		const createAccount = screen.getByRole("button", { name: "Create account" })

		expect(following(checkbox, phone)).toBe(true)
		expect(following(phone, google)).toBe(true)
		expect(following(google, divider)).toBe(true)
		expect(following(divider, firstName)).toBe(true)
		expect(following(firstName, createAccount)).toBe(true)
	})

	it("still requires terms acceptance and field validation for Create account", async () => {
		const user = userEvent.setup()
		render(<AuthEmailCredentialsForm mode="register" onGoogleSignIn={vi.fn()} />)

		const createAccount = screen.getByRole("button", { name: "Create account" })
		expect(createAccount).toBeDisabled()

		await user.click(
			screen.getByRole("checkbox", { name: /agree to terms of use and privacy policy/i })
		)
		expect(createAccount).toBeEnabled()

		await user.click(createAccount)
		expect(registerMutate).not.toHaveBeenCalled()
		expect(screen.getByLabelText("First name")).toHaveValue("")
		expect(await screen.findByText(/first name is required/i)).toBeInTheDocument()
		expect(screen.getByText(/contact number is required/i)).toBeInTheDocument()
	})

	it("shows a mobile validation error after Create account when the number is too long", async () => {
		const user = userEvent.setup()
		render(<AuthEmailCredentialsForm mode="register" onGoogleSignIn={vi.fn()} />)

		await user.click(
			screen.getByRole("checkbox", { name: /agree to terms of use and privacy policy/i })
		)
		await user.type(screen.getByLabelText("Mobile number"), "097586778689")
		await user.type(screen.getByLabelText("First name"), "Chrisma")
		await user.type(screen.getByLabelText("Last name"), "Maxwell")
		await user.type(screen.getByLabelText("Email"), "chrisma@example.com")
		await user.type(screen.getByLabelText("Password"), "Notarioph123!")
		await user.click(screen.getByRole("button", { name: "Create account" }))

		expect(registerMutate).not.toHaveBeenCalled()
		expect(
			await screen.findByText(/enter a valid philippine mobile number/i)
		).toBeInTheDocument()
	})
})

describe("AuthEmailCredentialsForm login", () => {
	it("does not show the signup terms checkbox, mobile field, or an in-form Google button", () => {
		render(<AuthEmailCredentialsForm mode="login" />)

		expect(
			screen.queryByRole("checkbox", { name: /agree to terms of use and privacy policy/i })
		).not.toBeInTheDocument()
		expect(screen.queryByLabelText("Mobile number")).not.toBeInTheDocument()
		expect(screen.queryByTestId("continue-with-google")).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Sign in with email" })).toBeEnabled()
	})
})
