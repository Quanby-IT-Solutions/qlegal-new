import {
	hasAuthoritativeRegistryFeeSource,
	parseFeesFromDescription,
	positiveFeePhp,
	resolveRegistryFeePhp,
} from "./resolve-registry-fee-php"

jest.mock("@repo/contracts", () => ({
	notarialBookFeePhp: (feePhp: number, edstCount: number) => {
		const fee = Math.max(0, Math.floor(feePhp))
		const dst = Math.max(0, Math.floor(edstCount)) * 30
		if (dst <= 0) return fee
		return fee + dst
	},
}))

describe("positiveFeePhp", () => {
	it("rejects null, zero, and negative", () => {
		expect(positiveFeePhp(null)).toBeNull()
		expect(positiveFeePhp(0)).toBeNull()
		expect(positiveFeePhp(-1)).toBeNull()
		expect(positiveFeePhp(30)).toBe(30)
	})
})

describe("parseFeesFromDescription", () => {
	it("parses meeting Fees: PHP lines", () => {
		expect(parseFeesFromDescription("Meeting · acknowledgment | Fees: PHP 30")).toBe(30)
	})

	it("parses pre-signed fee: suffixes", () => {
		expect(parseFeesFromDescription("Meeting · acknowledgment · fee:45")).toBe(45)
	})

	it("returns null when missing", () => {
		expect(parseFeesFromDescription("Meeting · acknowledgment")).toBeNull()
		expect(parseFeesFromDescription(null)).toBeNull()
	})
})

describe("resolveRegistryFeePhp", () => {
	it("prefers appointment document fee over the 500 default", () => {
		expect(
			resolveRegistryFeePhp({
				appointmentDocumentFeePhp: 30,
				appointmentDocumentEdstCount: 0,
				defaultFeePhp: 500,
			})
		).toBe(30)
	})

	it("prefers review quote fee when appointment fee is missing", () => {
		expect(
			resolveRegistryFeePhp({
				appointmentDocumentFeePhp: null,
				reviewFileFeePhp: 75,
				appointmentDocumentEdstCount: 0,
				defaultFeePhp: 500,
			})
		).toBe(75)
	})

	it("falls back to description before directory default", () => {
		expect(
			resolveRegistryFeePhp({
				projectDescription: "Meeting · jurat | Fees: PHP 120",
				defaultFeePhp: 500,
			})
		).toBe(120)
	})

	it("uses default only when no quote sources exist", () => {
		expect(
			resolveRegistryFeePhp({
				appointmentDocumentFeePhp: null,
				reviewFileFeePhp: null,
				projectDescription: null,
				defaultFeePhp: 500,
			})
		).toBe(500)
	})
})

describe("hasAuthoritativeRegistryFeeSource", () => {
	it("is true for quote or description fees", () => {
		expect(hasAuthoritativeRegistryFeeSource({ appointmentDocumentFeePhp: 30 })).toBe(true)
		expect(hasAuthoritativeRegistryFeeSource({ reviewFileFeePhp: 11 })).toBe(true)
		expect(
			hasAuthoritativeRegistryFeeSource({
				projectDescription: "Meeting · x | Fees: PHP 90",
			})
		).toBe(true)
	})

	it("is false when only a silent default would apply", () => {
		expect(
			hasAuthoritativeRegistryFeeSource({
				appointmentDocumentFeePhp: null,
				reviewFileFeePhp: 0,
				projectDescription: "Meeting · x",
			})
		).toBe(false)
	})
})
