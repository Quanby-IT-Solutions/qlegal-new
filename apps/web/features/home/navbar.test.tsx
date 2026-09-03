import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { Navbar } from "./navbar"

vi.mock("@hugeicons/react", () => ({ HugeiconsIcon: () => null }))
vi.mock("@/core/components/logo", () => ({ Logo: () => <span>QLegal</span> }))
vi.mock("@/core/components/mode-toggle", () => ({ ThemeSwitcher: () => null }))
vi.mock("@/core/components/ui/button", () => ({
	Button: ({ children }: { children?: React.ReactNode }) => <button>{children}</button>,
	buttonVariants: () => "",
}))
vi.mock("@/core/components/ui/sheet", () => ({
	Sheet: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
	SheetClose: () => null,
	SheetContent: () => null,
	SheetHeader: () => null,
	SheetTitle: () => null,
	SheetTrigger: () => null,
}))
vi.mock("@/features/home/components/landing-notarize-button", () => ({
	LandingNotarizeLinkButton: () => null,
}))
vi.mock("@/features/home/landing-account-menu", () => ({ LandingAccountMenu: () => null }))

describe("Navbar", () => {
	it("links desktop visitors to the Why QLegal homepage section", () => {
		render(<Navbar />)

		const whyQLegalLink = screen.getByRole("link", { name: "Why QLegal" })
		const howItWorksLink = screen.getByRole("link", { name: "How it works" })

		expect(whyQLegalLink).toHaveAttribute("href", "#why-qlegal")
		expect(whyQLegalLink.compareDocumentPosition(howItWorksLink)).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING
		)
	})
})
