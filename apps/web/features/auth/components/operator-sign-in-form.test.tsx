import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { AdminSignInForm } from "./admin-sign-in-form"
import { SuperAdminSignInForm } from "./super-admin-sign-in-form"

vi.mock("@/features/auth/login/api/admin-login.hooks", () => ({
	useAdminLoginMutation: () => ({
		error: null,
		isError: false,
		isPending: false,
		mutateAsync: vi.fn(),
	}),
}))

vi.mock("@/features/auth/components/google-privacy-consent-dialog", () => ({
	GooglePrivacyConsentDialog: () => null,
}))

describe("operator sign-in forms", () => {
	it("does not expose regular account navigation on the admin sign-in form", () => {
		render(<AdminSignInForm />)

		expect(screen.queryByText(/need a regular account/i)).not.toBeInTheDocument()
		expect(screen.queryByRole("link", { name: /use email sign-in/i })).not.toBeInTheDocument()
	})

	it("does not expose regular account navigation on the superadmin sign-in form", () => {
		render(<SuperAdminSignInForm />)

		expect(screen.queryByText(/need a regular account/i)).not.toBeInTheDocument()
		expect(screen.queryByRole("link", { name: /use email sign-in/i })).not.toBeInTheDocument()
	})
})
