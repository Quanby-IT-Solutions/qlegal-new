import { describe, expect, it } from "vitest"

import { SendCtcReviewQuoteSchema } from "./ctc-decision.schema.js"

describe("RON-192: SendCtcReviewQuoteSchema", () => {
	it("accepts a CTC quote with only the fee: no signers, schedule, or session duration", () => {
		const parsed = SendCtcReviewQuoteSchema.safeParse({ id: "rev_ctc", feePhp: 300 })

		expect(parsed.success).toBe(true)
		expect(parsed.data).toEqual({ id: "rev_ctc", feePhp: 300 })
	})

	it("drops booking session fields instead of requiring or validating them", () => {
		const parsed = SendCtcReviewQuoteSchema.safeParse({
			id: "rev_ctc",
			feePhp: 300,
			sessionSignerSlots: "not-an-array",
			sessionSignerRoles: 42,
			scheduledAt: "not-a-date",
			durationMinutes: -5,
		})

		expect(parsed.success).toBe(true)
		expect(parsed.data).toEqual({ id: "rev_ctc", feePhp: 300 })
	})

	it("takes no eDST: a CTC is eDST exempt, so eDST fields are dropped, not validated (RON-234)", () => {
		const parsed = SendCtcReviewQuoteSchema.safeParse({
			id: "rev_ctc",
			feePhp: 300,
			edstCount: 2,
			edstStamps: [{ amountPhp: 30, atcCode: "DS114" }],
		})

		expect(parsed.success).toBe(true)
		expect(parsed.data).toEqual({ id: "rev_ctc", feePhp: 300 })
	})

	it("still requires a fee above ₱0", () => {
		expect(SendCtcReviewQuoteSchema.safeParse({ id: "rev_ctc", feePhp: 0 }).success).toBe(false)
	})
})
