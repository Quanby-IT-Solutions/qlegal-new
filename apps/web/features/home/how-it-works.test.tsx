import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { HowItWorks } from "./how-it-works"

describe("HowItWorks", () => {
	it("shows a three-step horizontal process", () => {
		render(<HowItWorks />)

		expect(screen.getByRole("heading", { name: "How it works" })).toBeInTheDocument()
		expect(screen.getByRole("heading", { name: "Upload your document" })).toBeInTheDocument()
		expect(
			screen.getByRole("heading", { name: "Verify your identity & meet your ENP" })
		).toBeInTheDocument()
		expect(
			screen.getByRole("heading", { name: "Sign, notarize & get your secure document" })
		).toBeInTheDocument()

		for (const number of ["1", "2", "3"]) {
			expect(screen.getByText(number)).toBeInTheDocument()
		}
		expect(document.querySelector("#how-it-works ol")).toHaveClass("md:grid-cols-3")
		expect(screen.getByRole("link", { name: /book an enp now/i })).toHaveAttribute(
			"href",
			"/book-appointments"
		)
		expect(screen.getByText("Book an ENP now!")).toBeInTheDocument()
		// Arrow connectors between steps 1→2 and 2→3 only
		expect(document.querySelectorAll("#how-it-works ol > li .rotate-45")).toHaveLength(2)
	})
})