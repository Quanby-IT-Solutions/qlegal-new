import type * as React from "react"
import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { Hero } from "./hero"

vi.mock("@/features/home/components/hero-visual-stage", () => ({
	HeroVisualStage: () => <div data-testid="hero-visual-stage" />,
}))

vi.mock("@/features/home/components/landing-notarize-button", () => ({
	LandingNotarizeButton: ({ children }: { children?: React.ReactNode }) => (
		<button type="button">{children}</button>
	),
}))

describe("Hero", () => {
	it("keeps first-viewport headline and primary CTA server-visible", () => {
		render(<Hero />)

		expect(
			screen.getByRole("heading", { name: /electronic notarization in the philippines/i })
		).toBeInTheDocument()
		expect(screen.getAllByRole("button", { name: /start notarization/i }).length).toBeGreaterThan(0)
		expect(screen.getByRole("link", { name: /i'm a lawyer \/ enp/i })).toHaveAttribute(
			"href",
			"/enp-commission-application"
		)
		expect(screen.getAllByText(/supreme court-accredited enf/i).length).toBeGreaterThan(0)
		expect(
			screen.getByRole("heading", { name: /how electronic notarization works/i })
		).toBeInTheDocument()
		expect(screen.getByText(/submit your document/i)).toBeInTheDocument()
	})
})
