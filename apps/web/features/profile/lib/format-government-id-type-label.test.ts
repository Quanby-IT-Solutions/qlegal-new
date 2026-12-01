import { describe, expect, it } from "vitest"

import { formatGovernmentIdTypeLabel } from "./format-government-id-type-label"

describe("formatGovernmentIdTypeLabel", () => {
	it("maps HyperVerge codes from the PH document-type list", () => {
		expect(formatGovernmentIdTypeLabel("phl_dl")).toBe("LTO Driver's License")
		expect(formatGovernmentIdTypeLabel("ph_dl")).toBe("LTO Driver's License")
		expect(formatGovernmentIdTypeLabel("dl")).toBe("LTO Driver's License")
		expect(formatGovernmentIdTypeLabel("phl_passport")).toBe("Philippine Passport")
		expect(formatGovernmentIdTypeLabel("passport")).toBe("Philippine Passport")
		expect(formatGovernmentIdTypeLabel("postalid")).toBe("Philippine Postal ID")
		expect(formatGovernmentIdTypeLabel("sss")).toBe("Philippine SSS ID")
		expect(formatGovernmentIdTypeLabel("phl_umid")).toBe("Unified Multi-purpose ID (UMID)")
		expect(formatGovernmentIdTypeLabel("umid")).toBe("Unified Multi-purpose ID (UMID)")
		expect(formatGovernmentIdTypeLabel("voterid")).toBe("Voter's ID")
		expect(formatGovernmentIdTypeLabel("ibp")).toBe("Integrated Bar of the Philippines ID")
		expect(formatGovernmentIdTypeLabel("nbi")).toBe("NBI Clearance")
		expect(formatGovernmentIdTypeLabel("philhealth")).toBe("PhilHealth ID")
		expect(formatGovernmentIdTypeLabel("sys")).toBe("Philippine National ID")
		expect(formatGovernmentIdTypeLabel("phl_philid")).toBe("Philippine National ID")
	})

	it("labels non-PH passport OCR as Foreign Passport", () => {
		expect(formatGovernmentIdTypeLabel("passport", { country: "twn" })).toBe("Foreign Passport")
		expect(formatGovernmentIdTypeLabel("Foreign Passport")).toBe("Foreign Passport")
		expect(formatGovernmentIdTypeLabel("passport", { country: "phl" })).toBe("Philippine Passport")
	})

	it("keeps already-friendly labels", () => {
		expect(formatGovernmentIdTypeLabel("LTO Driver's License")).toBe("LTO Driver's License")
		expect(formatGovernmentIdTypeLabel("Philippine National ID")).toBe("Philippine National ID")
	})

	it("humanizes short HyperVerge codes without longer names", () => {
		expect(formatGovernmentIdTypeLabel("acr")).toBe("Acr")
		expect(formatGovernmentIdTypeLabel("pid")).toBe("Pid")
	})

	it("humanizes unknown snake_case codes", () => {
		expect(formatGovernmentIdTypeLabel("phl_foo_bar")).toBe("Phl Foo Bar")
	})

	it("returns null for empty input", () => {
		expect(formatGovernmentIdTypeLabel(null)).toBeNull()
		expect(formatGovernmentIdTypeLabel("")).toBeNull()
		expect(formatGovernmentIdTypeLabel("   ")).toBeNull()
	})
})
