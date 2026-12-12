import {
	countsAsPendingVerification,
	isWaitingIdentityAuditStatus,
	latestRejectionAtByUser,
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
			resolveAdminIdentityStatus({ identityStatus: "unverified" }, { identityStatus: "verified" })
		).toBe("verified")
		expect(
			resolveAdminIdentityStatus({ identityStatus: "verified" }, { identityStatus: "unverified" })
		).toBe("verified")
	})

	it("defaults to unverified when neither profile is verified/pending/failed", () => {
		expect(resolveAdminIdentityStatus(null, null)).toBe("unverified")
		expect(
			resolveAdminIdentityStatus({ identityStatus: "unverified" }, { identityStatus: "unverified" })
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

	it("excludes KYC IDs HyperVerge no longer has", () => {
		expect(
			shouldIncludeIdentityAuditTxn({
				workflowRaw: {
					workflowKind: "onboarding",
					lastReconcileSkip: "transaction_not_found",
				},
				adminStatus: "needs_review",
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

describe("isWaitingIdentityAuditStatus", () => {
	it("matches the identity-audit waiting tab", () => {
		expect(isWaitingIdentityAuditStatus("needs_review")).toBe(true)
		expect(isWaitingIdentityAuditStatus("pending")).toBe(true)
		expect(isWaitingIdentityAuditStatus("in_progress")).toBe(true)
		expect(isWaitingIdentityAuditStatus("approved")).toBe(false)
		expect(isWaitingIdentityAuditStatus("rejected")).toBe(false)
	})
})

describe("countsAsPendingVerification", () => {
	const onboarding = { workflowKind: "onboarding" }

	it("counts real needs_review rows", () => {
		expect(
			countsAsPendingVerification({
				workflowRaw: onboarding,
				adminStatus: "needs_review",
				userVerified: false,
				hvDecisionReady: false,
			})
		).toBe(true)
	})

	it("excludes orphaned HyperVerge IDs that identity-audit already hides", () => {
		expect(
			countsAsPendingVerification({
				workflowRaw: {
					workflowKind: "onboarding",
					lastReconcileSkip: "transaction_not_found",
				},
				adminStatus: "needs_review",
				userVerified: false,
				hvDecisionReady: false,
			})
		).toBe(false)
	})

	it("counts in_progress retries and hvDecisionReady rows", () => {
		expect(
			countsAsPendingVerification({
				workflowRaw: onboarding,
				adminStatus: "in_progress",
				userVerified: false,
				hvDecisionReady: false,
			})
		).toBe(true)
		expect(
			countsAsPendingVerification({
				workflowRaw: onboarding,
				adminStatus: "approved",
				userVerified: true,
				hvDecisionReady: true,
			})
		).toBe(true)
	})
})

describe("rejected users: superseded in-progress attempts", () => {
	const onboarding = { workflowKind: "onboarding" }
	const rejectedAt = new Date("2026-12-01T10:00:00Z")

	it("hides in_progress attempts started before the user's latest rejection", () => {
		expect(
			shouldIncludeIdentityAuditTxn({
				workflowRaw: onboarding,
				adminStatus: "in_progress",
				userVerified: false,
				createdAt: new Date("2026-12-01T09:00:00Z"),
				latestRejectionAt: rejectedAt,
			})
		).toBe(false)
	})

	it("keeps in_progress attempts started after the rejection (user retrying)", () => {
		expect(
			shouldIncludeIdentityAuditTxn({
				workflowRaw: onboarding,
				adminStatus: "in_progress",
				userVerified: false,
				createdAt: new Date("2026-12-02T09:00:00Z"),
				latestRejectionAt: rejectedAt,
			})
		).toBe(true)
	})

	it("keeps in_progress attempts for users with no rejection", () => {
		expect(
			shouldIncludeIdentityAuditTxn({
				workflowRaw: onboarding,
				adminStatus: "in_progress",
				userVerified: false,
				createdAt: new Date("2026-12-01T09:00:00Z"),
				latestRejectionAt: null,
			})
		).toBe(true)
	})

	it("never hides the rejected attempt itself or other decided rows", () => {
		for (const adminStatus of [
			"rejected",
			"manually_declined",
			"needs_review",
			"approved",
		] as const) {
			expect(
				shouldIncludeIdentityAuditTxn({
					workflowRaw: onboarding,
					adminStatus,
					userVerified: false,
					createdAt: new Date("2026-12-01T09:00:00Z"),
					latestRejectionAt: rejectedAt,
				})
			).toBe(true)
		}
	})
})

describe("latestRejectionAtByUser", () => {
	const d = (s: string) => new Date(s)
	it("tracks the latest rejection per user and ignores other statuses and liveness", () => {
		const map = latestRejectionAtByUser([
			{
				userId: "a",
				workflowRaw: {},
				adminStatus: "rejected",
				decidedAt: d("2026-12-01T00:00:00Z"),
			},
			{
				userId: "a",
				workflowRaw: {},
				adminStatus: "manually_declined",
				decidedAt: d("2026-12-03T00:00:00Z"),
			},
			{
				userId: "a",
				workflowRaw: {},
				adminStatus: "in_progress",
				decidedAt: d("2026-12-09T00:00:00Z"),
			},
			{
				userId: "b",
				workflowRaw: {},
				adminStatus: "approved",
				decidedAt: d("2026-12-02T00:00:00Z"),
			},
			{
				userId: "c",
				workflowRaw: { workflowKind: "liveness" },
				adminStatus: "rejected",
				decidedAt: d("2026-12-02T00:00:00Z"),
			},
		])
		expect(map.get("a")).toEqual(d("2026-12-03T00:00:00Z"))
		expect(map.has("b")).toBe(false)
		expect(map.has("c")).toBe(false)
	})
})
