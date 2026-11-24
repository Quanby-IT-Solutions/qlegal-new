import { resolveQreditUsagePeriod } from "./qredit-usage-period"

describe("resolveQreditUsagePeriod", () => {
	it("resolves today in Asia/Manila", () => {
		// 2026-11-02 08:00 Manila = 2026-11-02 00:00 UTC
		const result = resolveQreditUsagePeriod({
			period: "today",
			now: new Date("2026-11-02T00:00:00.000Z"),
		})
		expect(result.from).toBe("2026-11-01T16:00:00.000Z")
		expect(result.to).toBe("2026-11-02T16:00:00.000Z")
	})

	it("resolves yesterday in Asia/Manila", () => {
		const result = resolveQreditUsagePeriod({
			period: "yesterday",
			now: new Date("2026-11-02T00:00:00.000Z"),
		})
		expect(result.from).toBe("2026-10-31T16:00:00.000Z")
		expect(result.to).toBe("2026-11-01T16:00:00.000Z")
	})

	it("resolves the current Manila calendar month", () => {
		const result = resolveQreditUsagePeriod({
			period: "month",
			now: new Date("2026-11-15T12:00:00.000Z"),
		})
		expect(result.from).toBe("2026-10-31T16:00:00.000Z")
		expect(result.to).toBe("2026-11-30T16:00:00.000Z")
	})

	it("resolves all-time from a fixed epoch start", () => {
		const result = resolveQreditUsagePeriod({
			period: "all",
			now: new Date("2026-11-02T00:00:00.000Z"),
		})
		expect(result.from).toBe("2020-01-01T00:00:00.000Z")
		expect(new Date(result.to).getTime()).toBeGreaterThan(new Date(result.from).getTime())
	})

	it("passes through a custom range", () => {
		const result = resolveQreditUsagePeriod({
			period: "custom",
			from: "2026-01-01T00:00:00.000Z",
			to: "2026-02-01T00:00:00.000Z",
		})
		expect(result).toEqual({
			from: "2026-01-01T00:00:00.000Z",
			to: "2026-02-01T00:00:00.000Z",
		})
	})
})
