import { describe, expect, it } from "vitest"

import {
	SendBookingQuoteSchema,
	SubmitExternalQuotePaymentSchema,
} from "../appointments/appointments.schema.js"
import { ExternalPaymentDetailsSchema } from "./external-payment.schema.js"

const SECRETARY = { secretaryName: "Ana Reyes", secretaryPhone: "09170000000" }
const GCASH = { method: "gcash", accountName: "Juan Dela Cruz", accountNumber: "09171234567" }
const LINE_ITEM = {
	fileObjectId: "file-1",
	notarizationType: "acknowledgment",
	feePhp: 1500,
	edstCount: 1,
	edstAmountPhp: 30,
	edstAtcCode: "DS200",
}

function issuePaths(result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) {
	return result.error?.issues.map(issue => issue.path.join(".")) ?? []
}

describe("ExternalPaymentDetailsSchema", () => {
	it("accepts a GCash mobile number", () => {
		expect(ExternalPaymentDetailsSchema.safeParse(GCASH).success).toBe(true)
	})

	it("rejects a GCash or Maya number that isn't 09XXXXXXXXX", () => {
		for (const method of ["gcash", "maya"]) {
			const result = ExternalPaymentDetailsSchema.safeParse({
				...GCASH,
				method,
				accountNumber: "+639171234567",
			})
			expect(result.success).toBe(false)
			expect(issuePaths(result)).toContain("accountNumber")
		}
	})

	it("requires a bank name and a 4-30 digit account number for bank transfer", () => {
		const result = ExternalPaymentDetailsSchema.safeParse({
			method: "bank_transfer",
			accountName: "Juan Dela Cruz",
			accountNumber: "12",
		})
		expect(result.success).toBe(false)
		expect(issuePaths(result)).toEqual(expect.arrayContaining(["accountNumber", "bankName"]))
	})

	it("accepts a bank account number with dashes", () => {
		const result = ExternalPaymentDetailsSchema.safeParse({
			method: "bank_transfer",
			accountName: "Juan Dela Cruz",
			accountNumber: "00-024-001990-8",
			bankName: "UnionBank",
		})
		expect(result.success).toBe(true)
	})

	it("requires an account name", () => {
		const result = ExternalPaymentDetailsSchema.safeParse({ ...GCASH, accountName: "  " })
		expect(issuePaths(result)).toContain("accountName")
	})
})

describe("SendBookingQuoteSchema payment channel", () => {
	it("allows omitting the channel so the client can choose", () => {
		const result = SendBookingQuoteSchema.parse({
			id: "apt-1",
			...SECRETARY,
			lineItems: [LINE_ITEM],
		})
		expect(result.paymentChannel).toBeUndefined()
		expect(result.externalPayment).toBeUndefined()
	})

	it("accepts the PayMongo channel without external payment details", () => {
		const result = SendBookingQuoteSchema.parse({
			id: "apt-1",
			...SECRETARY,
			lineItems: [LINE_ITEM],
			paymentChannel: "paymongo",
		})
		expect(result.paymentChannel).toBe("paymongo")
		expect(result.externalPayment).toBeUndefined()
	})

	it("requires payment details for the external channel", () => {
		const result = SendBookingQuoteSchema.safeParse({
			id: "apt-1",
			...SECRETARY,
			lineItems: [LINE_ITEM],
			paymentChannel: "external",
		})
		expect(result.success).toBe(false)
		expect(issuePaths(result)).toContain("externalPayment")
	})

	it("accepts the external channel with valid details", () => {
		const result = SendBookingQuoteSchema.safeParse({
			id: "apt-1",
			...SECRETARY,
			lineItems: [LINE_ITEM],
			paymentChannel: "external",
			externalPayment: GCASH,
		})
		expect(result.success).toBe(true)
	})
})

describe("SubmitExternalQuotePaymentSchema", () => {
	it("requires a reference number", () => {
		const result = SubmitExternalQuotePaymentSchema.safeParse({
			id: "apt-1",
			proofFileObjectId: "file-1",
			referenceNo: "   ",
		})
		expect(result.success).toBe(false)
		expect(issuePaths(result)).toContain("referenceNo")
	})
})
