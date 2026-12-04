import { describe, expect, it } from "vitest"

import { formatMonthLabel, humanizeKey, initialsOf } from "./admin-overview-insights"
import { compactPhp, formatPhp, percentChange } from "./admin-overview-ui"

describe("admin overview insights helpers", () => {
	it("labels months for the chart axis", () => {
		expect(formatMonthLabel("2026-11")).toBe("Nov '26")
		expect(formatMonthLabel("2027-01")).toBe("Jan '27")
	})

	it("computes month-over-month change and skips a zero baseline", () => {
		expect(percentChange(15, 10)).toBe(50)
		expect(percentChange(5, 10)).toBe(-50)
		expect(percentChange(3, 0)).toBeNull()
	})

	it("formats peso amounts", () => {
		expect(formatPhp(68029)).toBe("₱68,029")
		expect(compactPhp(950)).toBe("₱950")
		expect(compactPhp(12_400)).toBe("₱12k")
		expect(compactPhp(2_500_000)).toBe("₱2.5M")
	})

	it("humanizes act types and statuses", () => {
		expect(humanizeKey("special_power_of_attorney")).toBe("Special power of attorney")
		expect(humanizeKey("in_session")).toBe("In session")
	})

	it("builds avatar initials without the title prefix", () => {
		expect(initialsOf("Atty. Juan Dela Cruz")).toBe("JC")
		expect(initialsOf("Maria")).toBe("M")
		expect(initialsOf("")).toBe("?")
	})
})
