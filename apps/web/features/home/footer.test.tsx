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
		expect(screen.queryByRole("link", { name: "Contact" })).not.toBeInTheDocument()
		expect(screen.getByRole("link", { name: "Privacy Policy" })).toBeInTheDocument()
		expect(screen.getByRole("link", { name: "Terms of Use" })).toBeInTheDocument()
		expect(screen.getByText(/15\/F Strata 2000/i)).toBeInTheDocument()
		expect(screen.getByText(/Ortigas Center/i)).toBeInTheDocument()
		expect(screen.getByText(/1605 Pasig City, Philippines/i)).toBeInTheDocument()
		expect(screen.getByText(/people · documents · opportunities/i)).toBeInTheDocument()
		expect(screen.getByText(/Registered with the National Privacy Commission/i)).toBeInTheDocument()
		expect(
			screen.getByText(/DPO\/DPS registration under the Data Privacy Act of 2012/i)
		).toBeInTheDocument()
		expect(
			screen.getByText(/© 2026 NotarioPH by QLegal\. All rights reserved\./i)
		).toBeInTheDocument()
		expect(
			screen.getAllByRole("button", { name: /View National Privacy Commission/i })
		).toHaveLength(1)
	})
})
