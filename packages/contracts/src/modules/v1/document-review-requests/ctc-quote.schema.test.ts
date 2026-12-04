import { describe, expect, it } from "vitest"

import {
	CTC_EDST_REQUIRED_MESSAGE,
	ctcQuoteBreakdown,
	ctcQuoteTotalPhp,
	SendCtcReviewQuoteSchema,
} from "./ctc-decision.schema.js"

const EDST = { edstCount: 1, edstStamps: [{ amountPhp: 30, atcCode: "DS114" }] }

describe("RON-192: SendCtcReviewQuoteSchema", () => {
	it("accepts a CTC quote with the fee and eDST only: no signers, schedule, or session duration", () => {
		const parsed = SendCtcReviewQuoteSchema.safeParse({ id: "rev_ctc", feePhp: 300, ...EDST })

		expect(parsed.success).toBe(true)
		expect(parsed.data).toEqual({ id: "rev_ctc", feePhp: 300, ...EDST })
	})

	it("drops booking session fields instead of requiring or validating them", () => {
		const parsed = SendCtcReviewQuoteSchema.safeParse({
			id: "rev_ctc",
			feePhp: 300,
			...EDST,
			sessionSignerSlots: "not-an-array",
			sessionSignerRoles: 42,
			scheduledAt: "not-a-date",
			durationMinutes: -5,
		})

		expect(parsed.success).toBe(true)
		expect(parsed.data).toEqual({ id: "rev_ctc", feePhp: 300, ...EDST })
	})

	it("still requires a fee above ₱0", () => {
		expect(SendCtcReviewQuoteSchema.safeParse({ id: "rev_ctc", feePhp: 0, ...EDST }).success).toBe(
			false
		)
	})
})

describe("RON-223: CTC quote requires eDST", () => {
	it("rejects a quote with no eDST at all", () => {
		expect(SendCtcReviewQuoteSchema.safeParse({ id: "rev_ctc", feePhp: 300 }).success).toBe(false)
	})

	it("rejects zero stamps", () => {
		const parsed = SendCtcReviewQuoteSchema.safeParse({
			id: "rev_ctc",
			feePhp: 300,
			edstCount: 0,
			edstStamps: [{ amountPhp: 30, atcCode: "DS114" }],
		})
		expect(parsed.success).toBe(false)
		expect(parsed.error?.issues.map(issue => issue.message)).toContain(CTC_EDST_REQUIRED_MESSAGE)
	})

	it("rejects a missing, zero, or blank amount / ATC", () => {
		for (const edstStamps of [
			[],
			[{ amountPhp: 0, atcCode: "DS114" }],
			[{ amountPhp: 30, atcCode: "" }],
			[{ atcCode: "DS114" }],
		]) {
			expect(
				SendCtcReviewQuoteSchema.safeParse({ id: "rev_ctc", feePhp: 300, edstCount: 1, edstStamps })
					.success
			).toBe(false)
		}
	})

	it("totals the notarial fee plus eDST (per-stamp amount × stamps)", () => {
		expect(
			ctcQuoteTotalPhp({
				feePhp: 300,
				edstCount: 2,
				edstStamps: [{ amountPhp: 30, atcCode: "DS114" }],
			})
		).toBe(360)
	})

	it("splits a stored CTC file fee into notarial fee and eDST; old CTCs have no eDST", () => {
		expect(ctcQuoteBreakdown({ feePhp: 360, edstCount: 2, edstAmountPhp: 60 })).toEqual({
			notarialFeePhp: 300,
			edstAmountPhp: 60,
			totalPhp: 360,
		})
		expect(ctcQuoteBreakdown({ feePhp: 300, edstCount: 0, edstAmountPhp: null })).toEqual({
			notarialFeePhp: 300,
			edstAmountPhp: 0,
			totalPhp: 300,
		})
	})
})
