import { describe, expect, it } from "vitest"

import { enpPerformanceLogsHref } from "./enp-performance-logs-href"

describe("enpPerformanceLogsHref", () => {
	it("filters logs to the ENP, range, and completed acts", () => {
		const href = enpPerformanceLogsHref({
			enpUserId: "user-1",
			from: "2026-03-01",
			to: "2026-03-15",
			enpName: "Atty. Example",
		})
		expect(href.startsWith("/admin/notarization-logs?")).toBe(true)
		const params = new URLSearchParams(href.split("?")[1])
		expect(params.get("enpUserId")).toBe("user-1")
		expect(params.get("from")).toBe("2026-03-01")
		expect(params.get("to")).toBe("2026-03-15")
		expect(params.get("completionStatus")).toBe("completed")
		expect(params.get("enpName")).toBe("Atty. Example")
	})

	it("encodes user ids and omits a blank name", () => {
		const href = enpPerformanceLogsHref({
			enpUserId: "user/1",
			from: "2026-01-01",
			to: "2026-01-01",
			enpName: "  ",
		})
		const params = new URLSearchParams(href.split("?")[1])
		expect(params.get("enpUserId")).toBe("user/1")
		expect(params.has("enpName")).toBe(false)
	})
})
