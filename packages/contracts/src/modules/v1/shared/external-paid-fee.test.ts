import { describe, expect, it } from "vitest"

import {
	FEE_REMARKS_REQUIRED_MESSAGE,
	SendBookingQuoteSchema,
	UpdateMeetingDocumentFeeInputSchema,
} from "../appointments/appointments.schema.js"
import { SendDocumentReviewQuoteSchema } from "../document-review-requests/document-review-requests.schema.js"
import {
	EXTERNAL_PAID_FEE_NOT_ALLOWED_MESSAGE,
	EXTERNAL_PAID_FEE_REQUIRED_MESSAGE,
	resolveConsultationPlatformFeePhp,
	resolveQuoteExternalPaidFeePhp,
	WAIVED_FEE_OUTSIDE_AMOUNT_MESSAGE,
	WAIVED_FEE_PLATFORM_BALANCE_MESSAGE,
} from "./external-paid-fee.js"

const SECRETARY = { secretaryName: "Ana Reyes", secretaryPhone: "09170000000" }
const PAID_LINE = {
	fileObjectId: "file-1",
	notarizationType: "acknowledgment" as const,
	feePhp: 1500,
	edstCount: 1,
	edstAmountPhp: 30,
	edstAtcCode: "DS200",
}
const ZERO_LINE = { ...PAID_LINE, feePhp: 0, feeRemarks: "Paid outside the platform" }
const REVIEW_FLAGS = { documentTypeConfirmed: true, signingStatusConfirmed: true }

function messages(result: { success: boolean; error?: { issues: { message: string }[] } }) {
	return result.error?.issues.map(issue => issue.message) ?? []
}

describe("UpdateMeetingDocumentFeeInputSchema", () => {
	it("rejects a ₱0 session fee without remarks", () => {
		const missing = UpdateMeetingDocumentFeeInputSchema.safeParse({
			id: "apt-1",
			fileObjectId: "file-1",
			feePhp: 0,
		})
		expect(missing.success).toBe(false)
		expect(messages(missing)).toContain(FEE_REMARKS_REQUIRED_MESSAGE)

		const present = UpdateMeetingDocumentFeeInputSchema.safeParse({
			id: "apt-1",
			fileObjectId: "file-1",
			feePhp: 0,
			feeRemarks: "Pro bono or legal aid",
		})
		expect(present.success).toBe(true)
	})
})

describe("resolveQuoteExternalPaidFeePhp", () => {
	it("requires a positive external fee when the platform total is ₱0", () => {
		expect(() =>
			resolveQuoteExternalPaidFeePhp({ platformTotalPhp: 0, externalPaidFeePhp: undefined })
		).toThrow(EXTERNAL_PAID_FEE_REQUIRED_MESSAGE)
		expect(resolveQuoteExternalPaidFeePhp({ platformTotalPhp: 0, externalPaidFeePhp: 1500 })).toBe(
			1500
		)
	})

	it("returns null for a retainer-backed billing arrangement without an outside amount", () => {
		expect(
			resolveQuoteExternalPaidFeePhp({
				platformTotalPhp: 0,
				paymentChannel: "billing_arrangement",
			})
		).toBeNull()
	})

	it("returns null for retainer billing with document fees when no outside amount is sent", () => {
		expect(
			resolveQuoteExternalPaidFeePhp({
				platformTotalPhp: 1500,
				paymentChannel: "billing_arrangement",
			})
		).toBeNull()
	})

	it("uses the outside amount for a one-transaction billing quote", () => {
		expect(
			resolveQuoteExternalPaidFeePhp({
				platformTotalPhp: 1500,
				paymentChannel: "billing_arrangement",
				externalPaidFeePhp: 2000,
			})
		).toBe(2000)
	})

	it("returns null for a quote statement without an outside amount", () => {
		expect(
			resolveQuoteExternalPaidFeePhp({
				platformTotalPhp: 0,
				paymentChannel: "altpaynet",
			})
		).toBeNull()
	})

	it("returns null for a waived quote and rejects a balance or an outside amount", () => {
		expect(
			resolveQuoteExternalPaidFeePhp({
				platformTotalPhp: 0,
				paymentChannel: "waived",
			})
		).toBeNull()
		expect(() =>
			resolveQuoteExternalPaidFeePhp({
				platformTotalPhp: 500,
				paymentChannel: "waived",
			})
		).toThrow(WAIVED_FEE_PLATFORM_BALANCE_MESSAGE)
		expect(() =>
			resolveQuoteExternalPaidFeePhp({
				platformTotalPhp: 0,
				paymentChannel: "waived",
				externalPaidFeePhp: 1500,
			})
		).toThrow(WAIVED_FEE_OUTSIDE_AMOUNT_MESSAGE)
	})

	it("rejects an external fee when the client still owes a platform fee", () => {
		expect(() =>
			resolveQuoteExternalPaidFeePhp({ platformTotalPhp: 500, externalPaidFeePhp: 1500 })
		).toThrow(EXTERNAL_PAID_FEE_NOT_ALLOWED_MESSAGE)
		expect(
			resolveQuoteExternalPaidFeePhp({ platformTotalPhp: 500, externalPaidFeePhp: undefined })
		).toBeNull()
	})
})

