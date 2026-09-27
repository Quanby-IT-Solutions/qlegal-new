import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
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
		// AuthModeSegment's active-tab indicator.
		span: ({
			children,
			layoutId: _layoutId,
			transition: _transition,
			...props
		}: React.ComponentProps<"span"> & { layoutId?: string; transition?: unknown }) => (
			<span {...props}>{children}</span>
		),
	},
	useReducedMotion: () => true,
}))

vi.mock("@/features/auth/components/auth-email-credentials-form", () => ({
	AuthEmailCredentialsForm: () => <form aria-label="Email credentials form" />,
}))

describe("AuthSignInCard", () => {
	it("shows the normal signup form without account-type chooser controls", () => {
		render(
			<AuthSignInCard
				viewMode="register"
				postAuthRedirectPath={null}
				onSwitchMode={vi.fn()}
				errorDetails={null}
				isPending={false}
				onGoogleSignIn={vi.fn()}
			/>
		)

		expect(screen.getByLabelText("Email credentials form")).toBeInTheDocument()
		expect(screen.queryByText(/back to account types/i)).not.toBeInTheDocument()
		expect(screen.queryByRole("link", { name: /talk to sales/i })).not.toBeInTheDocument()
	})

	it("switches to sign-in from the register footer", async () => {
		const onSwitchMode = vi.fn()
		const user = userEvent.setup()
		render(
			<AuthSignInCard
				viewMode="register"
				postAuthRedirectPath={null}
				onSwitchMode={onSwitchMode}
				errorDetails={null}
				isPending={false}
				onGoogleSignIn={vi.fn()}
			/>
		)

		await user.click(screen.getByTestId("switch-to-sign-in"))
		expect(onSwitchMode).toHaveBeenCalledWith("login")
	})
})
