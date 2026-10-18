import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { Hero } from "./hero"

vi.mock("@/features/home/components/hero-visual-stage", () => ({
	HeroVisualStage: () => <div data-testid="hero-visual-stage" />,
}))

describe("Hero", () => {
	it("offers branded notarization booking beside the signed-in dashboard link", () => {
		render(<Hero isLoggedIn />)
		const dashboard = screen.getByRole("link", { name: "Go to dashboard" })
		const booking = screen.getByRole("link", { name: "Book Notarization" })
		expect(booking).toHaveAttribute("href", "https://notario.ph/consultation")
		expect(booking.querySelector("img")).toHaveAttribute(
			"src",
			expect.stringContaining("notarioph-icon.png")
		)
		expect(dashboard.compareDocumentPosition(booking)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
	})
	it("shows the digital economy message and links to Why QLegal", () => {
		render(<Hero />)

		const heading = screen.getByRole("heading", {
			name: "Electronic Notarial Facility Built for the Digital Economy",
		})
		expect(heading).toBeInTheDocument()
		expect(heading).toHaveClass("text-[2.5rem]", "sm:text-5xl", "md:text-6xl", "2xl:text-7xl")
		expect(heading.nextElementSibling).toHaveClass(
			"text-xs",
			"sm:text-base",
			"lg:text-base",
			"xl:text-lg"
		)
		expect(
			screen.getByText("Not just a place to ENotarize. A facility that connects trust.")
		).toBeInTheDocument()
		expect(
			screen.getByText(
				"QLegal Electronic Notarization Facility connects businesses, clients, and Electronic Notaries Public through our NotarioPH by QLegal ecosystem supporting IEN, REN, identity verification, signing, records, compliance, and enterprise integration."
			)
		).toBeInTheDocument()
		expect(
			screen.getByText("One facility. One ecosystem. Digital trust at scale.")
		).toBeInTheDocument()
		expect(screen.getByRole("link", { name: /notarize now/i })).toHaveAttribute(
			"href",
			"https://notario.ph/consultation?purpose=notarization"
		)
		expect(screen.getByRole("link", { name: "Book a consultation" })).toHaveAttribute(
			"href",
			"https://notario.ph/consultation"
		)
		const talkToSalesLink = screen.getByRole("link", { name: "Talk to sales" })
		const whyQLegalLink = screen.getByRole("link", { name: "Why QLegal" })
		expect(whyQLegalLink).toHaveAttribute("href", "#why-qlegal")
		expect(talkToSalesLink.compareDocumentPosition(whyQLegalLink)).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING
		)
		expect(screen.getByRole("link", { name: /scan qr code/i })).toHaveAttribute("href", "/login")
		expect(screen.getByText(/supreme court accredited enf/i)).toBeInTheDocument()
	})
})
