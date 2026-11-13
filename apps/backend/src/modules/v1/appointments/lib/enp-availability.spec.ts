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
const notarizationDays = { "2026-10-20": ["10:00"] }
const consultationDays = { "2026-10-20": ["19:00", "19:30"] }

describe("resolveOpenSlotSchedule", () => {
	it("uses notarization days and week for notarization bookings", () => {
		expect(
			resolveOpenSlotSchedule({
				purpose: "notarization",
				openAvailabilityJson: notarizationDays,
				consultationOpenAvailabilityJson: consultationDays,
				weeklyAvailabilityJson: notarizationWeek,
				consultationWeeklyAvailabilityJson: consultationWeek,
			})
		).toEqual({
			openAvailabilityJson: notarizationDays,
			weeklyAvailabilityJson: notarizationWeek,
		})
	})

	it("uses consultation days and consultation week for consultation bookings", () => {
		expect(
			resolveOpenSlotSchedule({
				purpose: "consultation",
				openAvailabilityJson: notarizationDays,
				consultationOpenAvailabilityJson: consultationDays,
				weeklyAvailabilityJson: notarizationWeek,
				consultationWeeklyAvailabilityJson: consultationWeek,
			})
		).toEqual({
			openAvailabilityJson: consultationDays,
			weeklyAvailabilityJson: consultationWeek,
		})
	})

	it("reuses notarization date overrides when consultation days were never saved", () => {
		expect(
			resolveOpenSlotSchedule({
				purpose: "consultation",
				openAvailabilityJson: notarizationDays,
				consultationOpenAvailabilityJson: null,
				weeklyAvailabilityJson: notarizationWeek,
				consultationWeeklyAvailabilityJson: null,
			})
		).toEqual({
			openAvailabilityJson: notarizationDays,
			weeklyAvailabilityJson: notarizationWeek,
		})
	})

	it("falls back to notarization weekly when consultation weekly is unset", () => {
		expect(
			resolveOpenSlotSchedule({
				purpose: "consultation",
				openAvailabilityJson: notarizationDays,
				consultationOpenAvailabilityJson: consultationDays,
				weeklyAvailabilityJson: notarizationWeek,
				consultationWeeklyAvailabilityJson: null,
			})
		).toEqual({
			openAvailabilityJson: consultationDays,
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
