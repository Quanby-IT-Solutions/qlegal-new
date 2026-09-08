import { describe, expect, it, vi } from "vitest"

import {
	addDaysToYmd,
	secretaryOverviewSearchParams,
	selectedOverviewDateFromSearch,
	todayYmd,
} from "./secretary-overview-date"

// These use the local-component Date constructor (year, month, day, ...) rather than an
// ISO string with a hardcoded +08:00 offset -- todayYmd/toLocalYmd read local date parts,
// so a fixed-offset ISO string lands on a different calendar day depending on the runner's
// own timezone (broke on any machine not in UTC+8).
describe("secretary overview date helpers", () => {
	it("formats today's date as YYYY-MM-DD in local time", () => {
		expect(todayYmd(new Date(2026, 8, 7, 8, 15, 0))).toBe("2026-09-07")
	})

	it("adds days to a YYYY-MM-DD value", () => {
		expect(addDaysToYmd("2026-09-07", 1)).toBe("2026-09-08")
		expect(addDaysToYmd("2026-09-07", -1)).toBe("2026-09-06")
	})

	it("rejects calendar-invalid values when adding days", () => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date(2026, 8, 7, 8, 15, 0))
		try {
			expect(addDaysToYmd("2026-02-31", 1)).toBe("2026-09-07")
		} finally {
			vi.useRealTimers()
		}
	})

	it("falls back to today when the query date is missing or invalid", () => {
		expect(
			selectedOverviewDateFromSearch({ get: () => null }, new Date(2026, 8, 7, 8, 15, 0))
		).toBe("2026-09-07")
		expect(
			selectedOverviewDateFromSearch(
				{ get: () => "not-a-date" },
				new Date(2026, 8, 7, 8, 15, 0)
			)
		).toBe("2026-09-07")
	})

	it("falls back to today when the query date is calendar-invalid", () => {
		expect(
			selectedOverviewDateFromSearch(
				{ get: () => "2026-02-31" },
				new Date(2026, 8, 7, 8, 15, 0)
			)
		).toBe("2026-09-07")
	})

	it("preserves non-default overview filters in query params", () => {
		expect(secretaryOverviewSearchParams({ date: "2026-09-08", enpUserId: "all" }).toString()).toBe(
			"date=2026-09-08"
		)
		expect(
			secretaryOverviewSearchParams({ date: "2026-09-08", enpUserId: "enp-1" }).toString()
		).toBe("date=2026-09-08&enpUserId=enp-1")
	})
})
