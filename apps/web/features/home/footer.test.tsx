import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { Footer } from "./footer"

describe("Footer", () => {
	it("labels both Legazpi offices as Legazpi City", () => {
		render(<Footer />)

		expect(screen.getAllByRole("heading", { name: "Legazpi City" })).toHaveLength(2)
		expect(screen.queryByRole("heading", { name: "Legazpi, Albay" })).not.toBeInTheDocument()
		expect(screen.queryByRole("heading", { name: "Legazpi, Cabangan" })).not.toBeInTheDocument()
	})
})
