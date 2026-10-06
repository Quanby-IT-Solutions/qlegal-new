import { describe, expect, it } from "vitest"

import {
	dateKeyToDate,
	dateToDateKey,
	joinDateTimeLocal,
	splitDateTimeLocal,
} from "./date-time-parts"

describe("date-time-parts", () => {
	it("splits datetime-local strings", () => {
		expect(splitDateTimeLocal("2026-10-08T14:30")).toEqual({ date: "2026-10-08", time: "14:30" })
		expect(splitDateTimeLocal("2026-10-08T14:30:00")).toEqual({
			date: "2026-10-08",
			time: "14:30",
		})
	})

	it("returns empty parts for blank or invalid values", () => {
		expect(splitDateTimeLocal("")).toEqual({ date: "", time: "" })
		expect(splitDateTimeLocal(null)).toEqual({ date: "", time: "" })
		expect(splitDateTimeLocal("nope")).toEqual({ date: "", time: "" })
		expect(splitDateTimeLocal("2026-10-08")).toEqual({ date: "2026-10-08", time: "" })
	})

	it("joins only when both parts are valid", () => {
		expect(joinDateTimeLocal("2026-10-08", "09:00")).toBe("2026-10-08T09:00")
		expect(joinDateTimeLocal("2026-10-08", "")).toBe("")
		expect(joinDateTimeLocal("", "09:00")).toBe("")
	})

	it("round-trips date keys through local Date", () => {
		const date = dateKeyToDate("2026-02-28")
		expect(date).toBeInstanceOf(Date)
		expect(dateToDateKey(date!)).toBe("2026-02-28")
		expect(dateKeyToDate("")).toBeUndefined()
		expect(dateKeyToDate("2026-13-40")).toBeUndefined()
	})
})
