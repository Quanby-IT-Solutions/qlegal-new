import { describe, expect, it } from "vitest"

import { resolveQuotedFeeAndEdst } from "@repo/contracts"

import {
	resolveQuotationEdstPhp,
	splitDisplayedNotarialFee,
	sumQuotedEdstPhp,
} from "./quotation-edst"
import { computeQuotationPesoPreview } from "./session-quotation-math"

describe("quotation eDST", () => {
	it("sums per-stamp drafts and never falls back to ₱30 for a blank stamp", () => {
		expect(resolveQuotationEdstPhp({ edstCount: 1, edstStamps: [{ amountPhp: "" }] })).toBe(0)
		expect(resolveQuotationEdstPhp({ edstCount: 1, edstStamps: [{ amountPhp: "45" }] })).toBe(45)
		expect(resolveQuotationEdstPhp({ edstCount: 3, edstStamps: [{ amountPhp: "30" }] })).toBe(90)
		expect(
			resolveQuotationEdstPhp({
				edstCount: 2,
				edstStamps: [{ amountPhp: "45" }, { amountPhp: 15 }],
			})
		).toBe(60)
		// No stamp list at all is still the legacy stored row.
		expect(resolveQuotationEdstPhp({ edstCount: 1 })).toBe(30)
	})

	it("uses ENP entered amounts without inferring from the inclusive fee", () => {
		expect(resolveQuotationEdstPhp({ edstCount: 4, edstAmountPhp: 45 })).toBe(45)
		expect(resolveQuotationEdstPhp({ edstCount: 4, edstAmountPhp: "45" })).toBe(45)
	})

	it("uses ₱30 × count only when the stored amount is absent", () => {
		expect(resolveQuotationEdstPhp({ edstCount: 3, edstAmountPhp: null })).toBe(90)
		expect(resolveQuotationEdstPhp({ edstCount: 3 })).toBe(90)
	})

	it("keeps a blank draft string distinct from missing historical data", () => {
		expect(resolveQuotationEdstPhp({ edstCount: 2, edstAmountPhp: "" })).toBe(0)
		expect(resolveQuotationEdstPhp({ edstCount: 2, edstAmountPhp: "   " })).toBe(0)
		expect(resolveQuotationEdstPhp({ edstCount: 2, edstAmountPhp: "0" })).toBe(0)
		expect(resolveQuotationEdstPhp({ edstCount: 2, edstAmountPhp: 0 })).toBe(0)
	})

	it("does not fabricate a line with no stamps", () =>
		expect(resolveQuotationEdstPhp({ edstCount: 0, edstAmountPhp: "" })).toBe(0))

	it("sums per-stamp draft amounts instead of falling back to ₱30 × count", () => {
		expect(
			resolveQuotationEdstPhp({
				edstCount: 2,
				edstStamps: [{ amountPhp: "30" }, { amountPhp: "40" }],
			})
		).toBe(70)
	})

	it("sums stored strings, blank drafts, and legacy rows separately", () =>
		expect(
			sumQuotedEdstPhp([
				{ edstCount: 1, edstAmountPhp: "45" },
				{ edstCount: 2, edstAmountPhp: null },
				{ edstCount: 2, edstAmountPhp: "" },
				{ edstCount: 0, edstAmountPhp: "" },
			])
		).toBe(105))
})

