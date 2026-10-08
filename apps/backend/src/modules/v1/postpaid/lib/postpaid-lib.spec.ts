jest.mock("@/common/database/database.client", () => ({ db: {} }))
jest.mock("@/modules/v1/platform-modules/lib/postpaid-billing-module", () => ({
	isPostpaidBillingModuleEnabled: jest.fn(async () => true),
}))

import {
	postpaidDueAt,
	postpaidPeriodContaining,
	postpaidPeriodLabel,
	previousPostpaidPeriod,
} from "./postpaid-period"
import { resolvePostpaidActive } from "./postpaid-status"
import { postpaidChargeLabel, summarizePostpaidUsage } from "./postpaid-usage"

describe("postpaid periods (Asia/Manila)", () => {
	it("uses the Manila calendar month, not the UTC one", () => {
		// 2026-10-31T17:00Z is already Nov 1, 01:00 in Manila.
		const { periodStart, periodEnd } = postpaidPeriodContaining(new Date("2026-10-31T17:00:00Z"))
		expect(periodStart.toISOString()).toBe("2026-10-31T16:00:00.000Z")
		expect(periodEnd.toISOString()).toBe("2026-11-30T16:00:00.000Z")
	})

	it("bills the previous month on the 1st and rolls over the year", () => {
		const { periodStart, periodEnd } = previousPostpaidPeriod(new Date("2026-12-31T16:05:00Z"))
		expect(periodStart.toISOString()).toBe("2026-11-30T16:00:00.000Z")
		expect(periodEnd.toISOString()).toBe("2026-12-31T16:00:00.000Z")
		expect(postpaidPeriodLabel(periodStart)).toBe("December 2026")
	})

	it("computes the due date from the grace period", () => {
		const issued = new Date("2026-11-01T00:00:00Z")
		expect(postpaidDueAt(issued, 15).toISOString()).toBe("2026-11-16T00:00:00.000Z")
		expect(postpaidDueAt(issued, -3).toISOString()).toBe(issued.toISOString())
	})
})

describe("resolvePostpaidActive", () => {
	it("needs the module on, an ENP, and no suspension", () => {
		expect(resolvePostpaidActive({ moduleEnabled: true, isEnp: true, suspendedAt: null })).toBe(true)
		expect(resolvePostpaidActive({ moduleEnabled: false, isEnp: true, suspendedAt: null })).toBe(
			false
		)
		expect(resolvePostpaidActive({ moduleEnabled: true, isEnp: false, suspendedAt: null })).toBe(
			false
		)
		expect(
			resolvePostpaidActive({ moduleEnabled: true, isEnp: true, suspendedAt: new Date() })
		).toBe(false)
	})
})

describe("summarizePostpaidUsage", () => {
	it("drops zero rows, converts to PHP and sorts largest first", () => {
		expect(
			summarizePostpaidUsage([
				{ entryType: "session_fee", count: 2, postpaidTokens: 3 },
				{ entryType: "kyc", count: 1, postpaidTokens: 0 },
				{ entryType: "session_livekit", count: 4, postpaidTokens: 8 },
			])
		).toEqual([
			{
				entryType: "session_livekit",
				chargeLabel: "Video session",
				count: 4,
				postpaidTokens: 8,
				postpaidPhp: 400,
			},
			{
				entryType: "session_fee",
				chargeLabel: "Session fee",
				count: 2,
				postpaidTokens: 3,
				postpaidPhp: 150,
			},
		])
	})

	it("falls back to a readable label for unknown charge types", () => {
		expect(postpaidChargeLabel("some_new_charge")).toBe("Some new charge")
	})
})
