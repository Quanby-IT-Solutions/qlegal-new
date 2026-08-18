import { describe, expect, it } from "vitest"

import { BookingQuoteLineItemSchema } from "./appointments.schema.js"
import { EDST_AMOUNT_PHP, EDST_COUNT_MAX, normalizeEdstCount } from "./edst.schema.js"

describe("normalizeEdstCount", () => {
	it("clamps invalid values to 0", () => {
		expect(normalizeEdstCount(undefined)).toBe(0)
		expect(normalizeEdstCount(Number.NaN)).toBe(0)
		expect(normalizeEdstCount(-3)).toBe(0)
	})

	it("caps at the max stamp count", () => {
		expect(normalizeEdstCount(EDST_COUNT_MAX + 4)).toBe(EDST_COUNT_MAX)
	})
})

describe("BookingQuoteLineItemSchema edstCount", () => {
	it("defaults omitted stamp count to 0", () => {
		const result = BookingQuoteLineItemSchema.parse({
			fileObjectId: "file-1",
			notarizationType: "acknowledgment",
			feePhp: 1500,
		})
		expect(result.edstCount).toBe(0)
	})

	it("accepts an ENP-chosen stamp count", () => {
		const result = BookingQuoteLineItemSchema.parse({
			fileObjectId: "file-1",
			notarizationType: "acknowledgment",
			feePhp: 1500,
			edstCount: 2,
		})
		expect(result.edstCount).toBe(2)
		expect(result.edstCount * EDST_AMOUNT_PHP).toBe(60)
	})
})
