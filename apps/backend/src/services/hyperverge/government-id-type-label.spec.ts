import {
	deriveGovernmentIdExpiryKind,
	formatGovernmentIdTypeLabel,
	isGovernmentIdTypeWithoutExpiry,
} from "./government-id-type-label"

describe("government-id-type-label", () => {
	describe("formatGovernmentIdTypeLabel", () => {
		it("maps PhilSys aliases to Philippine National ID", () => {
			expect(formatGovernmentIdTypeLabel("PhilID")).toBe("Philippine National ID")
			expect(formatGovernmentIdTypeLabel("PhilSys National ID")).toBe("Philippine National ID")
			expect(formatGovernmentIdTypeLabel("sys")).toBe("Philippine National ID")
		})

		it("maps driver's license", () => {
			expect(formatGovernmentIdTypeLabel("Driver License")).toBe("Driver's License")
		})
	})

	describe("isGovernmentIdTypeWithoutExpiry", () => {
		it("treats Philippine National ID as no-expiry capable", () => {
			expect(isGovernmentIdTypeWithoutExpiry("Philippine National ID")).toBe(true)
			expect(isGovernmentIdTypeWithoutExpiry("Driver's License")).toBe(false)
			expect(isGovernmentIdTypeWithoutExpiry(null)).toBe(false)
		})
	})

	describe("deriveGovernmentIdExpiryKind", () => {
		it("returns dated when OCR produced an expiry", () => {
			expect(
				deriveGovernmentIdExpiryKind({
					expiryYmd: "2030-01-15",
					typeLabel: "Philippine National ID",
				})
			).toBe("dated")
			expect(
				deriveGovernmentIdExpiryKind({
					expiryYmd: "2030-01-15",
					typeLabel: "Driver's License",
				})
			).toBe("dated")
		})

		it("returns none for national ID without OCR expiry", () => {
			expect(
				deriveGovernmentIdExpiryKind({
					expiryYmd: null,
					typeLabel: "Philippine National ID",
				})
			).toBe("none")
		})

		it("returns unknown when expiry missing for dated ID types", () => {
			expect(
				deriveGovernmentIdExpiryKind({
					expiryYmd: null,
					typeLabel: "Driver's License",
				})
			).toBe("unknown")
			expect(
				deriveGovernmentIdExpiryKind({
					expiryYmd: null,
					typeLabel: null,
				})
			).toBe("unknown")
		})
	})
})
