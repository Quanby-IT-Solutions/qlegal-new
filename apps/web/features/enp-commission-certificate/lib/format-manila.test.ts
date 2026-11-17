import { describe, expect, it } from "vitest"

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
		const original = process.env.TZ
		process.env.TZ = "America/New_York"
		try {
			// Sanity: the runtime really is elsewhere now (16 Nov, evening).
			expect(new Date(ISO).getDate()).toBe(16)
			expect(formatManilaAdminDateTime(ISO)).toBe("17/11/2026, 9:41 AM")
		} finally {
			process.env.TZ = original
		}
	})

	it("shows a dash for missing or unreadable values", () => {
		expect(formatManilaAdminDateTime(null)).toBe("—")
		expect(formatManilaDateTimePht("not a date")).toBe("—")
	})
})
