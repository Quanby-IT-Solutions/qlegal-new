import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { notariophAppUrl } from "./lib/landing-cta-urls"
import { NotarizeOptions } from "./notarize-options"

describe("NotarizeOptions", () => {
	it("opens the public ENP directory from both notarization options", () => {
		render(<NotarizeOptions />)

		expect(screen.getByRole("link", { name: /find an enp near you/i })).toHaveAttribute(
			"href",
			notariophAppUrl("/consultation?purpose=notarization")
		)
		expect(screen.getByRole("link", { name: /start online enotarization/i })).toHaveAttribute(
			"href",
			notariophAppUrl("/consultation?purpose=notarization")
		)
	})
})
