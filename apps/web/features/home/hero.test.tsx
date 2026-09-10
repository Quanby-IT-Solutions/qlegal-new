import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { Hero } from "./hero"

describe("Hero", () => {
	it("keeps first-viewport headline and primary CTA server-visible", () => {
		render(<Hero />)

		expect(
			screen.getByRole("heading", { name: /making notarization simple, secure, and trusted/i })
		).toBeInTheDocument()
		expect(screen.getByRole("link", { name: /get started/i })).toHaveAttribute("href", "/register")
		expect(screen.getByText(/notarioph by qlegal/i)).toBeInTheDocument()
	})
})
