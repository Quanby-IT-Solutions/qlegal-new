import { identityStatusForProfile } from "./identity-status-for-profile"

describe("identityStatusForProfile", () => {
	it("surfaces verified when kyc_bypass is on even if the profile row is unverified", () => {
		expect(identityStatusForProfile(true, "unverified")).toBe("verified")
		expect(identityStatusForProfile(true, "pending")).toBe("verified")
		expect(identityStatusForProfile(true, "failed")).toBe("verified")
	})

	it("keeps the stored status when bypass is off", () => {
		expect(identityStatusForProfile(false, "unverified")).toBe("unverified")
		expect(identityStatusForProfile(null, "pending")).toBe("pending")
		expect(identityStatusForProfile(undefined, "verified")).toBe("verified")
	})
})
