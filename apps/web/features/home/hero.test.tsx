import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { Hero } from "./hero"

vi.mock("@/features/home/components/hero-visual-stage", () => ({
	HeroVisualStage: () => <div data-testid="hero-visual-stage" />,
}))

describe("Hero", () => {
	it("keeps first-viewport headline and primary CTA server-visible", () => {
		render(<Hero />)

		expect(
			screen.getByRole("heading", { name: /24\/7 electronic notarization/i })
		).toBeInTheDocument()
		expect(
			screen.getByRole("link", { name: /^free account$/i })
		).toHaveAttribute("href", "/register")
		expect(screen.getByRole("link", { name: /scan qr code/i })).toHaveAttribute("href", "/login")
		expect(screen.getByText(/supreme court accredited enf/i)).toBeInTheDocument()
	})
})
