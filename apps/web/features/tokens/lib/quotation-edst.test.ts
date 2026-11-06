import { describe, expect, it } from "vitest"

import { resolveQuotationEdstPhp, sumQuotedEdstPhp } from "./quotation-edst"

describe("quotation eDST", () => {
	it("uses ENP entered amounts without inferring from the inclusive fee", () =>
		expect(resolveQuotationEdstPhp({ edstCount: 1, edstAmountPhp: 45 })).toBe(45))
	it("uses ₱30 × count only for legacy stored count-only documents", () =>
		expect(resolveQuotationEdstPhp({ edstCount: 3, edstAmountPhp: null })).toBe(90))
	it("does not fabricate a line with no stamps", () =>
		expect(resolveQuotationEdstPhp({ edstCount: 0, edstAmountPhp: "" })).toBe(0))
	it("sums saved and legacy eDST across quoted documents", () =>
		expect(
			sumQuotedEdstPhp([
				{ edstCount: 1, edstAmountPhp: "45" },
				{ edstCount: 2, edstAmountPhp: "" },
				{ edstCount: 0, edstAmountPhp: "" },
			])
		).toBe(105))
})
