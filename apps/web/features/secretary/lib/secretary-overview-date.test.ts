import { describe, expect, it, vi } from "vitest"

import {
	addDaysToYmd,
	secretaryOverviewSearchParams,
	selectedOverviewDateFromSearch,
	todayYmd,
} from "./secretary-overview-date"

describe("secretary overview date helpers", () => {
	it("formats today's date as YYYY-MM-DD in local time", () => {
		expect(todayYmd(new Date("2026-09-07T08:15:00+08:00"))).toBe("2026-09-07")
	})

	it("adds days to a YYYY-MM-DD value", () => {
		expect(addDaysToYmd("2026-09-07", 1)).toBe("2026-09-08")
		expect(addDaysToYmd("2026-09-07", -1)).toBe("2026-09-06")
	})

	it("rejects calendar-invalid values when adding days", () => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date("2026-09-07T08:15:00+08:00"))
		try {
			expect(addDaysToYmd("2026-02-31", 1)).toBe("2026-09-07")
		} finally {
			vi.useRealTimers()
		}
	})

	it("falls back to today when the query date is missing or invalid", () => {
		expect(
			selectedOverviewDateFromSearch(
				{ get: () => null },
				new Date("2026-09-07T08:15:00+08:00")
			)
		).toBe("2026-09-07")
		expect(
			selectedOverviewDateFromSearch(
				{ get: () => "not-a-date" },
				new Date("2026-09-07T08:15:00+08:00")
			)
		).toBe("2026-09-07")
	})

	it("falls back to today when the query date is calendar-invalid", () => {
		expect(
			selectedOverviewDateFromSearch(
				{ get: () => "2026-02-31" },
				new Date("2026-09-07T08:15:00+08:00")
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
