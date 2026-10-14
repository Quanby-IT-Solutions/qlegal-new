import { describe, expect, it } from "vitest"

import {
	AdminListExternalTokenPurchasesInputSchema,
	CreateTokenPurchaseInputSchema,
	ExternalTokenPurchaseSummarySchema,
	RejectExternalTokenPurchaseInputSchema,
	SubmitExternalTokenPurchaseProofInputSchema,
} from "./tokens.schema.js"

describe("CreateTokenPurchaseInputSchema channel", () => {
	it("defaults to AltPayNet", () => {
		expect(CreateTokenPurchaseInputSchema.parse({ amountPhp: 500 }).channel).toBe("altpaynet")
	})

	it("accepts a bank transfer to Quanby", () => {
		expect(
			CreateTokenPurchaseInputSchema.parse({ amountPhp: 500, channel: "external" }).channel
		).toBe("external")
	})

	it("rejects unknown channels", () => {
		expect(
			CreateTokenPurchaseInputSchema.safeParse({ amountPhp: 500, channel: "gcash" }).success
		).toBe(false)
	})
})

describe("ExternalTokenPurchaseSummarySchema", () => {
	it("parses each proof status", () => {
		for (const proofStatus of ["awaiting_proof", "submitted", "rejected", "confirmed"]) {
			expect(
				ExternalTokenPurchaseSummarySchema.safeParse({
					proofStatus,
					referenceNo: null,
					proofSubmittedAt: null,
					rejectionReason: null,
					hasProof: false,
				}).success
			).toBe(true)
		}
	})

	it("rejects unknown proof statuses", () => {
		expect(
			ExternalTokenPurchaseSummarySchema.safeParse({
				proofStatus: "paid",
				referenceNo: null,
				proofSubmittedAt: null,
				rejectionReason: null,
				hasProof: false,
			}).success
		).toBe(false)
	})
})

describe("external Qredit purchase inputs", () => {
	it("requires a reference number with the proof", () => {
		expect(
			SubmitExternalTokenPurchaseProofInputSchema.safeParse({
				paymentIntentId: "pi-1",
				proofFileObjectId: "file-1",
				referenceNo: "   ",
			}).success
		).toBe(false)
	})

	it("requires a rejection reason", () => {
		expect(
			RejectExternalTokenPurchaseInputSchema.safeParse({ paymentIntentId: "pi-1", reason: "" })
				.success
		).toBe(false)
	})

	it("lists submitted transfers by default", () => {
		expect(AdminListExternalTokenPurchasesInputSchema.parse({})).toEqual({
			status: "submitted",
			page: 1,
			pageSize: 20,
		})
	})
})
