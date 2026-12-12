import { describe, expect, it, vi } from "vitest"

import {
	formatManilaAdminDate,
	formatManilaAdminDateTime,
	formatManilaDateTimePht,
	formatManilaDay,
} from "./format-manila"

// 2026-11-17T01:41:00Z is 9:41 AM in Manila (UTC+8), and still 16 Nov in New York.
const ISO = "2026-11-17T01:41:00.000Z"

describe("commission-certificate times are Philippine time (Ken answer 4)", () => {
	it("formats admin cells in Asia/Manila", () => {
		expect(formatManilaAdminDateTime(ISO)).toBe("17/11/2026, 9:41 AM")
		expect(formatManilaAdminDate(ISO)).toBe("17/11/2026")
	})

	it("labels ENP-facing and NPN-panel times (PHT)", () => {
		expect(formatManilaDateTimePht(ISO)).toBe("17 Nov 2026, 9:41 AM (PHT)")
		expect(formatManilaDay(ISO)).toBe("17 Nov 2026")
	})

	it("crosses midnight correctly: late UTC evening is the next Manila day", () => {
		expect(formatManilaAdminDateTime("2026-11-16T17:30:00.000Z")).toBe("17/11/2026, 1:30 AM")
	})

	it("does not depend on the runtime's own time zone", () => {
		// Changing process.env.TZ at runtime is ignored on Windows (and was the PC-dependent
		// part of this test), so simulate a New York runtime deterministically: every
		// Intl.DateTimeFormat without an explicit zone now defaults to America/New_York.
		const RealDateTimeFormat = Intl.DateTimeFormat
		const spy = vi.spyOn(Intl, "DateTimeFormat").mockImplementation(function (
			locales?: string | string[],
			options?: Intl.DateTimeFormatOptions
		) {
			return new RealDateTimeFormat(locales, { timeZone: "America/New_York", ...options })
		} as unknown as typeof Intl.DateTimeFormat)
		try {
			// Sanity: the simulated runtime really is elsewhere (16 Nov, evening).
			expect(new Intl.DateTimeFormat("en-US", { day: "numeric" }).format(new Date(ISO))).toBe(
				"16"
			)
			expect(formatManilaAdminDateTime(ISO)).toBe("17/11/2026, 9:41 AM")
			expect(formatManilaDay(ISO)).toBe("17 Nov 2026")
		} finally {
			spy.mockRestore()
		}
	})

	it("shows a dash for missing or unreadable values", () => {
		expect(formatManilaAdminDateTime(null)).toBe("—")
		expect(formatManilaDateTimePht("not a date")).toBe("—")
	})
})
