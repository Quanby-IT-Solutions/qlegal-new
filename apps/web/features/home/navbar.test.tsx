import type { ComponentProps } from "react"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { createAccountHref, signInHref } from "./lib/landing-cta-urls"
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
	it("keeps booking, document, event, and support links in desktop and mobile navigation", async () => {
		const user = userEvent.setup()
		render(<Navbar />)

		const updatedLinks = [
			["Book a Notary", "https://notario.ph/consultation?purpose=notarization"],
			["Check My Document", "#services"],
			["Events", "#upcoming-events"],
		] as const
		for (const [name, href] of updatedLinks) {
			expect(screen.getByRole("link", { name })).toHaveAttribute("href", href)
		}
		expect(
			screen.queryByRole("link", { name: "Frequently Asked Questions" })
		).not.toBeInTheDocument()

		expect(screen.getByRole("link", { name: "Support" })).toHaveAttribute(
			"href",
			"https://support.notario.ph/"
		)
		expect(screen.getByRole("link", { name: "Sign In" })).toHaveAttribute("href", signInHref())
		expect(screen.getByRole("link", { name: "Create Free Account" })).toHaveAttribute(
			"href",
			createAccountHref()
		)

		await user.click(screen.getByRole("button", { name: "Open menu" }))

		const mobileMenu = await screen.findByRole("dialog", { name: "Menu" })
		for (const [name, href] of updatedLinks) {
			expect(within(mobileMenu).getByText(name).closest("a")).toHaveAttribute("href", href)
		}
		expect(within(mobileMenu).queryByText("Frequently Asked Questions")).not.toBeInTheDocument()
		expect(within(mobileMenu).getByText("Support").closest("a")).toHaveAttribute(
			"href",
			"https://support.notario.ph/"
		)
		expect(within(mobileMenu).getByText("Sign In").closest("a")).toHaveAttribute(
			"href",
			signInHref()
		)
		expect(within(mobileMenu).getByText("Create Free Account").closest("a")).toHaveAttribute(
			"href",
			createAccountHref()
		)
	})
})
