import type * as MotionReact from "motion/react"
import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { MotionEffect } from "./motion-effect"

const reduceMotion = { value: false }

vi.mock("motion/react", async importOriginal => {
	const actual = await importOriginal<typeof MotionReact>()
	return {
		...actual,
		useReducedMotion: () => reduceMotion.value,
	}
})

describe("MotionEffect", () => {
	beforeEach(() => {
		reduceMotion.value = false
	})

	it("snaps faded content visible when the user prefers reduced motion", () => {
		reduceMotion.value = true
		render(
			<MotionEffect fade slide={{ direction: "up", offset: 14 }}>
				<p>Visible immediately</p>
			</MotionEffect>
		)

		expect(screen.getByText("Visible immediately")).toBeVisible()
		expect(document.querySelector("[data-slot='motion-effect']")).not.toHaveStyle({ opacity: "0" })
	})
})
