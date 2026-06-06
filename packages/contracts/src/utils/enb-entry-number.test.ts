import { describe, expect, it } from "vitest"

import { formatEnbEntryNumber, parseDocumentNoFromActNumber } from "./enb-entry-number.js"

describe("formatEnbEntryNumber", () => {
	it("formats ACT-YYYY-NNN with page and date", () => {
		expect(
			formatEnbEntryNumber({
				actNumber: "ACT-2026-003",
				pageNo: "3",
				executedAt: "2026-04-06T08:00:00.000Z",
			})
		).toBe("3-003-04-2026")
	})

	it("returns canonical value when actNumber is already SC format", () => {
		expect(
			formatEnbEntryNumber({
				actNumber: "5-010-12-2025",
				pageNo: "99",
				executedAt: "2026-01-01T00:00:00.000Z",
			})
		).toBe("5-010-12-2025")
	})
})

describe("parseDocumentNoFromActNumber", () => {
	it("parses trailing sequence from ACT number", () => {
		expect(parseDocumentNoFromActNumber("ACT-2026-012")).toBe("12")
	})
})
