import { addIsoDays, inclusiveDayCount, partyNames, previousPeriod } from "./notarization-log-range"

describe("notarization log range", () => {
	it("counts a single day as one", () => {
		expect(inclusiveDayCount("2026-10-20", "2026-10-20")).toBe(1)
	})

	it("uses the previous calendar day for a one-day range", () => {
		expect(previousPeriod("2026-10-20", "2026-10-20")).toEqual({
			from: "2026-10-19",
			to: "2026-10-19",
		})
	})

	it("uses the matching window before a seven-day range", () => {
		expect(previousPeriod("2026-10-14", "2026-10-20")).toEqual({
			from: "2026-10-07",
			to: "2026-10-13",
		})
	})

	it("rejects a calendar date that does not exist", () => {
		expect(() => addIsoDays("2026-02-31", 1)).toThrow("Invalid date")
	})

	it("joins party names and skips blanks", () => {
		expect(
			partyNames([
				{ name: "Ana Cruz", role: "principal" },
				{ name: "  ", role: "witness" },
				{ name: "Ben Reyes", role: "witness" },
			])
		).toBe("Ana Cruz, Ben Reyes")
	})
})
