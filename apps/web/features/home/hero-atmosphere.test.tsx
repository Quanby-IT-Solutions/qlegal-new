import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { HeroAtmosphere } from "./hero-atmosphere"

describe("HeroAtmosphere", () => {
	it("paints the hero backdrop on first paint", () => {
		const { container } = render(<HeroAtmosphere />)
		const root = container.querySelector("[data-hero-atmosphere]")

		expect(root).toBeInTheDocument()
		expect(root).toHaveAttribute("aria-hidden")

		const layers = root?.querySelectorAll(":scope > *") ?? []
		expect(layers.length).toBeGreaterThan(0)
		for (const el of layers) {
			expect(el).not.toHaveStyle({ opacity: "0" })
		}
	})
})
