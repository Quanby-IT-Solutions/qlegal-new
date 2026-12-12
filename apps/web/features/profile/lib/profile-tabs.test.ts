import { describe, expect, it } from "vitest"

import {
	getEnpJumpSections,
	jumpHashForAnchor,
	parseProfileHash,
	profileAnchorForFocus,
} from "./profile-tabs"

describe("getEnpJumpSections", () => {
	it("includes Signature only when that section is present", () => {
		expect(getEnpJumpSections().map(section => section.hash)).toEqual([
			"practice-readiness",
			"your-details",
			"consultation-booking",
			"notarial-act",
		])
		expect(getEnpJumpSections({ includeSignature: true }).map(section => section.hash)).toEqual([
			"practice-readiness",
			"your-details",
			"consultation-booking",
			"notarial-act",
			"signature",
		])
	})
})

describe("parseProfileHash", () => {
	it("accepts short hashes and heading ids, and ignores unknown values", () => {
		expect(parseProfileHash("#signature")).toBe("signature")
		expect(parseProfileHash("consultation-booking")).toBe("consultation-booking")
		expect(parseProfileHash("#enp-profile-signature")).toBe("signature")
		expect(parseProfileHash("#client-feedback")).toBeNull()
		expect(parseProfileHash("#enp-profile-feedback")).toBeNull()
		expect(parseProfileHash("#not-a-section")).toBeNull()
		expect(parseProfileHash("")).toBeNull()
		expect(parseProfileHash(null)).toBeNull()
	})
})

describe("profileAnchorForFocus and jumpHashForAnchor", () => {
	it("maps focus shortcuts to their anchors and containing jump sections", () => {
		expect(profileAnchorForFocus("kyc")).toBe("profile-kyc-verification")
		expect(jumpHashForAnchor("profile-kyc-verification")).toBe("practice-readiness")
		expect(profileAnchorForFocus("notarial")).toBe("profile-notarial-credentials")
		expect(jumpHashForAnchor("profile-notarial-credentials")).toBe("your-details")
		expect(profileAnchorForFocus("attestation")).toBe("profile-attestation-text")
		expect(jumpHashForAnchor("profile-attestation-text")).toBe("notarial-act")
		expect(profileAnchorForFocus("tokens")).toBe("profile-tokens")
		expect(jumpHashForAnchor("profile-tokens")).toBeNull()
		expect(profileAnchorForFocus("unknown")).toBeNull()
	})
})
