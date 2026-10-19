import { describe, expect, it } from "vitest"

import {
	AdminListExternalTokenPurchasesInputSchema,
	CreateTokenPurchaseInputSchema,
	ExternalTokenPurchaseSummarySchema,
	RejectExternalTokenPurchaseInputSchema,
	SubmitExternalTokenPurchaseProofInputSchema,
	TOKEN_PHP_PER_TOKEN,
	TOKEN_PURCHASE_DEFAULT_PHP,
	TOKEN_PURCHASE_MAX_PHP,
	TOKEN_PURCHASE_MIN_PHP,
	TOKEN_PURCHASE_PRESETS_PHP,
} from "./tokens.schema.js"

describe("Qredit purchase packs", () => {
	/**
	 * A pack the UI offers and the API rejects is the worst kind of bug here: it survives
	 * every click, takes the payment path, and fails at the far end with a validation
	 * message about pesos written for a field the buyer never saw.
	 */
	it("offers only amounts the purchase schema accepts", () => {
		for (const pack of TOKEN_PURCHASE_PRESETS_PHP) {
			expect(pack).toBeGreaterThanOrEqual(TOKEN_PURCHASE_MIN_PHP)
			expect(pack).toBeLessThanOrEqual(TOKEN_PURCHASE_MAX_PHP)
			expect(pack % TOKEN_PHP_PER_TOKEN).toBe(0)
		}

		expect(TOKEN_PURCHASE_PRESETS_PHP).toContain(TOKEN_PURCHASE_DEFAULT_PHP)
	})

	it("climbs, so the tiles read as a ladder", () => {
		const sorted = [...TOKEN_PURCHASE_PRESETS_PHP].sort((a, b) => a - b)
		expect(TOKEN_PURCHASE_PRESETS_PHP).toEqual(sorted)
		expect(new Set(TOKEN_PURCHASE_PRESETS_PHP).size).toBe(TOKEN_PURCHASE_PRESETS_PHP.length)
	})

	it("starts at 20 Qredits and tops out at 1,000", () => {
		const inQredits = TOKEN_PURCHASE_PRESETS_PHP.map(php => php / TOKEN_PHP_PER_TOKEN)
		expect(inQredits).toEqual([20, 50, 100, 150, 200, 500, 750, 1000])
	})
})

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
