import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { Hero } from "./hero"
import { startEnotarizationHref } from "./lib/landing-cta-urls"

describe("Hero", () => {
	it("keeps first-viewport headline and primary CTA server-visible", () => {
		render(<Hero />)

		expect(
			screen.getByRole("heading", { name: /get your document\s*notarized online/i })
		).toBeInTheDocument()
		expect(screen.getByRole("link", { name: /start enotarization/i })).toHaveAttribute(
			"href",
			startEnotarizationHref()
		)
		expect(screen.getByRole("link", { name: /find a notary/i })).toHaveAttribute(
			"href",
			"https://notario.ph/consultation?purpose=notarization"
		)
		expect(screen.getByRole("link", { name: "Book Consultation" })).toHaveAttribute(
			"href",
			"https://notario.ph/consultation"
		)
	})

	it("sends signed-in users to their dashboard from the hero CTA", () => {
		render(<Hero isLoggedIn homeHref="/dashboard" />)

		expect(screen.getByRole("link", { name: /go to dashboard/i })).toHaveAttribute(
			"href",
			"/dashboard"
		)
	})
})
