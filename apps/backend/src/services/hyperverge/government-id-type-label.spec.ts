import {
	deriveGovernmentIdExpiryKind,
	formatGovernmentIdTypeLabel,
	governmentIdIssuingAuthority,
	isGovernmentIdTypeWithoutExpiry,
} from "./government-id-type-label"

describe("government-id-type-label", () => {
	describe("formatGovernmentIdTypeLabel", () => {
		it("maps PhilSys aliases to Philippine National ID", () => {
			expect(formatGovernmentIdTypeLabel("PhilID")).toBe("Philippine National ID")
			expect(formatGovernmentIdTypeLabel("PhilSys National ID")).toBe("Philippine National ID")
			expect(formatGovernmentIdTypeLabel("sys")).toBe("Philippine National ID")
		})

		it("maps free-text driver's license to LTO Driver's License", () => {
			expect(formatGovernmentIdTypeLabel("Driver License")).toBe("LTO Driver's License")
		})

		it("maps HyperVerge codes from the PH document-type list", () => {
			expect(formatGovernmentIdTypeLabel("dl")).toBe("LTO Driver's License")
			expect(formatGovernmentIdTypeLabel("phl_dl")).toBe("LTO Driver's License")
			expect(formatGovernmentIdTypeLabel("ph_dl")).toBe("LTO Driver's License")
			expect(formatGovernmentIdTypeLabel("passport")).toBe("Philippine Passport")
			expect(formatGovernmentIdTypeLabel("phl_passport")).toBe("Philippine Passport")
			expect(formatGovernmentIdTypeLabel("postalid")).toBe("Philippine Postal ID")
			expect(formatGovernmentIdTypeLabel("sss")).toBe("Philippine SSS ID")
			expect(formatGovernmentIdTypeLabel("umid")).toBe("Unified Multi-purpose ID (UMID)")
			expect(formatGovernmentIdTypeLabel("phl_umid")).toBe("Unified Multi-purpose ID (UMID)")
			expect(formatGovernmentIdTypeLabel("voterid")).toBe("Voter's ID")
			expect(formatGovernmentIdTypeLabel("ibp")).toBe("Integrated Bar of the Philippines ID")
			expect(formatGovernmentIdTypeLabel("nbi")).toBe("NBI Clearance")
			expect(formatGovernmentIdTypeLabel("philhealth")).toBe("PhilHealth ID")
			expect(formatGovernmentIdTypeLabel("phl_philid")).toBe("Philippine National ID")
		})

		it("labels non-PH passport OCR as Foreign Passport", () => {
			expect(formatGovernmentIdTypeLabel("passport", { country: "twn" })).toBe("Foreign Passport")
			expect(formatGovernmentIdTypeLabel("passport", { country: "TWN" })).toBe("Foreign Passport")
			expect(formatGovernmentIdTypeLabel("PASSPORT", { country: "REPUBLIC OF CHINA" })).toBe(
				"Foreign Passport"
			)
			expect(formatGovernmentIdTypeLabel("Foreign Passport")).toBe("Foreign Passport")
		})

		it("keeps Philippine Passport when country is PH or omitted", () => {
			expect(formatGovernmentIdTypeLabel("passport", { country: "phl" })).toBe(
				"Philippine Passport"
			)
			expect(formatGovernmentIdTypeLabel("passport", { country: "PH" })).toBe("Philippine Passport")
			expect(formatGovernmentIdTypeLabel("passport")).toBe("Philippine Passport")
			expect(formatGovernmentIdTypeLabel("Philippine Passport")).toBe("Philippine Passport")
		})

		it("humanizes short HyperVerge codes without longer names", () => {
			expect(formatGovernmentIdTypeLabel("acr")).toBe("Acr")
			expect(formatGovernmentIdTypeLabel("pid")).toBe("Pid")
			expect(formatGovernmentIdTypeLabel("taxid")).toBe("Taxid")
		})

		it("humanizes unknown snake_case codes", () => {
			expect(formatGovernmentIdTypeLabel("phl_foo_bar")).toBe("Phl Foo Bar")
		})
	})

	describe("governmentIdIssuingAuthority", () => {
		it("returns DFA for Philippine Passport and null for Foreign Passport", () => {
			expect(governmentIdIssuingAuthority("Philippine Passport")).toBe("DFA")
			expect(governmentIdIssuingAuthority("Foreign Passport")).toBeNull()
			expect(governmentIdIssuingAuthority("passport")).toBe("DFA")
		})
	})

	describe("isGovernmentIdTypeWithoutExpiry", () => {
		it("treats Philippine National ID as no-expiry capable", () => {
			expect(isGovernmentIdTypeWithoutExpiry("Philippine National ID")).toBe(true)
			expect(isGovernmentIdTypeWithoutExpiry("LTO Driver's License")).toBe(false)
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
					typeLabel: "LTO Driver's License",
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
					typeLabel: "LTO Driver's License",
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
