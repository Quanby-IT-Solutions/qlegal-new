import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { Hero } from "./hero"

describe("Hero", () => {
	it("keeps first-viewport headline and primary CTA server-visible", () => {
		render(<Hero />)

		expect(
			screen.getByRole("heading", { name: /get your document\s*notarized online/i })
		).toBeInTheDocument()
		expect(screen.getByRole("link", { name: /start enotarization/i })).toHaveAttribute(
			"href",
			"/book-appointments"
		)
		expect(screen.getByRole("link", { name: /find an enp/i })).toHaveAttribute(
			"href",
			"/book-appointments"
		)
	})
})
