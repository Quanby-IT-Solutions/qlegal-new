import { describe, expect, it } from "vitest"

import { SendBookingQuoteSchema } from "../appointments/appointments.schema.js"
import { SendDocumentReviewQuoteSchema } from "../document-review-requests/document-review-requests.schema.js"
import {
	EXTERNAL_PAID_FEE_NOT_ALLOWED_MESSAGE,
	EXTERNAL_PAID_FEE_REQUIRED_MESSAGE,
	resolveConsultationPlatformFeePhp,
	resolveQuoteExternalPaidFeePhp,
} from "./external-paid-fee.js"

const PAID_LINE = { fileObjectId: "file-1", notarizationType: "acknowledgment" as const, feePhp: 1500 }
const ZERO_LINE = { ...PAID_LINE, feePhp: 0, feeRemarks: "Paid outside the platform" }
const REVIEW_FLAGS = { documentTypeConfirmed: true, signingStatusConfirmed: true }

function messages(result: { success: boolean; error?: { issues: { message: string }[] } }) {
	return result.error?.issues.map(issue => issue.message) ?? []
}

describe("resolveQuoteExternalPaidFeePhp", () => {
	it("requires a positive external fee when the platform total is ₱0", () => {
		expect(() =>
			resolveQuoteExternalPaidFeePhp({ platformTotalPhp: 0, externalPaidFeePhp: undefined })
		).toThrow(EXTERNAL_PAID_FEE_REQUIRED_MESSAGE)
		expect(
			resolveQuoteExternalPaidFeePhp({ platformTotalPhp: 0, externalPaidFeePhp: 1500 })
		).toBe(1500)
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
	it("rejects a ₱0 quote without the fee already paid externally", () => {
		const result = SendBookingQuoteSchema.safeParse({
			id: "apt-1",
			lineItems: [ZERO_LINE],
		})
		expect(result.success).toBe(false)
		expect(messages(result)).toContain(EXTERNAL_PAID_FEE_REQUIRED_MESSAGE)
	})

	it("accepts a ₱0 quote with the fee already paid externally", () => {
		const result = SendBookingQuoteSchema.safeParse({
			id: "apt-1",
			lineItems: [ZERO_LINE],
			externalPaidFeePhp: 1500,
		})
		expect(result.success).toBe(true)
	})

	it("rejects an external fee on a quote the client still pays on the platform", () => {
		const result = SendBookingQuoteSchema.safeParse({
			id: "apt-1",
			lineItems: [PAID_LINE],
			externalPaidFeePhp: 1500,
		})
		expect(result.success).toBe(false)
		expect(messages(result)).toContain(EXTERNAL_PAID_FEE_NOT_ALLOWED_MESSAGE)
	})
})

describe("SendDocumentReviewQuoteSchema external paid fee", () => {
	it("requires the external fee for a zero consultation", () => {
		const missing = SendDocumentReviewQuoteSchema.safeParse({
			id: "rev-1",
			lineItems: [],
			consultationFeePhp: 0,
		})
		expect(missing.success).toBe(false)
		expect(messages(missing)).toContain(EXTERNAL_PAID_FEE_REQUIRED_MESSAGE)

		const present = SendDocumentReviewQuoteSchema.safeParse({
			id: "rev-1",
			lineItems: [],
			consultationFeePhp: 0,
			externalPaidFeePhp: 800,
			quoteFeeRemarks: "Consultation already settled",
		})
		expect(present.success).toBe(true)
	})

	it("requires the external fee when every document fee is ₱0", () => {
		const result = SendDocumentReviewQuoteSchema.safeParse({
			id: "rev-1",
			lineItems: [{ ...ZERO_LINE, ...REVIEW_FLAGS }],
		})
		expect(result.success).toBe(false)
		expect(messages(result)).toContain(EXTERNAL_PAID_FEE_REQUIRED_MESSAGE)
	})
})
