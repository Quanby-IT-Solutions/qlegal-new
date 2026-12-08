import { render, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { SessionProgressIndicator } from "./session-progress-indicator"

function states() {
	return within(screen.getByRole("list", { name: "Session progress" }))
		.getAllByRole("listitem")
		.map(item => item.getAttribute("data-state"))
}

describe("SessionProgressIndicator", () => {
	it("renders the four steps in order", () => {
		render(<SessionProgressIndicator currentIndex={1} />)
		const items = within(screen.getByRole("list", { name: "Session progress" })).getAllByRole(
			"listitem"
		)
		expect(items).toHaveLength(4)
		expect(items[0]).toHaveTextContent("Approved")
		expect(items[1]).toHaveTextContent("Session link via QChat")
		expect(items[2]).toHaveTextContent("Signing")
		expect(items[3]).toHaveTextContent("Completed")
	})

	it("marks Approved done and the session link current while waiting", () => {
		render(<SessionProgressIndicator currentIndex={1} />)
		expect(states()).toEqual(["complete", "current", "upcoming", "upcoming"])
		const current = screen.getByRole("listitem", { current: "step" })
		expect(current).toHaveTextContent("Session link via QChat (in progress)")
	})

	it("marks Signing current once the session is open", () => {
		render(<SessionProgressIndicator currentIndex={2} />)
		expect(states()).toEqual(["complete", "complete", "current", "upcoming"])
	})

	it("marks every step done, in the completed style, when finished", () => {
		render(<SessionProgressIndicator currentIndex={4} />)
		expect(states()).toEqual(["complete", "complete", "complete", "complete"])
		expect(screen.getByRole("list", { name: "Session progress" })).toHaveAttribute(
			"data-completed",
			"true"
		)
		expect(screen.queryByRole("listitem", { current: "step" })).not.toBeInTheDocument()
	})

	it("does not flag the in-progress styling as completed", () => {
		render(<SessionProgressIndicator currentIndex={1} />)
		expect(screen.getByRole("list", { name: "Session progress" })).not.toHaveAttribute(
			"data-completed"
		)
	})
})
