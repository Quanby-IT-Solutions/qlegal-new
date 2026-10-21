import { resolveEffectiveIdentityStatus } from "./resolve-effective-identity-status"

const profile = (identityStatus: "unverified" | "pending" | "verified" | "failed") => ({
	identityStatus,
	identityVerifiedAt: identityStatus === "verified" ? new Date("2026-01-01") : null,
	latestHypervergeTxnId: identityStatus === "pending" ? "txn-1" : null,
})

describe("resolveEffectiveIdentityStatus", () => {
	it("prefers a verified ENP identity over an unverified client identity", () => {
		expect(
			resolveEffectiveIdentityStatus({ enp: profile("verified"), client: profile("unverified") })
		).toMatchObject({
			status: "verified",
			source: "enp",
		})
	})

	it("uses a verified client identity when ENP is unverified", () => {
		expect(
			resolveEffectiveIdentityStatus({ enp: profile("unverified"), client: profile("verified") })
		).toMatchObject({
			status: "verified",
			source: "client",
		})
	})

	it("prefers pending over failed when neither profile is verified", () => {
		expect(
			resolveEffectiveIdentityStatus({ enp: profile("failed"), client: profile("pending") })
		).toMatchObject({
			status: "pending",
			source: "client",
		})
	})

	it("returns failed when neither profile is verified or pending", () => {
		expect(
			resolveEffectiveIdentityStatus({ enp: profile("failed"), client: profile("unverified") })
		).toMatchObject({
			status: "failed",
			source: "enp",
		})
	})

	it("returns unverified when both profiles are absent or unverified", () => {
		expect(resolveEffectiveIdentityStatus({ enp: profile("unverified"), client: null })).toEqual({
			status: "unverified",
			source: null,
			profile: null,
		})
	})
})