describe("resolveConsultationPlatformFeePhp", () => {
	it("keeps a zero consultation so the external fee can be required", () => {
		expect(
			resolveConsultationPlatformFeePhp({
				hasDocuments: false,
				isConsultation: true,
				consultationFeePhp: 0,
				existingQuoteFeePhp: 500,
			})
		).toBe(0)
	})

	it("falls back to a stored consultation fee when the send omits one", () => {
		expect(
			resolveConsultationPlatformFeePhp({
				hasDocuments: false,
				isConsultation: true,
				consultationFeePhp: undefined,
				existingQuoteFeePhp: 500,
			})
		).toBe(500)
	})
})

describe("SendBookingQuoteSchema external paid fee", () => {
	it("treats a ₱0 quote with the default channel as a quote statement", () => {
		const result = SendBookingQuoteSchema.safeParse({
			id: "apt-1",
			...SECRETARY,
			lineItems: [ZERO_LINE],
		})
		expect(result.success).toBe(true)
		if (result.success) {
			expect(result.data.paymentChannel).toBe("altpaynet")
			expect(result.data.externalPaidFeePhp).toBeUndefined()
		}
	})

	it("accepts a quote statement at ₱0 without an outside fee", () => {
		const result = SendBookingQuoteSchema.safeParse({
			id: "apt-1",
			...SECRETARY,
			lineItems: [ZERO_LINE],
			paymentChannel: "altpaynet",
		})
		expect(result.success).toBe(true)
		if (result.success) {
			expect(result.data.externalPaidFeePhp).toBeUndefined()
		}
	})

	it("accepts a waived ₱0 quote without an outside fee", () => {
		const result = SendBookingQuoteSchema.safeParse({
			id: "apt-1",
			...SECRETARY,
			lineItems: [ZERO_LINE],
			paymentChannel: "waived",
		})
		expect(result.success).toBe(true)
		if (result.success) {
			expect(result.data.paymentChannel).toBe("waived")
			expect(result.data.externalPaidFeePhp).toBeUndefined()
		}
	})

	it("rejects a waiver when a line is still charged on the platform", () => {
		const result = SendBookingQuoteSchema.safeParse({
			id: "apt-1",
			...SECRETARY,
			lineItems: [PAID_LINE],
			paymentChannel: "waived",
		})
		expect(result.success).toBe(false)
		expect(messages(result)).toContain(WAIVED_FEE_PLATFORM_BALANCE_MESSAGE)
	})

	it("accepts a ₱0 quote with the fee already paid externally", () => {
		const result = SendBookingQuoteSchema.safeParse({
			id: "apt-1",
			...SECRETARY,
			lineItems: [ZERO_LINE],
			externalPaidFeePhp: 1500,
		})
		expect(result.success).toBe(true)
	})

	it("rejects an external fee on a quote the client still pays on the platform", () => {
		const result = SendBookingQuoteSchema.safeParse({
			id: "apt-1",
			...SECRETARY,
			lineItems: [PAID_LINE],
			externalPaidFeePhp: 1500,
		})
		expect(result.success).toBe(false)
		expect(messages(result)).toContain(EXTERNAL_PAID_FEE_NOT_ALLOWED_MESSAGE)
	})
})

