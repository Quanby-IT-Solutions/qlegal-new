import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { OnlineEnotarizationHighlights } from "./online-enotarization-highlights"

describe("OnlineEnotarizationHighlights", () => {
	it("shows the section title and the two highlight cards", () => {
		render(<OnlineEnotarizationHighlights />)

		expect(
			screen.getByRole("heading", {
				name: /online electronic notarization in the philippines/i,
			})
		).toBeInTheDocument()
		expect(screen.getByRole("heading", { name: /ien & ren services/i })).toBeInTheDocument()
		expect(
			screen.getByRole("heading", { name: /client & business workspace/i })
		).toBeInTheDocument()
		expect(
			screen.getByText(/run in-person and remote electronic notarization/i)
		).toBeInTheDocument()
		expect(
			screen.getByText(/separate client and business workflows keep appointments/i)
		).toBeInTheDocument()
	})
})
