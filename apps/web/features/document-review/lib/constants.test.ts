import { describe, expect, it } from "vitest"

import { REVIEW_SESSION_MODES, sessionModeLabel } from "./constants"

describe("REVIEW_SESSION_MODES", () => {
	it("includes Hybrid as a third upload option", () => {
		expect(REVIEW_SESSION_MODES.map(m => m.value)).toEqual(["remote", "in_person", "hybrid"])
		const hybrid = REVIEW_SESSION_MODES.find(m => m.value === "hybrid")
		expect(hybrid?.label).toBe("Hybrid")
		expect(hybrid?.description.toLowerCase()).toContain("online")
		expect(sessionModeLabel("hybrid")).toBe("Hybrid")
	})
})