describe("SendDocumentReviewQuoteSchema external paid fee", () => {
	it("requires remarks for a zero consultation and allows it without an outside fee", () => {
		const missing = SendDocumentReviewQuoteSchema.safeParse({
			id: "rev-1",
			...SECRETARY,
			lineItems: [],
			consultationFeePhp: 0,
		})
		expect(missing.success).toBe(false)
		expect(messages(missing)).toContain(FEE_REMARKS_REQUIRED_MESSAGE)

		const present = SendDocumentReviewQuoteSchema.safeParse({
			id: "rev-1",
			...SECRETARY,
			lineItems: [],
			consultationFeePhp: 0,
			quoteFeeRemarks: "Consultation already settled",
		})
		expect(present.success).toBe(true)
		if (present.success) {
			expect(present.data.paymentChannel).toBe("altpaynet")
			expect(present.data.externalPaidFeePhp).toBeUndefined()
		}
	})

	it("accepts a retainer billing arrangement with document fees and no outside amount", () => {
		const result = SendBookingQuoteSchema.safeParse({
			id: "apt-1",
			...SECRETARY,
			lineItems: [PAID_LINE],
			paymentChannel: "billing_arrangement",
		})
		expect(result.success).toBe(true)
		if (result.success) {
			expect(result.data.paymentChannel).toBe("billing_arrangement")
			expect(result.data.externalPaidFeePhp).toBeUndefined()
		}
	})

	it("accepts a one-transaction billing arrangement with document fees and an arrangement amount", () => {
		const result = SendBookingQuoteSchema.safeParse({
			id: "apt-1",
			...SECRETARY,
			lineItems: [PAID_LINE],
			paymentChannel: "billing_arrangement",
			externalPaidFeePhp: 1500,
		})
		expect(result.success).toBe(true)
		if (result.success) {
			expect(result.data.paymentChannel).toBe("billing_arrangement")
			expect(result.data.externalPaidFeePhp).toBe(1500)
		}
	})

	it("accepts a retainer billing arrangement without an outside fee", () => {
		const result = SendBookingQuoteSchema.safeParse({
			id: "apt-1",
			...SECRETARY,
			lineItems: [ZERO_LINE],
			paymentChannel: "billing_arrangement",
		})
		expect(result.success).toBe(true)
		if (result.success) {
			expect(result.data.paymentChannel).toBe("billing_arrangement")
			expect(result.data.externalPaidFeePhp).toBeUndefined()
		}
	})

	it("accepts a billing arrangement when the platform fee is ₱0 and the outside fee is set", () => {
		const result = SendBookingQuoteSchema.safeParse({
			id: "apt-1",
			...SECRETARY,
			lineItems: [ZERO_LINE],
			paymentChannel: "billing_arrangement",
			externalPaidFeePhp: 1500,
		})
		expect(result.success).toBe(true)
		if (result.success) {
			expect(result.data.paymentChannel).toBe("billing_arrangement")
			expect(result.data.externalPaidFeePhp).toBe(1500)
		}
	})

	it("accepts a zero consultation quote statement without an outside fee", () => {
		const result = SendDocumentReviewQuoteSchema.safeParse({
			id: "rev-1",
			...SECRETARY,
			lineItems: [],
			consultationFeePhp: 0,
			paymentChannel: "altpaynet",
			quoteFeeRemarks: "Consultation already settled",
		})
		expect(result.success).toBe(true)
	})

	it("accepts a waived zero consultation without an outside fee", () => {
		const result = SendDocumentReviewQuoteSchema.safeParse({
			id: "rev-1",
			...SECRETARY,
			lineItems: [],
			consultationFeePhp: 0,
			paymentChannel: "waived",
			quoteFeeRemarks: "Pro bono or legal aid",
		})
		expect(result.success).toBe(true)
	})

	it("accepts a document quote at ₱0 without an outside fee", () => {
		const result = SendDocumentReviewQuoteSchema.safeParse({
			id: "rev-1",
			...SECRETARY,
			lineItems: [{ ...ZERO_LINE, ...REVIEW_FLAGS }],
		})
		expect(result.success).toBe(true)
		if (result.success) {
			expect(result.data.paymentChannel).toBe("altpaynet")
			expect(result.data.externalPaidFeePhp).toBeUndefined()
		}
	})
})

describe("quote secretary contact", () => {
	it("accepts a paid quote with a phone and no secretary name", () => {
		const result = SendBookingQuoteSchema.safeParse({
			id: "apt-1",
			secretaryName: "",
			secretaryPhone: "09170000000",
			lineItems: [PAID_LINE],
		})
		expect(result.success).toBe(true)
	})

	it("accepts a paid quote with no secretary name or phone", () => {
		const result = SendBookingQuoteSchema.safeParse({
			id: "apt-1",
			secretaryName: "",
			secretaryPhone: "",
			lineItems: [PAID_LINE],
		})
		expect(result.success).toBe(true)
	})

	it("accepts a ₱0 quote without a secretary phone", () => {
		const result = SendBookingQuoteSchema.safeParse({
			id: "apt-1",
			lineItems: [ZERO_LINE],
		})
		expect(result.success).toBe(true)
	})
})
