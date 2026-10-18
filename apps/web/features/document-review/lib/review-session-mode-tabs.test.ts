import { describe, expect, it } from "vitest"

import { countSessionModeTabs, matchesSessionModeTab } from "./review-session-mode-tabs"

describe("review session mode tabs", () => {
	it("counts each session mode", () => {
		const counts = countSessionModeTabs([
			{ sessionMode: "remote" },
			{ sessionMode: "remote" },
			{ sessionMode: "in_person" },
			{ sessionMode: "hybrid" },
		])

		expect(counts).toEqual({ all: 4, remote: 2, in_person: 1, hybrid: 1 })
	})

	it("matches only the chosen mode, or everything under All", () => {
		expect(matchesSessionModeTab({ sessionMode: "hybrid" }, "hybrid")).toBe(true)
		expect(matchesSessionModeTab({ sessionMode: "hybrid" }, "remote")).toBe(false)
		expect(matchesSessionModeTab({ sessionMode: "in_person" }, "all")).toBe(true)
	})
})
