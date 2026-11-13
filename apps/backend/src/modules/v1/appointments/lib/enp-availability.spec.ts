import {
	resolveAvailabilityDaysForRange,
	resolveOpenSlotSchedule,
} from "./enp-availability"

const notarizationWeek = {
	"0": [],
	"1": ["09:00"],
	"2": [],
	"3": [],
	"4": [],
	"5": [],
	"6": [],
}
const consultationWeek = {
	"0": [],
	"1": ["18:00"],
	"2": [],
	"3": [],
	"4": [],
	"5": [],
	"6": [],
}
const dayOverrides = { "2026-10-20": ["10:00"] }

describe("resolveOpenSlotSchedule", () => {
	it("keeps notarization hours and day overrides for notarization bookings", () => {
		expect(
			resolveOpenSlotSchedule({
				purpose: "notarization",
				openAvailabilityJson: dayOverrides,
				weeklyAvailabilityJson: notarizationWeek,
				consultationWeeklyAvailabilityJson: consultationWeek,
			})
		).toEqual({
			openAvailabilityJson: dayOverrides,
			weeklyAvailabilityJson: notarizationWeek,
		})
	})

	it("keeps day overrides when using the consultation week", () => {
		expect(
			resolveOpenSlotSchedule({
				purpose: "consultation",
				openAvailabilityJson: dayOverrides,
				weeklyAvailabilityJson: notarizationWeek,
				consultationWeeklyAvailabilityJson: consultationWeek,
			})
		).toEqual({
			openAvailabilityJson: dayOverrides,
			weeklyAvailabilityJson: consultationWeek,
		})
	})

	it("falls back to the notarization schedule until a consultation week is saved", () => {
		expect(
			resolveOpenSlotSchedule({
				purpose: "consultation",
				openAvailabilityJson: dayOverrides,
				weeklyAvailabilityJson: notarizationWeek,
				consultationWeeklyAvailabilityJson: null,
			})
		).toEqual({
			openAvailabilityJson: dayOverrides,
			weeklyAvailabilityJson: notarizationWeek,
		})
	})
})

describe("resolveAvailabilityDaysForRange", () => {
	it("lets explicit date overrides win over the weekly template", () => {
		expect(
			resolveAvailabilityDaysForRange({
				configured: true,
				saved: { "2026-10-20": ["10:00", "10:30"] },
				fromDate: "2026-10-20",
				toDate: "2026-10-20",
				weekly: notarizationWeek,
			})
		).toEqual({ "2026-10-20": ["10:00", "10:30"] })
	})

	it("treats an explicit empty day as closed even when weekly has hours", () => {
		// 2026-10-19 is a Monday (weekday 1)
		expect(
			resolveAvailabilityDaysForRange({
				configured: true,
				saved: { "2026-10-19": [] },
				fromDate: "2026-10-19",
				toDate: "2026-10-19",
				weekly: notarizationWeek,
			})
		).toEqual({ "2026-10-19": [] })
	})

	it("falls back to weekly when a date has no override", () => {
		expect(
			resolveAvailabilityDaysForRange({
				configured: true,
				saved: {},
				fromDate: "2026-10-19",
				toDate: "2026-10-19",
				weekly: notarizationWeek,
			})
		).toEqual({ "2026-10-19": ["09:00"] })
	})
})
