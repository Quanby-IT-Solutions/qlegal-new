import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AuthEmailCredentialsForm } from "./auth-email-credentials-form"

const { loginMutate, registerMutate } = vi.hoisted(() => ({
	loginMutate: vi.fn(),
	registerMutate: vi.fn(),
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

function following(earlier: Node, later: Node) {
	return Boolean(earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING)
}

describe("AuthEmailCredentialsForm register", () => {
	beforeEach(() => {
		loginMutate.mockReset()
		registerMutate.mockReset()
	})

	it("keeps Continue with Google enabled without the terms checkbox and does not validate the form", async () => {
		const user = userEvent.setup()
		const onGoogleSignIn = vi.fn()
		render(<AuthEmailCredentialsForm mode="register" onGoogleSignIn={onGoogleSignIn} />)

		const google = screen.getByTestId("continue-with-google")
		const createAccount = screen.getByRole("button", { name: "Create account" })
		expect(google).toBeEnabled()
		expect(createAccount).toBeDisabled()

		await user.click(google)
		expect(onGoogleSignIn).toHaveBeenCalledTimes(1)
		expect(registerMutate).not.toHaveBeenCalled()
		expect(loginMutate).not.toHaveBeenCalled()
		expect(screen.queryByText(/first name is required/i)).not.toBeInTheDocument()
	})

	it("places terms, Google, and the or divider above the name fields", () => {
		render(<AuthEmailCredentialsForm mode="register" onGoogleSignIn={vi.fn()} />)

		const checkbox = screen.getByRole("checkbox", {
			name: /agree to terms of use and privacy policy/i,
		})
		const google = screen.getByTestId("continue-with-google")
		const divider = screen.getByText(/^or$/i)
		const firstName = screen.getByLabelText("First name")
		const createAccount = screen.getByRole("button", { name: "Create account" })

		expect(following(checkbox, google)).toBe(true)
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
	})
})

describe("AuthEmailCredentialsForm login", () => {
	it("does not show the signup terms checkbox or an in-form Google button", () => {
		render(<AuthEmailCredentialsForm mode="login" />)

		expect(
			screen.queryByRole("checkbox", { name: /agree to terms of use and privacy policy/i })
		).not.toBeInTheDocument()
		expect(screen.queryByTestId("continue-with-google")).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Sign in with email" })).toBeEnabled()
	})
})
