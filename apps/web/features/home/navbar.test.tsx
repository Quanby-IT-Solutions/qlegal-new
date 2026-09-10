import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { Navbar } from "./navbar"

vi.mock("@hugeicons/react", () => ({ HugeiconsIcon: () => null }))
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
vi.mock("@/features/home/landing-account-menu", () => ({ LandingAccountMenu: () => null }))
vi.mock("@/features/home/notarioph-logo", () => ({
	NotarioPhLogo: () => <span>NotarioPH</span>,
}))

describe("Navbar", () => {
	it("links desktop visitors to primary landing sections", () => {
		render(<Navbar />)

		const howItWorksLink = screen.getByRole("link", { name: "How it works" })
		const solutionsLink = screen.getByRole("link", { name: "Solutions" })

		expect(howItWorksLink).toHaveAttribute("href", "#how-it-works")
		expect(solutionsLink).toHaveAttribute("href", "#solutions")
		expect(howItWorksLink.compareDocumentPosition(solutionsLink)).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING
		)
	})
})
