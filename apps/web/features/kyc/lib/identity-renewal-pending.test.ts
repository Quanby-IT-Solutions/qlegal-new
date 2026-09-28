import { describe, expect, it } from "vitest"

import { isIdentityBlockedAsDuplicate, isIdentityRenewalPending } from "./identity-renewal-pending"

describe("isIdentityRenewalPending", () => {
	it("is true when unverified with identityLastExpiredAt set", () => {
		expect(
			isIdentityRenewalPending({
				identityStatus: "unverified",
				identityLastExpiredAt: "2026-08-08T00:00:00.000Z",
			})
		).toBe(true)
	})

	it("is false when still verified", () => {
		expect(
			isIdentityRenewalPending({
				identityStatus: "verified",
				identityLastExpiredAt: "2026-08-08T00:00:00.000Z",
			})
		).toBe(false)
	})

	it("is false when unverified but never expired before", () => {
		expect(
			isIdentityRenewalPending({
				identityStatus: "unverified",
				identityLastExpiredAt: null,
			})
		).toBe(false)
	})

	it("is false for dedupe-enrolled users (no time-based window)", () => {
		expect(
			isIdentityRenewalPending({
				identityStatus: "unverified",
				identityLastExpiredAt: "2026-08-08T00:00:00.000Z",
				identityDedupeEnrolled: true,
			})
		).toBe(false)
	})
})

describe("isIdentityBlockedAsDuplicate", () => {
	it("is true only for a dedupe_match review reason", () => {
		expect(isIdentityBlockedAsDuplicate({ identityReviewReason: "dedupe_match" })).toBe(true)
		expect(isIdentityBlockedAsDuplicate({ identityReviewReason: null })).toBe(false)
		expect(isIdentityBlockedAsDuplicate(undefined)).toBe(false)
	})
})
