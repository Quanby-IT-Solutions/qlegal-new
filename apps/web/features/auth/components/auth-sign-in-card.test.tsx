import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { AuthSignInCard } from "./auth-sign-in-card"

vi.mock("motion/react", () => ({
	AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
	motion: {
		div: ({
			children,
			animate: _animate,
			exit: _exit,
			initial: _initial,
			transition: _transition,
			...props
		}: React.ComponentProps<"div"> & {
			animate?: unknown
			exit?: unknown
			initial?: unknown
			transition?: unknown
		}) => <div {...props}>{children}</div>,
	},
	useReducedMotion: () => true,
}))

vi.mock("@/features/auth/components/auth-email-credentials-form", () => ({
	AuthEmailCredentialsForm: () => <form aria-label="Email credentials form" />,
}))

vi.mock("@/features/auth/register/components/enterprise-register-wizard", () => ({
	EnterpriseRegisterWizard: () => (
		<div data-testid="legacy-enterprise-register-wizard">Legacy enterprise self-submit wizard</div>
	),
}))

describe("AuthSignInCard", () => {
	it("routes enterprise registration to Talk to Sales instead of rendering the legacy wizard", () => {
		render(
			<AuthSignInCard
				viewMode="register"
				accountType="enterprise"
				postAuthRedirectPath={null}
				onSwitchMode={vi.fn()}
				onChangeAccountType={vi.fn()}
				errorDetails={null}
				isPending={false}
				onGoogleSignIn={vi.fn()}
			/>
		)

		expect(screen.queryByTestId("legacy-enterprise-register-wizard")).not.toBeInTheDocument()
		expect(screen.getByRole("link", { name: /talk to sales/i })).toHaveAttribute(
			"href",
			"/talk-to-sales"
		)
		expect(screen.getByText(/sales prepares your enterprise application/i)).toBeInTheDocument()
	})
})
