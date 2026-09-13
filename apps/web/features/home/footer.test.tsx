import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { Footer } from "./footer"

describe("Footer", () => {
	it("renders the simplified footer nav and legal links", () => {
		render(<Footer />)

		expect(screen.getByRole("link", { name: "Services" })).toHaveAttribute("href", "/#services")
		expect(screen.getByRole("link", { name: "FAQs" })).toHaveAttribute("href", "/#faqs")
		expect(screen.getByRole("link", { name: "Privacy Policy" })).toBeInTheDocument()
		expect(screen.getByRole("link", { name: "Terms of Use" })).toBeInTheDocument()
		expect(screen.getByText(/people · documents · opportunities/i)).toBeInTheDocument()
	})
})
