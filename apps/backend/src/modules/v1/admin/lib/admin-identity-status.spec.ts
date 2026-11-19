import {
	resolveAdminIdentityStatus,
	shouldIncludeIdentityAuditTxn,
	userHasVerifiedIdentity,
} from "./admin-identity-status"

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

describe("shouldIncludeIdentityAuditTxn", () => {
	it("excludes liveness workflows", () => {
		expect(
			shouldIncludeIdentityAuditTxn({
				workflowRaw: { workflowKind: "liveness" },
				adminStatus: "needs_review",
				userVerified: false,
			})
		).toBe(false)
		expect(
			shouldIncludeIdentityAuditTxn({
				workflowRaw: { workflowKind: "faceauth" },
				adminStatus: "in_progress",
				userVerified: false,
			})
		).toBe(false)
	})

	it("excludes stale in_progress rows once the user is already KYC verified", () => {
		expect(
			shouldIncludeIdentityAuditTxn({
				workflowRaw: { workflowKind: "onboarding" },
				adminStatus: "in_progress",
				userVerified: true,
			})
		).toBe(false)
	})

	it("keeps real in-progress and decided KYC rows", () => {
		expect(
			shouldIncludeIdentityAuditTxn({
				workflowRaw: { workflowKind: "onboarding" },
				adminStatus: "in_progress",
				userVerified: false,
			})
		).toBe(true)
		expect(
			shouldIncludeIdentityAuditTxn({
				workflowRaw: { workflowKind: "onboarding" },
				adminStatus: "approved",
				userVerified: true,
			})
		).toBe(true)
		expect(
			shouldIncludeIdentityAuditTxn({
				workflowRaw: { workflowKind: "onboarding" },
				adminStatus: "needs_review",
				userVerified: false,
			})
		).toBe(true)
	})
})

describe("userHasVerifiedIdentity", () => {
	it("is true when either profile is verified", () => {
		expect(userHasVerifiedIdentity(null, { identityStatus: "verified" })).toBe(true)
		expect(userHasVerifiedIdentity({ identityStatus: "verified" }, null)).toBe(true)
		expect(userHasVerifiedIdentity({ identityStatus: "pending" }, null)).toBe(false)
	})
})
