import { describe, expect, it } from "vitest"

import { computeQuotationPesoPreview } from "./session-quotation-math"

describe("computeQuotationPesoPreview", () => {
	it("matches tokens-path example 300 + 100 + 48 = 448", () => {
		expect(computeQuotationPesoPreview({ notarialFeePhp: 300, qreditsConsumed: 2 })).toEqual({
			notarialFeePhp: 300,
			qreditsConsumed: 2,
			qreditsFeePhp: 100,
			subtotalPhp: 400,
			onlineFacilityFeePhp: 0,
			vatPhp: 48,
			totalPhp: 448,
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

	it("includes online facility in VAT base (card 3% on 400 → 12 + VAT 49 = 461)", () => {
		expect(
			computeQuotationPesoPreview({
				notarialFeePhp: 300,
				qreditsConsumed: 2,
				onlineFacilityFeePhp: 12,
			})
		).toEqual({
			notarialFeePhp: 300,
			qreditsConsumed: 2,
			qreditsFeePhp: 100,
			subtotalPhp: 400,
			onlineFacilityFeePhp: 12,
			vatPhp: 49,
			totalPhp: 461,
		})
	})

	it("omits VAT for a Non-VAT ENP but keeps the online facility fee (300 + 100 + 12 = 412)", () => {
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
			qreditsFeePhp: 100,
			subtotalPhp: 400,
			onlineFacilityFeePhp: 12,
			vatPhp: 0,
			totalPhp: 412,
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
