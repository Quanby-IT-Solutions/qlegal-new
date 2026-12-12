import { describe, expect, it } from "vitest"

import { manilaNowDateTimeLocal } from "@/core/lib/manila-date-bounds"
import { paidAtIso } from "@/features/edst/lib/edst-receipt-draft"

import { dateTimeLocalToPaidAtParts, paidAtPartsToDateTimeLocal } from "./edst-paid-at-datetime"

describe("edst paid-at datetime-local conversion", () => {
	it("round-trips date and time parts and keeps the existing PHT payload format", () => {
		const parts = { date: "2026-12-05", time: "16:23" }
		expect(paidAtPartsToDateTimeLocal(parts)).toBe("2026-12-05T16:23")
		expect(dateTimeLocalToPaidAtParts("2026-12-05T16:23")).toEqual(parts)
		expect(dateTimeLocalToPaidAtParts("2026-12-05T16:23:00")).toEqual(parts)
		expect(paidAtIso(parts)).toBe("2026-12-05T16:23:00+08:00")
	})

	it("returns empty or null for incomplete values", () => {
		expect(paidAtPartsToDateTimeLocal({ date: "", time: "" })).toBe("")
		expect(paidAtPartsToDateTimeLocal({ date: "2026-12-05", time: "" })).toBe("")
		expect(dateTimeLocalToPaidAtParts("")).toBeNull()
		expect(dateTimeLocalToPaidAtParts("2026-12-05")).toBeNull()
	})

	it("uses a max of the current Manila minute for the native input", () => {
		const now = new Date("2026-12-06T08:45:30.000Z")
		expect(manilaNowDateTimeLocal(now)).toBe("2026-12-06T16:45")
	})
})
