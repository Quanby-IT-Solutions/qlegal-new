import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { findEnpNearYouHref } from "./lib/landing-cta-urls"
import { NotarizeOptions } from "./notarize-options"

describe("NotarizeOptions", () => {
	it("sends the IEN CTA to NotarioPH registration", () => {
		render(<NotarizeOptions />)

		expect(screen.getByRole("link", { name: /find an enp near you/i })).toHaveAttribute(
			"href",
			findEnpNearYouHref()
		)
	})
})
