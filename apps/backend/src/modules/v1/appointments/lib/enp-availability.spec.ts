import { resolveOpenSlotSchedule } from "./enp-availability"

const notarizationWeek = { "1": ["09:00"] }
const consultationWeek = { "1": ["18:00"] }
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

	it("uses the consultation week on its own once it has been saved", () => {
		expect(
			resolveOpenSlotSchedule({
				purpose: "consultation",
				openAvailabilityJson: dayOverrides,
				weeklyAvailabilityJson: notarizationWeek,
				consultationWeeklyAvailabilityJson: consultationWeek,
			})
		).toEqual({
			openAvailabilityJson: null,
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
