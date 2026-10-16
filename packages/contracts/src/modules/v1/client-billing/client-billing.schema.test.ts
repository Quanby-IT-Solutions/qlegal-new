import { describe, expect, it } from "vitest"

import { AcceptBookingQuoteSchema, SendBookingQuoteSchema } from "../appointments/appointments.schema.js"
import { AcceptDocumentReviewQuoteSchema } from "../document-review-requests/document-review-requests.schema.js"
import { QuotePaymentChannelEnum } from "../shared/external-payment.schema.js"
import {
	AddClientBillingAdjustmentInputSchema,
	GrantClientBillingAccountInputSchema,
	SubmitClientBillingPaymentInputSchema,
} from "./client-billing.schema.js"

const lineItem = { fileObjectId: "file-1", notarizationType: "acknowledgment", feePhp: 500 }

describe("billing arrangement quote enums", () => {
	it("accepts billing_arrangement as a quote payment channel", () => {
		expect(QuotePaymentChannelEnum.safeParse("billing_arrangement").success).toBe(true)
	})

	it("sends a booking quote on a billing arrangement without external details", () => {
		const result = SendBookingQuoteSchema.safeParse({
			id: "apt-1",
			lineItems: [lineItem],
			paymentChannel: "billing_arrangement",
		})
		expect(result.success).toBe(true)
	})

	it("accepts billed as a booking and review quote payment method", () => {
		expect(AcceptBookingQuoteSchema.safeParse({ id: "apt-1", paymentMethod: "billed" }).success).toBe(
			true
		)
		expect(
			AcceptDocumentReviewQuoteSchema.safeParse({ id: "drr-1", paymentMethod: "billed" }).success
		).toBe(true)
	})
})

describe("GrantClientBillingAccountInputSchema", () => {
	it("defaults terms to 30 days", () => {
		const result = GrantClientBillingAccountInputSchema.parse({ clientUserId: "client-1" })
		expect(result.termsDays).toBe(30)
	})

	it("rejects terms over 120 days and non-positive credit limits", () => {
		expect(
			GrantClientBillingAccountInputSchema.safeParse({ clientUserId: "c", termsDays: 121 }).success
		).toBe(false)
		expect(
			GrantClientBillingAccountInputSchema.safeParse({ clientUserId: "c", creditLimitPhp: 0 })
				.success
		).toBe(false)
	})
})

describe("AddClientBillingAdjustmentInputSchema", () => {
	it("allows credits but not zero", () => {
		const base = { accountId: "acc-1", description: "Discount" }
		expect(AddClientBillingAdjustmentInputSchema.safeParse({ ...base, amountPhp: -200 }).success).toBe(
			true
		)
		expect(AddClientBillingAdjustmentInputSchema.safeParse({ ...base, amountPhp: 0 }).success).toBe(
			false
		)
	})
})

describe("SubmitClientBillingPaymentInputSchema", () => {
	const base = {
		statementId: "st-1",
		amountPhp: 1000,
		method: "gcash",
		proofFileObjectId: "file-1",
		referenceNo: "REF123",
	}

	it("accepts a GCash payment with proof and reference", () => {
		expect(SubmitClientBillingPaymentInputSchema.safeParse(base).success).toBe(true)
	})

	it("only lets clients submit digital payment methods", () => {
		expect(SubmitClientBillingPaymentInputSchema.safeParse({ ...base, method: "cash" }).success).toBe(
			false
		)
	})

	it("requires a reference number", () => {
		expect(SubmitClientBillingPaymentInputSchema.safeParse({ ...base, referenceNo: " " }).success).toBe(
			false
		)
	})
})
