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

	it("places Mobile number after Email and before Password", () => {
		render(<AuthEmailCredentialsForm mode="register" onGoogleSignIn={vi.fn()} />)
		const email = screen.getByLabelText("Email")
		const mobile = screen.getByLabelText("Mobile number")
		const password = screen.getByLabelText("Password")
		expect(following(email, mobile)).toBe(true)
		expect(following(mobile, password)).toBe(true)
		expect(mobile).toHaveAttribute("autocomplete", "tel")
		expect(mobile).toBeRequired()
	})

	it("rejects a missing mobile number and does not submit", async () => {
		const user = userEvent.setup()
		render(<AuthEmailCredentialsForm mode="register" onGoogleSignIn={vi.fn()} />)
		await user.click(
			screen.getByRole("checkbox", { name: /agree to terms of use and privacy policy/i })
		)
		await user.type(screen.getByLabelText("First name"), "Juan")
		await user.type(screen.getByLabelText("Last name"), "Dela Cruz")
		await user.type(screen.getByLabelText("Email"), "juan@example.com")
		await user.type(screen.getByLabelText("Password"), "Password123!")
		await user.click(screen.getByLabelText("Mobile number"))
		await user.tab()
		expect(await screen.findByText("Contact number is required")).toBeVisible()
		await user.click(screen.getByRole("button", { name: "Create account" }))
		expect(registerMutate).not.toHaveBeenCalled()
	})

	it("rejects an invalid mobile number and does not submit", async () => {
		const user = userEvent.setup()
		render(<AuthEmailCredentialsForm mode="register" onGoogleSignIn={vi.fn()} />)
		await user.click(
			screen.getByRole("checkbox", { name: /agree to terms of use and privacy policy/i })
		)
		await user.type(screen.getByLabelText("First name"), "Juan")
		await user.type(screen.getByLabelText("Last name"), "Dela Cruz")
		await user.type(screen.getByLabelText("Email"), "juan@example.com")
		await user.type(screen.getByLabelText("Mobile number"), "+14155552671")
		await user.type(screen.getByLabelText("Password"), "Password123!")
		await user.click(screen.getByRole("button", { name: "Create account" }))
		expect(registerMutate).not.toHaveBeenCalled()
		expect(await screen.findByText(/valid Philippine mobile number/i)).toBeVisible()
	})

	it("submits a valid 09 mobile number on email sign-up", async () => {
		const user = userEvent.setup()
		registerMutate.mockResolvedValue(undefined)
		render(<AuthEmailCredentialsForm mode="register" onGoogleSignIn={vi.fn()} />)
		await user.click(
			screen.getByRole("checkbox", { name: /agree to terms of use and privacy policy/i })
		)
		await user.type(screen.getByLabelText("First name"), "Juan")
		await user.type(screen.getByLabelText("Last name"), "Dela Cruz")
		await user.type(screen.getByLabelText("Email"), "juan@example.com")
		await user.type(screen.getByLabelText("Mobile number"), "09171234567")
		await user.type(screen.getByLabelText("Password"), "Password123!")
		await user.click(screen.getByRole("button", { name: "Create account" }))
		expect(registerMutate).toHaveBeenCalledWith({
			firstName: "Juan",
			middleName: "",
			lastName: "Dela Cruz",
			suffix: "",
			email: "juan@example.com",
			mobileNumber: "09171234567",
			password: "Password123!",
		})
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
		expect(screen.queryByLabelText("Mobile number")).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Sign in with email" })).toBeEnabled()
	})
})
