import { resolveAdminIdentityStatus } from "./admin-identity-status"

describe("resolveAdminIdentityStatus", () => {
	it("uses client KYC when there is no ENP profile", () => {
		expect(resolveAdminIdentityStatus(null, { identityStatus: "verified" })).toBe("verified")
		expect(resolveAdminIdentityStatus(undefined, { identityStatus: "pending" })).toBe("pending")
		expect(resolveAdminIdentityStatus(null, { identityStatus: "failed" })).toBe("rejected")
	})

	it("prefers verified from either profile", () => {
		expect(
			resolveAdminIdentityStatus(
				{ identityStatus: "unverified" },
				{ identityStatus: "verified" }
			)
		).toBe("verified")
		expect(
			resolveAdminIdentityStatus(
				{ identityStatus: "verified" },
				{ identityStatus: "unverified" }
			)
		).toBe("verified")
	})

	it("defaults to unverified when neither profile is verified/pending/failed", () => {
		expect(resolveAdminIdentityStatus(null, null)).toBe("unverified")
		expect(
			resolveAdminIdentityStatus(
				{ identityStatus: "unverified" },
				{ identityStatus: "unverified" }
			)
		).toBe("unverified")
	})
})
