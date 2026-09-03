import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { Hero } from "./hero"

vi.mock("@/features/home/components/hero-visual-stage", () => ({
	HeroVisualStage: () => <div data-testid="hero-visual-stage" />,
}))

vi.mock("@/features/home/components/landing-notarize-button", () => ({
	LandingNotarizeButton: () => <button type="button">Notarize now</button>,
}))

describe("Hero", () => {
	it("keeps first-viewport headline and primary CTA server-visible", () => {
		render(<Hero />)

		expect(
			screen.getByRole("heading", { name: /24\/7 electronic notarization/i })
		).toBeInTheDocument()
		expect(screen.getByRole("button", { name: /notarize now/i })).toBeInTheDocument()
		expect(screen.getByRole("link", { name: /scan qr code/i })).toHaveAttribute("href", "/login")
		expect(screen.getByText(/supreme court accredited enf/i)).toBeInTheDocument()
	})
})
