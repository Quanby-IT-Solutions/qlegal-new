import { describe, expect, it } from "vitest"

import {
	BookingQuoteLineItemSchema,
	FEE_OTHER_REMARKS_REQUIRED_MESSAGE,
	FEE_REASON_REQUIRED_MESSAGE,
	NOTARIAL_FEE_RENOTARIZATION_REASON,
	notarialFeeReasonDisplay,
	parseStoredNotarialFeeRemarks,
	persistedNotarialQuoteFeeRemarks,
	validateNotarialFeeRemarks,
} from "./appointments.schema.js"

describe("persistedNotarialQuoteFeeRemarks", () => {
	it("keeps a trimmed remark on both charged and ₱0 notarization lines", () => {
		expect(
			persistedNotarialQuoteFeeRemarks({
				feePhp: 100,
				feeRemarks: "  Collected at the office  ",
				isConsultation: false,
			})
		).toBe("Collected at the office")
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

	it("requires a rate or reason on charged and ₱0 notarization lines", () => {
		const missing = BookingQuoteLineItemSchema.safeParse({
			fileObjectId: "file-1",
			notarizationType: "oath_affirmation",
			feePhp: 100,
		})
		expect(missing.success).toBe(false)
		if (!missing.success) {
			expect(
				missing.error.issues.some(issue => issue.message === FEE_REASON_REQUIRED_MESSAGE)
			).toBe(true)
		}
		const bareOther = BookingQuoteLineItemSchema.safeParse({
			fileObjectId: "file-1",
			notarizationType: "oath_affirmation",
			feePhp: 0,
			feeRemarks: "Other",
		})
		expect(bareOther.success).toBe(false)
		if (!bareOther.success) {
			expect(
				bareOther.error.issues.some(issue => issue.message === FEE_OTHER_REMARKS_REQUIRED_MESSAGE)
			).toBe(true)
		}
		expect(
			BookingQuoteLineItemSchema.parse({
				fileObjectId: "file-1",
				notarizationType: "oath_affirmation",
				feePhp: 100,
				feeRemarks: "Standard Rate",
			}).feeRemarks
		).toBe("Standard Rate")
	})

	it("validates Other remarks and displays the renamed Re-notarization label", () => {
		expect(validateNotarialFeeRemarks({ feeRemarks: "" })).toBe(FEE_REASON_REQUIRED_MESSAGE)
		expect(validateNotarialFeeRemarks({ feeRemarks: "Other" })).toBe(
			FEE_OTHER_REMARKS_REQUIRED_MESSAGE
		)
		expect(validateNotarialFeeRemarks({ feeRemarks: "Standard Rate" })).toBeNull()
		expect(validateNotarialFeeRemarks({ feeRemarks: "", isConsultation: true })).toBeNull()
		expect(notarialFeeReasonDisplay(NOTARIAL_FEE_RENOTARIZATION_REASON)).toBe("Re-notarization")
		expect(notarialFeeReasonDisplay("Re-notarization after the notary's own error")).toBe(
			"Re-notarization"
		)
		expect(notarialFeeReasonDisplay("Discounted Rate")).toBe("Discounted Rate")
		expect(notarialFeeReasonDisplay("Staff family courtesy")).toBe("Staff family courtesy")
		expect(parseStoredNotarialFeeRemarks(NOTARIAL_FEE_RENOTARIZATION_REASON)).toEqual({
			reason: NOTARIAL_FEE_RENOTARIZATION_REASON,
			remarks: "",
		})
		expect(parseStoredNotarialFeeRemarks("Explain the courtesy discount")).toEqual({
			reason: "Other",
			remarks: "Explain the courtesy discount",
		})
		expect(parseStoredNotarialFeeRemarks("Other")).toEqual({ reason: "Other", remarks: "" })
		expect(
			persistedNotarialQuoteFeeRemarks({
				feePhp: 200,
				feeRemarks: "Other",
				isConsultation: false,
			})
		).toBeNull()
	})
})
