import { describe, expect, it } from "vitest"

import { computeQuotationPesoPreview } from "./session-quotation-math"

describe("computeQuotationPesoPreview", () => {
	it("excludes Qredits from the client total: 300 + 36 = 336", () => {
		expect(computeQuotationPesoPreview({ notarialFeePhp: 300, qreditsConsumed: 2 })).toEqual({
			notarialFeePhp: 300,
			qreditsConsumed: 2,
			qreditsFeePhp: 0,
			subtotalPhp: 300,
			onlineFacilityFeePhp: 0,
			vatPhp: 36,
			totalPhp: 336,
		})
	})

	it("handles zero Qredits", () => {
		expect(computeQuotationPesoPreview({ notarialFeePhp: 100, qreditsConsumed: 0 })).toEqual({
			notarialFeePhp: 100,
			qreditsConsumed: 0,
			qreditsFeePhp: 0,
			subtotalPhp: 100,
			onlineFacilityFeePhp: 0,
			vatPhp: 12,
			totalPhp: 112,
		})
	})

	it("includes online facility in VAT base (card 3% on 300 → 9; here 12 + VAT 37 = 349)", () => {
		expect(
			computeQuotationPesoPreview({
				notarialFeePhp: 300,
				qreditsConsumed: 2,
				onlineFacilityFeePhp: 12,
			})
		).toEqual({
			notarialFeePhp: 300,
			qreditsConsumed: 2,
			qreditsFeePhp: 0,
			subtotalPhp: 300,
			onlineFacilityFeePhp: 12,
			vatPhp: 37,
			totalPhp: 349,
		})
	})

	it("omits VAT for a Non-VAT ENP but keeps the online facility fee (300 + 12 = 312)", () => {
		expect(
			computeQuotationPesoPreview({
				notarialFeePhp: 300,
				qreditsConsumed: 2,
				onlineFacilityFeePhp: 12,
				vatApplicable: false,
			})
		).toEqual({
			notarialFeePhp: 300,
			qreditsConsumed: 2,
			// Qredits are the ENP's cost, never the client's (PAL-73).
			qreditsFeePhp: 0,
			subtotalPhp: 300,
			onlineFacilityFeePhp: 12,
			vatPhp: 0,
			totalPhp: 312,
		})
	})

	it("bills the client ₱0 on a ₱0 notarial quote but keeps the Qredit count", () => {
		expect(
			computeQuotationPesoPreview({
				notarialFeePhp: 0,
				qreditsConsumed: 2,
				onlineFacilityFeePhp: 15,
			})
		).toEqual({
			notarialFeePhp: 0,
			qreditsConsumed: 2,
			qreditsFeePhp: 0,
			subtotalPhp: 0,
			onlineFacilityFeePhp: 0,
			vatPhp: 0,
			totalPhp: 0,
		})
	})
})
