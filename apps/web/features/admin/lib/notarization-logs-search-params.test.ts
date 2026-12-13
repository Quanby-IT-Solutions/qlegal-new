import { describe, expect, it } from "vitest"

import { parseNotarizationLogsSearchParams } from "./notarization-logs-search-params"

describe("parseNotarizationLogsSearchParams", () => {
	it("accepts drill-in filters and maps today to the today preset", () => {
		const now = new Date("2026-03-15T12:00:00+08:00")
		expect(
			parseNotarizationLogsSearchParams(
				{
					enpUserId: "user-1",
					enpName: "Atty. Example",
					from: "2026-03-15",
					to: "2026-03-15",
					completionStatus: "completed",
				},
				now
			)
		).toEqual({
			enpUserId: "user-1",
			enpName: "Atty. Example",
			from: "2026-03-15",
			to: "2026-03-15",
			completionStatus: "completed",
			preset: "today",
		})
	})

	it("uses custom preset for yearly MTD and ignores inverted dates", () => {
		const now = new Date("2026-03-15T12:00:00+08:00")
		expect(
			parseNotarizationLogsSearchParams(
				{ from: "2026-01-01", to: "2026-03-15" },
				now
			).preset
		).toBe("custom")
		expect(
			parseNotarizationLogsSearchParams({ from: "2026-03-15", to: "2026-03-01" }, now)
		).toMatchObject({ from: undefined, to: undefined, preset: "today" })
	})
})
