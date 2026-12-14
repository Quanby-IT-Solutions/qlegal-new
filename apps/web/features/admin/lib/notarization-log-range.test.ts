import {
	addIsoDays,
	formatRangeLabel,
	manilaToday,
	presetForRange,
	rangeForPreset,
} from "./notarization-log-range"

describe("notarization log range", () => {
	it("treats Manila midnight as the next calendar day after 16:00 UTC", () => {
		expect(manilaToday(new Date("2026-10-19T16:00:00.000Z"))).toBe("2026-10-20")
	})

	it("builds yesterday and the last seven Manila days from a fixed instant", () => {
		const now = new Date("2026-10-20T02:00:00.000Z")
		expect(rangeForPreset("yesterday", now)).toEqual({ from: "2026-10-19", to: "2026-10-19" })
		expect(rangeForPreset("last7", now)).toEqual({ from: "2026-10-14", to: "2026-10-20" })
		expect(rangeForPreset("month", now)).toEqual({ from: "2026-10-01", to: "2026-10-20" })
	})

	it("rolls a date across a month boundary", () => {
		expect(addIsoDays("2026-10-01", -1)).toBe("2026-09-30")
	})

	it("maps matching windows to presets and others to custom", () => {
		const now = new Date("2026-10-20T02:00:00.000Z")
		expect(presetForRange("2026-10-20", "2026-10-20", now)).toBe("today")
		expect(presetForRange("2026-10-01", "2026-10-20", now)).toBe("month")
		expect(presetForRange("2026-01-01", "2026-10-20", now)).toBe("custom")
	})

	it("labels a single day and a range", () => {
		expect(formatRangeLabel("2026-10-20", "2026-10-20")).toContain("2026")
		expect(formatRangeLabel("2026-10-14", "2026-10-20")).toContain("–")
	})
})
