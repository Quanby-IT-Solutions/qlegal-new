import { describe, expect, it } from "vitest"

import { computeQuotationPesoPreview } from "./session-quotation-math"

describe("computeQuotationPesoPreview", () => {
	it("matches tokens-path example 300 + 100 + 48 = 448", () => {
		expect(computeQuotationPesoPreview({ notarialFeePhp: 300, qreditsConsumed: 2 })).toEqual({
			notarialFeePhp: 300,
			qreditsConsumed: 2,
			qreditsFeePhp: 100,
			subtotalPhp: 400,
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
			vatPhp: 12,
			totalPhp: 112,
		})
	})
})
