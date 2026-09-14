jest.mock("@repo/contracts", () => ({
	notarialBookFeePhp: (fee: number, edstCount: number) => {
		if (fee <= 0) return 0
		const dst = Math.max(0, Math.floor(edstCount)) * 30
		return fee + dst
	},
}))

import {
	explicitFeePhp,
	positiveFeePhp,
	resolveRegistryFeePhp,
} from "./resolve-registry-fee-php"

describe("explicitFeePhp", () => {
	it("keeps waived ₱0", () => {
		expect(explicitFeePhp(0)).toBe(0)
	})

	it("returns null when unset", () => {
		expect(explicitFeePhp(null)).toBeNull()
		expect(explicitFeePhp(undefined)).toBeNull()
	})
})

describe("positiveFeePhp", () => {
	it("treats ₱0 as unset", () => {
		expect(positiveFeePhp(0)).toBeNull()
		expect(positiveFeePhp(500)).toBe(500)
	})
})

describe("resolveRegistryFeePhp", () => {
	it("records ₱0 when the quote fee is waived", () => {
		expect(
			resolveRegistryFeePhp({
				appointmentDocumentFeePhp: 0,
				appointmentDocumentEdstCount: 1,
				defaultFeePhp: 500,
			})
		).toBe(0)
	})

	it("uses review quote fee when appointment fee is unset", () => {
		expect(
			resolveRegistryFeePhp({
				appointmentDocumentFeePhp: null,
				reviewDocumentFeePhp: 0,
				reviewDocumentEdstCount: 1,
				defaultFeePhp: 500,
			})
		).toBe(0)
	})

	it("falls back to the ENP default only when fee is unset", () => {
		expect(
			resolveRegistryFeePhp({
				appointmentDocumentFeePhp: null,
				appointmentDocumentEdstCount: 0,
				defaultFeePhp: 500,
			})
		).toBe(500)
	})

	it("keeps a positive quoted fee and adds eDST when needed", () => {
		expect(
			resolveRegistryFeePhp({
				appointmentDocumentFeePhp: 500,
				appointmentDocumentEdstCount: 1,
				defaultFeePhp: 999,
			})
		).toBe(530)
	})
})
