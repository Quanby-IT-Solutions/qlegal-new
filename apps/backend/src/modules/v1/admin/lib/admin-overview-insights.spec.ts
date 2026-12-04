import { fillMonthlySeries, leaderName, manilaMonthWindow } from "./admin-overview-insights"

jest.mock("@/common/database/database.client", () => ({ db: {} }))

describe("manilaMonthWindow", () => {
	it("returns the last 12 Manila months, oldest first", () => {
		const window = manilaMonthWindow(new Date("2026-11-27T07:00:00.000Z"))
		expect(window.keys).toHaveLength(12)
		expect(window.keys[0]).toBe("2025-12")
		expect(window.thisMonth).toBe("2026-11")
		expect(window.lastMonth).toBe("2026-10")
		expect(window.startDate).toBe("2025-12-01")
	})

	it("uses the Manila calendar month, not UTC, around midnight", () => {
		// 2026-11-30 17:00 UTC is already 2026-12-01 01:00 in Manila.
		const window = manilaMonthWindow(new Date("2026-11-30T17:00:00.000Z"), 3)
		expect(window.keys).toEqual(["2026-10", "2026-11", "2026-12"])
	})

	it("crosses the year boundary", () => {
		const window = manilaMonthWindow(new Date("2027-01-15T00:00:00.000Z"), 3)
		expect(window.keys).toEqual(["2026-11", "2026-12", "2027-01"])
		expect(window.lastMonth).toBe("2026-12")
	})
})

describe("fillMonthlySeries", () => {
	it("zero-fills missing months and drops points outside the window", () => {
		const series = fillMonthlySeries(["2026-09", "2026-10", "2026-11"], {
			notarizations: [
				{ month: "2026-10", value: 4 },
				{ month: "2025-01", value: 99 },
			],
			revenuePhp: [{ month: "2026-11", value: 1500 }],
		})
		expect(series).toEqual([
			{ month: "2026-09", notarizations: 0, consultations: 0, revenuePhp: 0, newUsers: 0 },
			{ month: "2026-10", notarizations: 4, consultations: 0, revenuePhp: 0, newUsers: 0 },
			{ month: "2026-11", notarizations: 0, consultations: 0, revenuePhp: 1500, newUsers: 0 },
		])
	})
})

describe("leaderName", () => {
	it("prefers the practice-profile name, then the account name", () => {
		expect(leaderName("Atty. Juan Dela Cruz", "juan")).toBe("Atty. Juan Dela Cruz")
		expect(leaderName("  ", "Maria Santos")).toBe("Maria Santos")
		expect(leaderName(null, "")).toBe("Unnamed professional")
	})
})
