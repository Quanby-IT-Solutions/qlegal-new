import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { Footer } from "./footer"

describe("Footer", () => {
	it("renders the simplified footer nav, address, and legal links", () => {
		render(<Footer />)

		expect(screen.getByRole("link", { name: "Services" })).toHaveAttribute("href", "/#services")
		expect(screen.getByRole("link", { name: "Frequently Asked Questions" })).toHaveAttribute(
			"href",
			"/#faqs"
		)
		expect(screen.getByRole("link", { name: "Privacy Policy" })).toBeInTheDocument()
		expect(screen.getByRole("link", { name: "Terms of Use" })).toBeInTheDocument()
		expect(screen.getByText(/15\/F Strata 2000/i)).toBeInTheDocument()
		expect(screen.getByText(/Ortigas Center/i)).toBeInTheDocument()
		expect(screen.getByText(/1605 Pasig City, Philippines/i)).toBeInTheDocument()
		expect(screen.getByText(/people · documents · opportunities/i)).toBeInTheDocument()
	})
})
