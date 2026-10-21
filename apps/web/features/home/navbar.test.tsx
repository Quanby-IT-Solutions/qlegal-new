import type { ComponentProps } from "react"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { Navbar } from "./navbar"

type MotionHeaderProps = ComponentProps<"header"> & {
	animate?: unknown
	initial?: unknown
	transition?: unknown
}

vi.mock("@/core/components/mode-toggle", () => ({ ThemeSwitcher: () => null }))
vi.mock("@/features/home/landing-account-menu", () => ({ LandingAccountMenu: () => null }))
vi.mock("@/features/home/notarioph-logo", () => ({ NotarioPhLogo: () => null }))

vi.mock("motion/react", () => ({
	motion: {
		header: ({
			children,
			animate: _animate,
			initial: _initial,
			transition: _transition,
			...props
		}: MotionHeaderProps) => <header {...props}>{children}</header>,
	},
	useReducedMotion: () => true,
}))

describe("Navbar", () => {
	it("sends visitors to the Support Center from desktop and mobile navigation", async () => {
		const user = userEvent.setup()
		render(<Navbar />)

		expect(screen.getByRole("link", { name: "Support" })).toHaveAttribute(
			"href",
			"https://support.notario.ph/"
		)

		await user.click(screen.getByRole("button", { name: "Open menu" }))

		const mobileMenu = await screen.findByRole("dialog", { name: "Menu" })
		expect(within(mobileMenu).getByText("Support").closest("a")).toHaveAttribute(
			"href",
			"https://support.notario.ph/"
		)
	})
})
