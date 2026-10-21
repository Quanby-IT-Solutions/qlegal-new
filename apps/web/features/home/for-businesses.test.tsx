import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { ForBusinesses } from "./for-businesses"
import { exploreBusinessSolutionsHref } from "./lib/landing-cta-urls"

describe("ForBusinesses", () => {
	it("renders the business section content and CTA", () => {
		render(<ForBusinesses />)

		expect(document.querySelector("#for-businesses")).toBeTruthy()
		expect(
			screen.getByRole("heading", { name: /notarization for a faster tomorrow/i })
		).toBeTruthy()
		expect(screen.getByRole("link", { name: /explore business solutions/i })).toHaveAttribute(
			"href",
			exploreBusinessSolutionsHref()
		)
		expect(screen.getByText("High-volume Transactions")).toBeTruthy()
		expect(screen.getByText("Team Workflows")).toBeTruthy()
		expect(screen.getByText("Secure and Compliant")).toBeTruthy()
		expect(screen.getByText("Enterprise Integration")).toBeTruthy()
	})
})
