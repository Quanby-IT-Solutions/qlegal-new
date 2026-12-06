import {
	periodFromMonthKey,
	postpaidDueAt,
	postpaidPeriodContaining,
	postpaidPeriodLabel,
	postpaidPeriodMonthKey,
	previousPostpaidPeriod,
} from "./postpaid-period"
import {
	computePostpaidHeadroom,
	postpaidLimitReachedMessage,
	resolvePostpaidActive,
} from "./postpaid-status"
import { postpaidChargeLabel, summarizePostpaidUsage } from "./postpaid-usage"

jest.mock("@/common/database/database.client", () => ({ db: {} }))
jest.mock("@/modules/v1/platform-modules/lib/postpaid-billing-module", () => ({
	isPostpaidBillingModuleEnabled: jest.fn(async () => true),
	loadPostpaidDefaultCreditLimitTokens: jest.fn(async () => 1000),
}))

describe("postpaid periods (Asia/Manila)", () => {
	it("uses the Manila calendar month, not the UTC one", () => {
		// 2026-10-31T17:00Z is already Nov 1, 01:00 in Manila.
		const { periodStart, periodEnd } = postpaidPeriodContaining(new Date("2026-10-31T17:00:00Z"))
		expect(periodStart.toISOString()).toBe("2026-10-31T16:00:00.000Z")
		expect(periodEnd.toISOString()).toBe("2026-11-30T16:00:00.000Z")
	})

	it("round-trips a Manila YYYY-MM key", () => {
		const period = periodFromMonthKey("2026-10")
		expect(period).not.toBeNull()
		expect(postpaidPeriodMonthKey(period!.periodStart)).toBe("2026-10")
		expect(postpaidPeriodLabel(period!.periodStart)).toBe("October 2026")
		expect(periodFromMonthKey("not-a-month")).toBeNull()
	})

	it("bills the previous month on the 1st and rolls over the year", () => {
		const { periodStart, periodEnd } = previousPostpaidPeriod(new Date("2026-12-31T16:05:00Z"))
		expect(periodStart.toISOString()).toBe("2026-11-30T16:00:00.000Z")
		expect(periodEnd.toISOString()).toBe("2026-12-31T16:00:00.000Z")
		expect(postpaidPeriodLabel(periodStart)).toBe("December 2026")
	})

	it("computes the due date as Manila midnight on the due day of the issue month", () => {
		// 2026-11-01 00:00 UTC = Nov 1 08:00 Manila → due Nov 10 00:00 Manila
		const issued = new Date("2026-11-01T00:00:00Z")
		expect(postpaidDueAt(issued, 10).toISOString()).toBe("2026-11-09T16:00:00.000Z")
		// Issued after the due day rolls to next Manila month
		const late = new Date("2026-11-15T00:00:00Z")
		expect(postpaidDueAt(late, 10).toISOString()).toBe("2026-12-09T16:00:00.000Z")
		// Clamp out-of-range days to 1–28
		expect(postpaidDueAt(issued, 0).toISOString()).toBe("2026-10-31T16:00:00.000Z")
		expect(postpaidDueAt(issued, 99).toISOString()).toBe("2026-11-27T16:00:00.000Z")
	})
})

describe("resolvePostpaidActive", () => {
	it("needs the module on, an ENP, and no suspension", () => {
		expect(resolvePostpaidActive({ moduleEnabled: true, isEnp: true, suspendedAt: null })).toBe(
			true
		)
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

describe("computePostpaidHeadroom", () => {
	it("counts unbilled usage and unpaid statements against the limit", () => {
		expect(
			computePostpaidHeadroom({ limit: 1000, unbilled: 150, outstandingStatementTokens: 300 })
		).toEqual({
			creditLimitTokens: 1000,
			outstandingTokens: 450,
			remainingTokens: 550,
			nearLimit: false,
			atLimit: false,
		})
	})

	it("flags near-limit at 80% and at-limit when nothing is left", () => {
		expect(
			computePostpaidHeadroom({ limit: 100, unbilled: 80, outstandingStatementTokens: 0 })
		).toMatchObject({ remainingTokens: 20, nearLimit: true, atLimit: false })
		expect(
			computePostpaidHeadroom({ limit: 100, unbilled: 79, outstandingStatementTokens: 0 })
		).toMatchObject({ nearLimit: false })
		expect(
			computePostpaidHeadroom({ limit: 100, unbilled: 70, outstandingStatementTokens: 60 })
		).toMatchObject({ outstandingTokens: 130, remainingTokens: 0, nearLimit: true, atLimit: true })
	})

	it("treats a zero limit as fully used", () => {
		expect(
			computePostpaidHeadroom({ limit: 0, unbilled: 0, outstandingStatementTokens: 0 })
		).toMatchObject({ remainingTokens: 0, nearLimit: true, atLimit: true })
	})

	it("names the limit and what is left in the blocked-spend message", () => {
		expect(postpaidLimitReachedMessage({ creditLimitTokens: 1000, remainingTokens: 1 })).toContain(
			"postpaid limit of 1000 Qredits (1 Qredit left)"
		)
	})
})

describe("summarizePostpaidUsage", () => {
	it("drops zero rows, converts to PHP and sorts largest first", () => {
		expect(
			summarizePostpaidUsage([
				{ entryType: "session_fee", count: 2, postpaidTokens: 3, coveredByBalanceTokens: 0 },
				{ entryType: "kyc", count: 1, postpaidTokens: 0, coveredByBalanceTokens: 0 },
				{ entryType: "session_livekit", count: 4, postpaidTokens: 8, coveredByBalanceTokens: 0 },
			])
		).toEqual([
			{
				entryType: "session_livekit",
				chargeLabel: "Video session",
				count: 4,
				postpaidTokens: 8,
				postpaidPhp: 400,
				coveredByBalanceTokens: 0,
			},
			{
				entryType: "session_fee",
				chargeLabel: "Session fee",
				count: 2,
				postpaidTokens: 3,
				postpaidPhp: 150,
				coveredByBalanceTokens: 0,
			},
		])
	})

	it("keeps free-cover-only rows and sorts by total consumed", () => {
		expect(
			summarizePostpaidUsage([
				{ entryType: "session_fee", count: 5, postpaidTokens: 0, coveredByBalanceTokens: 10 },
				{ entryType: "session_livekit", count: 1, postpaidTokens: 2, coveredByBalanceTokens: 0 },
			])
		).toEqual([
			{
				entryType: "session_fee",
				chargeLabel: "Session fee",
				count: 5,
				postpaidTokens: 0,
				postpaidPhp: 0,
				coveredByBalanceTokens: 10,
			},
			{
				entryType: "session_livekit",
				chargeLabel: "Video session",
				count: 1,
				postpaidTokens: 2,
				postpaidPhp: 100,
				coveredByBalanceTokens: 0,
			},
		])
	})

	it("falls back to a readable label for unknown charge types", () => {
		expect(postpaidChargeLabel("some_new_charge")).toBe("Some new charge")
	})
})