describe("splitDisplayedNotarialFee", () => {
	it("keeps stored amounts, multi-document sums, and Qredit/VAT totals", () => {
		const split = splitDisplayedNotarialFee({
			inclusiveFeePhp: 305,
			lines: [
				{ feePhp: 145, edstCount: 1, edstAmountPhp: 45 },
				{ feePhp: "160", edstCount: 2, edstAmountPhp: "60" },
			],
		})
		expect(split).toEqual({ serviceFeePhp: 200, edstFeePhp: 105, inclusiveFeePhp: 305 })

		const legacy = splitDisplayedNotarialFee({
			inclusiveFeePhp: 130,
			lines: [{ feePhp: 130, edstCount: 1, edstAmountPhp: null }],
		})
		expect(legacy).toEqual({ serviceFeePhp: 100, edstFeePhp: 30, inclusiveFeePhp: 130 })

		expect(
			computeQuotationPesoPreview({
				notarialFeePhp: legacy.inclusiveFeePhp,
				qreditsConsumed: 5,
				vatApplicable: false,
			})
		).toMatchObject({ qreditsFeePhp: 250, subtotalPhp: 380, vatPhp: 0, totalPhp: 380 })
		expect(
			computeQuotationPesoPreview({
				notarialFeePhp: legacy.inclusiveFeePhp,
				qreditsConsumed: 5,
				vatApplicable: true,
			})
		).toMatchObject({ subtotalPhp: 380, vatPhp: 46, totalPhp: 426 })
	})

	it("does not turn a blank draft with stamps into a legacy ₱30 split", () => {
		expect(
			splitDisplayedNotarialFee({
				inclusiveFeePhp: 500,
				lines: [{ feePhp: "500", edstCount: 1, edstAmountPhp: "" }],
			})
		).toEqual({ serviceFeePhp: 500, edstFeePhp: 0, inclusiveFeePhp: 500 })
		expect(
			splitDisplayedNotarialFee({
				inclusiveFeePhp: 500,
				lines: [{ feePhp: "500", edstCount: 1, edstAmountPhp: "0" }],
			})
		).toEqual({ serviceFeePhp: 500, edstFeePhp: 0, inclusiveFeePhp: 500 })
		expect(
			splitDisplayedNotarialFee({
				inclusiveFeePhp: 545,
				lines: [{ feePhp: "545", edstCount: 1, edstAmountPhp: "45" }],
			})
		).toEqual({ serviceFeePhp: 500, edstFeePhp: 45, inclusiveFeePhp: 545 })
	})

	it("splits inclusive fee using the stamp sum when drafts differ from ₱30 each", () => {
		expect(
			splitDisplayedNotarialFee({
				inclusiveFeePhp: 370,
				lines: [
					{
						feePhp: "370",
						edstCount: 2,
						edstStamps: [{ amountPhp: "30" }, { amountPhp: "40" }],
					},
				],
			})
		).toEqual({ serviceFeePhp: 300, edstFeePhp: 70, inclusiveFeePhp: 370 })
	})

	it("leaves several waived documents free and keeps their stamps", () => {
		const lines = [
			{ feePhp: 0, edstCount: 1, edstAmountPhp: 40 },
			{ feePhp: "0", edstCount: 2, edstAmountPhp: "55" },
		]
		expect(
			splitDisplayedNotarialFee({
				inclusiveFeePhp: 0,
				lines,
			})
		).toEqual({ serviceFeePhp: 0, edstFeePhp: 0, inclusiveFeePhp: 0 })
		expect(lines.map(line => line.edstCount)).toEqual([1, 2])
		// e03f4c997: the result also carries the per-stamp list (empty for legacy count + amount).
		expect(resolveQuotedFeeAndEdst(0, 1, 40)).toEqual({
			feePhp: 0,
			edstCount: 1,
			edstAmountPhp: 40,
			edstStamps: [],
		})
		expect(resolveQuotedFeeAndEdst(0, 2, 55)).toEqual({
			feePhp: 0,
			edstCount: 2,
			edstAmountPhp: 55,
			edstStamps: [],
		})
	})

	it("does not subtract waived stamps from a mixed quote", () => {
		expect(
			splitDisplayedNotarialFee({
				inclusiveFeePhp: 380,
				lines: [
					{ feePhp: 130, edstCount: 1, edstAmountPhp: 30 },
					{ feePhp: 0, edstCount: 3, edstAmountPhp: 80 },
					{ feePhp: 250, edstCount: 1, edstAmountPhp: null },
				],
			})
		).toEqual({ serviceFeePhp: 320, edstFeePhp: 60, inclusiveFeePhp: 380 })
	})
})
