import { describe, expect, it } from "vitest"

import {
	BookingQuoteLineItemSchema,
	persistedNotarialQuoteFeeRemarks,
} from "./appointments.schema.js"

describe("persistedNotarialQuoteFeeRemarks", () => {
	it("ignores remarks on a charged notarization line and keeps a trimmed ₱0 remark", () => {
		expect(
			persistedNotarialQuoteFeeRemarks({
				feePhp: 100,
				feeRemarks: "  Collected at the office  ",
				isConsultation: false,
			})
		).toBeNull()
		expect(
			persistedNotarialQuoteFeeRemarks({
				feePhp: 0,
				feeRemarks: "  Pro bono or legal aid  ",
				isConsultation: false,
			})
		).toBe("Pro bono or legal aid")
		expect(
			persistedNotarialQuoteFeeRemarks({
				feePhp: 0,
				feeRemarks: "   ",
				isConsultation: false,
			})
		).toBeNull()
	})

	it("keeps consultation remarks whether the fee is charged or ₱0", () => {
		expect(
			persistedNotarialQuoteFeeRemarks({
				feePhp: 500,
				feeRemarks: "Consultation note",
				isConsultation: true,
			})
		).toBe("Consultation note")
		expect(
			persistedNotarialQuoteFeeRemarks({
				feePhp: 0,
				feeRemarks: "",
				isConsultation: true,
			})
		).toBeNull()
	})

	it("still accepts a charged quote line that includes remarks", () => {
		const result = BookingQuoteLineItemSchema.parse({
			fileObjectId: "file-1",
			notarizationType: "oath_affirmation",
			feePhp: 100,
			feeRemarks: "Collected at the office",
		})
		expect(result.feeRemarks).toBe("Collected at the office")
		expect(result.feePhp).toBe(100)
	})
})
