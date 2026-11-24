import { TOKEN_PHP_PER_TOKEN } from "@/modules/v1/tokens/lib/token-purchase"

import {
	computePostpaidStatementAmounts,
	isLegacyNetOnlyPostpaidStatement,
	POSTPAID_VAT_BPS,
	priorPeriodCarryoverPhp,
	priorPeriodCarryoverView,
	withPriorPeriodCarryover,
} from "./postpaid-amount"

describe("computePostpaidStatementAmounts", () => {
	it("returns zeros for empty usage", () => {
		expect(computePostpaidStatementAmounts(0)).toEqual({
			subtotalPhp: 0,
			vatPhp: 0,
			amountPhp: 0,
		})
		expect(computePostpaidStatementAmounts(-3)).toEqual({
			subtotalPhp: 0,
			vatPhp: 0,
			amountPhp: 0,
		})
	})

	it("adds 12% VAT on top of the Qredit subtotal", () => {
		const subtotal = 2 * TOKEN_PHP_PER_TOKEN
		expect(computePostpaidStatementAmounts(2)).toEqual({
			subtotalPhp: subtotal,
			vatPhp: Math.round((subtotal * POSTPAID_VAT_BPS) / 10_000),
			amountPhp: subtotal + Math.round((subtotal * POSTPAID_VAT_BPS) / 10_000),
		})
		expect(computePostpaidStatementAmounts(2)).toEqual({
			subtotalPhp: 100,
			vatPhp: 12,
			amountPhp: 112,
		})
	})

	it("rounds VAT the same way as meeting fees", () => {
		// 1 Qredit = ₱50 → VAT ₱6
		expect(computePostpaidStatementAmounts(1)).toEqual({
			subtotalPhp: 50,
			vatPhp: 6,
			amountPhp: 56,
		})
	})
})

describe("withPriorPeriodCarryover", () => {
	it("adds stamped carryover pesos onto the usage total", () => {
		expect(
			withPriorPeriodCarryover(computePostpaidStatementAmounts(2), {
				priorPeriodCarryover: { amountPhp: 202 },
			})
		).toEqual({
			subtotalPhp: 100,
			vatPhp: 12,
			amountPhp: 314,
		})
	})

	it("ignores missing or invalid carryover metadata", () => {
		expect(priorPeriodCarryoverPhp(null)).toBe(0)
		expect(priorPeriodCarryoverPhp({ priorPeriodCarryover: { amountPhp: -9 } })).toBe(0)
		expect(withPriorPeriodCarryover(computePostpaidStatementAmounts(1), null)).toEqual({
			subtotalPhp: 50,
			vatPhp: 6,
			amountPhp: 56,
		})
	})

	it("shapes carryover metadata for the usage view", () => {
		expect(
			priorPeriodCarryoverView({
				priorPeriodCarryover: {
					amountPhp: 202,
					note: "Unpaid remainder (VAT shortfall) from October after ₱2,150 bank payment",
					period: "2026-10",
					fromStatementId: "stmt-oct",
					bankReferenceNo: "PC-NDBMOB-20261101-46832928",
				},
			})
		).toEqual({
			amountPhp: 202,
			note: "Unpaid remainder (VAT shortfall) from October after ₱2,150 bank payment",
			period: "2026-10",
			fromStatementId: "stmt-oct",
			bankReferenceNo: "PC-NDBMOB-20261101-46832928",
		})
		expect(priorPeriodCarryoverView(null)).toBeNull()
	})
})

describe("isLegacyNetOnlyPostpaidStatement", () => {
	it("detects open net-only rows that still need VAT", () => {
		expect(
			isLegacyNetOnlyPostpaidStatement({
				status: "issued",
				usageTokens: 2,
				subtotalPhp: 100,
				vatPhp: 0,
				amountPhp: 100,
			})
		).toBe(true)
		expect(
			isLegacyNetOnlyPostpaidStatement({
				status: "overdue",
				usageTokens: 2,
				subtotalPhp: 100,
				vatPhp: 0,
				amountPhp: 100,
			})
		).toBe(true)
	})

	it("detects incomplete backfill where subtotal/vat stayed at 0", () => {
		// 45 Qredits × ₱50 = ₱2,250 net; columns never filled → invoice showed VAT ₱0
		expect(
			isLegacyNetOnlyPostpaidStatement({
				status: "issued",
				usageTokens: 45,
				subtotalPhp: 0,
				vatPhp: 0,
				amountPhp: 2250,
			})
		).toBe(true)
		expect(
			isLegacyNetOnlyPostpaidStatement({
				status: "pending_issue",
				usageTokens: 2,
				subtotalPhp: 0,
				vatPhp: 0,
				amountPhp: 100,
			})
		).toBe(true)
	})

	it("leaves settled or already-VAT rows alone", () => {
		expect(
			isLegacyNetOnlyPostpaidStatement({
				status: "settled",
				usageTokens: 2,
				subtotalPhp: 100,
				vatPhp: 0,
				amountPhp: 100,
			})
		).toBe(false)
		expect(
			isLegacyNetOnlyPostpaidStatement({
				status: "issued",
				usageTokens: 2,
				subtotalPhp: 100,
				vatPhp: 12,
				amountPhp: 112,
			})
		).toBe(false)
		expect(
			isLegacyNetOnlyPostpaidStatement({
				status: "issued",
				usageTokens: 45,
				subtotalPhp: 2250,
				vatPhp: 270,
				amountPhp: 2520,
			})
		).toBe(false)
	})
})
