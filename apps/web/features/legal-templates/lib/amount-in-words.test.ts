import { describe, expect, it } from "vitest"

import {
	formatPesoAmount,
	pesoAmountInWords,
	pesoAmountLabel,
	sanitizePesoAmountInput,
} from "@/features/legal-templates/lib/amount-in-words"

describe("pesoAmountInWords", () => {
	it.each([
		["650000", "SIX HUNDRED FIFTY THOUSAND PESOS"],
		["PHP 650,000.00", "SIX HUNDRED FIFTY THOUSAND PESOS"],
		["₱1", "ONE PESO"],
		["0", "ZERO PESOS"],
		["21", "TWENTY-ONE PESOS"],
		["1250000.5", "ONE MILLION TWO HUNDRED FIFTY THOUSAND PESOS AND FIFTY CENTAVOS"],
		["1000001", "ONE MILLION ONE PESOS"],
		["99.07", "NINETY-NINE PESOS AND SEVEN CENTAVOS"],
		["47000.20", "FORTY-SEVEN THOUSAND PESOS AND TWENTY CENTAVOS"],
		["0.01", "ONE CENTAVO"],
	])("%s → %s", (input, expected) => {
		expect(pesoAmountInWords(input)).toBe(expected)
	})

	it("returns empty for non-amounts", () => {
		expect(pesoAmountInWords("")).toBe("")
		expect(pesoAmountInWords("abc")).toBe("")
		expect(pesoAmountInWords("1.234")).toBe("")
	})
})

describe("sanitizePesoAmountInput", () => {
	it("drops letters and extra decimals", () => {
		expect(sanitizePesoAmountInput("PHP 47,000.205abc")).toBe("47,000.20")
		expect(sanitizePesoAmountInput("1.2.3")).toBe("1.23")
		expect(sanitizePesoAmountInput("abc")).toBe("")
	})

	it("groups thousands with commas while typing", () => {
		expect(sanitizePesoAmountInput("650000")).toBe("650,000")
		expect(sanitizePesoAmountInput("6,50000")).toBe("650,000")
		expect(sanitizePesoAmountInput("1234567.")).toBe("1,234,567.")
		expect(sanitizePesoAmountInput("1234567.891")).toBe("1,234,567.89")
		expect(sanitizePesoAmountInput("007")).toBe("7")
		expect(sanitizePesoAmountInput(".5")).toBe("0.5")
	})
})

describe("formatPesoAmount", () => {
	it("formats with separators and centavos", () => {
		expect(formatPesoAmount("650000")).toBe("650,000.00")
		expect(formatPesoAmount("1250000.5")).toBe("1,250,000.50")
		expect(pesoAmountLabel("47000.2")).toBe("PHP 47,000.20")
	})

	it("leaves unparseable input alone", () => {
		expect(formatPesoAmount("abc")).toBe("abc")
	})
})
