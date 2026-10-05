import "@testing-library/jest-dom/vitest"

import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { HowItWorks } from "./how-it-works"

describe("HowItWorks", () => {
	it("shows a three-step horizontal process", () => {
		render(<HowItWorks />)

		expect(screen.getByRole("heading", { name: "How It Works" })).toBeInTheDocument()
		expect(screen.getByRole("heading", { name: "Upload your document" })).toBeInTheDocument()
		expect(
			screen.getByRole("heading", { name: "Verify your identity & meet your ENP" })
		).toBeInTheDocument()
		expect(
			screen.getByRole("heading", { name: "Sign, notarize & get your secure document" })
		).toBeInTheDocument()

		for (const label of ["Step 1", "Step 2", "Step 3"]) {
			expect(screen.getByText(label)).toBeInTheDocument()
		}
		expect(document.querySelector("#how-it-works ol")).toHaveClass("md:grid-cols-3")
		expect(
			screen.getByRole("heading", { name: "Scan To Schedule With An ENP" })
		).toBeInTheDocument()
		expect(
			screen.getByRole("img", { name: /qr code to schedule with an enp/i })
		).toBeInTheDocument()
		expect(screen.queryByRole("link", { name: /book an enp now/i })).not.toBeInTheDocument()
		// Arrow connectors between steps 1→2 and 2→3 only
		expect(document.querySelectorAll("#how-it-works ol > li .rotate-45")).toHaveLength(2)
	})
})
