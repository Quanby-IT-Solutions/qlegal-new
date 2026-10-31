import { describe, expect, it } from "vitest"

import { formatFeesCharged } from "./fees-charged"

const positive = "PHP 500"

describe("formatFeesCharged", () => {
	it("prints a waived fee and the attached eDST", () => {
		expect(formatFeesCharged({ feePhp: 0, edstAmountPhp: 30, positiveFeeLabel: positive })).toBe(
			"PHP 0.00 + PHP 30.00 EDST"
		)
	})

	it("keeps a positive fee label when eDST is also present", () => {
		expect(formatFeesCharged({ feePhp: 500, edstAmountPhp: 30, positiveFeeLabel: "₱500" })).toBe(
			"₱500"
		)
		expect(formatFeesCharged({ feePhp: 500, edstAmountPhp: 30, positiveFeeLabel: "PHP 500" })).toBe(
			"PHP 500"
		)
		expect(formatFeesCharged({ feePhp: 500, edstAmountPhp: 30, positiveFeeLabel: "500" })).toBe(
			"500"
		)
	})

	it("prints PHP 0.00 when the fee is waived and eDST is zero or missing", () => {
		expect(formatFeesCharged({ feePhp: 0, edstAmountPhp: 0, positiveFeeLabel: positive })).toBe(
			"PHP 0.00"
		)
		expect(formatFeesCharged({ feePhp: 0, edstAmountPhp: null, positiveFeeLabel: positive })).toBe(
			"PHP 0.00"
		)
		expect(formatFeesCharged({ feePhp: 0, positiveFeeLabel: positive })).toBe("PHP 0.00")
	})

	it("keeps an em dash when the quote fee was never stored", () => {
		expect(formatFeesCharged({ feePhp: null, edstAmountPhp: 30, positiveFeeLabel: positive })).toBe(
			"—"
		)
		expect(formatFeesCharged({ feePhp: undefined, positiveFeeLabel: positive })).toBe("—")
	})

	it("formats a non-default eDST amount to two decimals", () => {
		expect(formatFeesCharged({ feePhp: 0, edstAmountPhp: 80, positiveFeeLabel: positive })).toBe(
			"PHP 0.00 + PHP 80.00 EDST"
		)
		expect(formatFeesCharged({ feePhp: 0, edstAmountPhp: 1234, positiveFeeLabel: positive })).toBe(
			"PHP 0.00 + PHP 1,234.00 EDST"
		)
	})
})
