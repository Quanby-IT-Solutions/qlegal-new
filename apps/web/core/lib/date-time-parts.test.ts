import { describe, expect, it } from "vitest"

import {
	dateKeyToDate,
	dateToDateKey,
	formatTime12Text,
	joinDateTimeLocal,
	normalizeTime12Text,
	parseTime12Text,
	joinTime12,
	splitDateTimeLocal,
	splitTime12,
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

	it("splits HH:mm into 12-hour parts", () => {
		expect(splitTime12("00:30")).toEqual({ hour: "12", minute: "30", meridiem: "AM" })
		expect(splitTime12("12:00")).toEqual({ hour: "12", minute: "00", meridiem: "PM" })
		expect(splitTime12("14:05")).toEqual({ hour: "2", minute: "05", meridiem: "PM" })
		expect(splitTime12("")).toEqual({ hour: "", minute: "", meridiem: "AM" })
		expect(splitTime12("", "PM")).toEqual({ hour: "", minute: "", meridiem: "PM" })
	})

	it("joins 12-hour parts only when hour and minute are set", () => {
		expect(joinTime12({ hour: "12", minute: "30", meridiem: "AM" })).toBe("00:30")
		expect(joinTime12({ hour: "12", minute: "00", meridiem: "PM" })).toBe("12:00")
		expect(joinTime12({ hour: "9", minute: "15", meridiem: "PM" })).toBe("21:15")
		expect(joinTime12({ hour: "9", minute: "", meridiem: "AM" })).toBe("")
	})

	it("masks, normalizes, and parses typed 12-hour times", () => {
		expect(formatTime12Text("0330")).toBe("03:30")
		expect(formatTime12Text("3:30pm")).toBe("03:30")
		expect(formatTime12Text("330")).toBe("03:30")
		expect(formatTime12Text("12345")).toBe("12:34")
		expect(formatTime12Text("130")).toBe("01:30")
		expect(formatTime12Text("19")).toBe("1")
		expect(formatTime12Text("00")).toBe("0")
		expect(formatTime12Text("1299")).toBe("12")
		expect(formatTime12Text("0369")).toBe("03")
		expect(formatTime12Text("12:7")).toBe("12:")
		expect(formatTime12Text("1:")).toBe("01:")
		expect(normalizeTime12Text("3")).toBe("03:00")
		expect(normalizeTime12Text("03:3")).toBe("03:30")
		expect(normalizeTime12Text("0")).toBe("")
		expect(parseTime12Text("03:30")).toEqual({ hour: "3", minute: "30" })
		expect(parseTime12Text("13:00")).toBeNull()
		expect(parseTime12Text("00:30")).toBeNull()
		expect(parseTime12Text("03:3")).toBeNull()
	})

	it("round-trips date keys through local Date", () => {
		const date = dateKeyToDate("2026-02-28")
		expect(date).toBeInstanceOf(Date)
		expect(dateToDateKey(date!)).toBe("2026-02-28")
		expect(dateKeyToDate("")).toBeUndefined()
		expect(dateKeyToDate("2026-13-40")).toBeUndefined()
	})
})
