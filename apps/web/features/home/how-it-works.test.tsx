import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { HowItWorks } from "./how-it-works"

describe("HowItWorks", () => {
	it("shows a three-step horizontal process", () => {
		render(<HowItWorks />)

		expect(screen.getByRole("heading", { name: "How it works" })).toBeInTheDocument()
		expect(screen.getByRole("heading", { name: "Upload and Request" })).toBeInTheDocument()
		expect(screen.getByRole("heading", { name: "Verify and Schedule" })).toBeInTheDocument()
		expect(screen.getByRole("heading", { name: "Sign and Receive" })).toBeInTheDocument()

		for (const number of ["1", "2", "3"]) {
			expect(screen.getByText(number)).toBeInTheDocument()
		}
		expect(document.querySelector("#how-it-works ol")).toHaveClass("md:grid-cols-3")
	})
})
