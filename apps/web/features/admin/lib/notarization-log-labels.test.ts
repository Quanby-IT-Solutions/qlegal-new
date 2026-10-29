import { describe, expect, it } from "vitest"

import { formatElapsed } from "./notarization-log-labels"

describe("formatElapsed", () => {
	it("renders approval-to-complete and complete-to-sync lengths", () => {
		expect(formatElapsed(null)).toBe("—")
		expect(formatElapsed(45)).toBe("45s")
		expect(formatElapsed(18 * 60)).toBe("18m")
		expect(formatElapsed(2 * 60 * 60 + 14 * 60)).toBe("2h 14m")
		expect(formatElapsed(3 * 24 * 60 * 60 + 2 * 60 * 60)).toBe("3d 2h")
	})
})
