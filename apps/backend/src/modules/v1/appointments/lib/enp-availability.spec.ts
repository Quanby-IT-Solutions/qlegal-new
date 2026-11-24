import {
	explicitAvailabilityDaysForRange,
	mergeAvailabilityMaps,
	resolveAvailabilityDaysForRange,
	resolveOpenSlotSchedule,
} from "./enp-availability"
import { generateEnpOpenSlots } from "./enp-open-slots"

/** Mirror quiet calendar: Open / Off when explicit, else blank (not bookable). */
function badgeState(
	explicit: Record<string, string[]>,
	effective: Record<string, string[]>,
	dateKey: string
): "open" | "off" | "blank" {
	if (Object.prototype.hasOwnProperty.call(explicit, dateKey)) {
		return (explicit[dateKey]?.length ?? 0) > 0 ? "open" : "off"
	}
	void effective
	return "blank"
}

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

describe("mergeAvailabilityMaps", () => {
	it("deletes a date key when the patch value is null", () => {
		expect(
			mergeAvailabilityMaps(
				{ "2026-11-25": [], "2026-11-11": ["09:00"] },
				{ "2026-11-25": null }
			)
		).toEqual({ "2026-11-11": ["09:00"] })
	})

	it("keeps an explicit empty array as Off", () => {
		expect(mergeAvailabilityMaps({ "2026-11-25": ["09:00"] }, { "2026-11-25": [] })).toEqual({
			"2026-11-25": [],
		})
	})
})

describe("resolveAvailabilityDaysForRange", () => {
	it("keeps explicit open hours", () => {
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

	it("treats an explicit empty day as closed", () => {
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

	it("treats unset dates as closed even when weekly has hours", () => {
		expect(
			resolveAvailabilityDaysForRange({
				configured: true,
				saved: {},
				fromDate: "2026-10-19",
				toDate: "2026-10-19",
				weekly: notarizationWeek,
			})
		).toEqual({ "2026-10-19": [] })
	})
})

describe("editor effective days vs open slots (blank = closed)", () => {
	const fromDate = "2026-11-10"
	const toDate = "2026-11-16"
	/** Tuesday closed for notarization; Monday unset → blank / not bookable. */
	const savedNotarization = { "2026-11-10": [] as string[] }
	const savedConsultation = {} as Record<string, string[]>

	it("marks unset weekdays as blank with no client open slots", () => {
		const explicit = explicitAvailabilityDaysForRange(savedNotarization, fromDate, toDate)
		const effective = resolveAvailabilityDaysForRange({
			configured: true,
			saved: savedNotarization,
			fromDate,
			toDate,
			weekly: null,
		})

		expect(badgeState(explicit, effective, "2026-11-16")).toBe("blank")
		expect(effective["2026-11-16"]).toEqual([])
		expect(explicit["2026-11-16"]).toBeUndefined()

		const slots = generateEnpOpenSlots({
			fromMs: Date.parse("2026-11-16T00:00:00+08:00"),
			toMs: Date.parse("2026-11-16T23:59:59+08:00"),
			nowMs: Date.parse("2026-11-15T08:00:00+08:00"),
			timeZone: "Asia/Manila",
			availableByDate: effective,
		})
		expect(slots).toEqual([])
	})

	it("marks N Off so notarization open slots are empty that day", () => {
		const explicit = explicitAvailabilityDaysForRange(savedNotarization, fromDate, toDate)
		const effective = resolveAvailabilityDaysForRange({
			configured: true,
			saved: savedNotarization,
			fromDate,
			toDate,
			weekly: null,
		})

		expect(badgeState(explicit, effective, "2026-11-10")).toBe("off")
		expect(effective["2026-11-10"]).toEqual([])

		const slots = generateEnpOpenSlots({
			fromMs: Date.parse("2026-11-10T00:00:00+08:00"),
			toMs: Date.parse("2026-11-10T23:59:59+08:00"),
			nowMs: Date.parse("2026-11-09T08:00:00+08:00"),
			timeZone: "Asia/Manila",
			availableByDate: effective,
		})
		expect(slots).toEqual([])
	})

	it("keeps explicit Open bookable and leaves unset days closed", () => {
		const consultationSaved = { "2026-11-10": ["18:00", "18:30"] }
		const schedule = resolveOpenSlotSchedule({
			purpose: "consultation",
			openAvailabilityJson: savedNotarization,
			consultationOpenAvailabilityJson: consultationSaved,
			weeklyAvailabilityJson: null,
			consultationWeeklyAvailabilityJson: consultationWeek,
		})
		const explicit = explicitAvailabilityDaysForRange(consultationSaved, fromDate, toDate)
		const effective = resolveAvailabilityDaysForRange({
			configured: true,
			saved: schedule.openAvailabilityJson as Record<string, string[]>,
			fromDate,
			toDate,
			weekly: schedule.weeklyAvailabilityJson as typeof consultationWeek,
		})

		expect(badgeState(explicit, effective, "2026-11-10")).toBe("open")
		expect(effective["2026-11-10"]).toEqual(["18:00", "18:30"])
		expect(badgeState(explicit, effective, "2026-11-16")).toBe("blank")
		expect(effective["2026-11-16"]).toEqual([])

		const openSlots = generateEnpOpenSlots({
			fromMs: Date.parse("2026-11-10T00:00:00+08:00"),
			toMs: Date.parse("2026-11-10T23:59:59+08:00"),
			nowMs: Date.parse("2026-11-09T08:00:00+08:00"),
			timeZone: "Asia/Manila",
			availableByDate: effective,
		})
		expect(openSlots.length).toBeGreaterThan(0)
	})

	it("reuses notarization date map for consultation when consultation days were never saved", () => {
		const schedule = resolveOpenSlotSchedule({
			purpose: "consultation",
			openAvailabilityJson: savedNotarization,
			consultationOpenAvailabilityJson: null,
			weeklyAvailabilityJson: null,
			consultationWeeklyAvailabilityJson: null,
		})
		const effective = resolveAvailabilityDaysForRange({
			configured: true,
			saved: schedule.openAvailabilityJson as Record<string, string[]>,
			fromDate,
			toDate,
			weekly: null,
		})
		const explicitConsultation = explicitAvailabilityDaysForRange(
			savedConsultation,
			fromDate,
			toDate
		)

		expect(effective["2026-11-10"]).toEqual([])
		expect(badgeState(explicitConsultation, effective, "2026-11-10")).toBe("blank")
		expect(effective["2026-11-16"]).toEqual([])
	})
})
