import { describe, expect, it } from "vitest"

import {
	formatCeremonyDateValue,
	normalizeCeremonyInitials,
	todayDateInputValue,
} from "./ceremony-field-value"

describe("ceremony field values", () => {
	it("formats the local calendar day for a date input", () => {
		expect(todayDateInputValue(new Date(2026, 11, 1))).toBe("2026-12-01")
	})

	it("prints a readable ceremony date", () => {
		expect(formatCeremonyDateValue("2026-12-01")).toMatch(/December/)
		expect(formatCeremonyDateValue("2026-12-01")).toMatch(/2026/)
	})

	it("forces initials uppercase and strips non-letters", () => {
		expect(normalizeCeremonyInitials("jd")).toBe("JD")
		expect(normalizeCeremonyInitials("j.d. 12")).toBe("J.D. ")
		expect(normalizeCeremonyInitials("abcdefghijklmnop")).toHaveLength(12)
	})
})
