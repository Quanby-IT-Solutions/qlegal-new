import {
	identityProfileSetFromUpdate,
	resolveHypervergeIdentityProfileUpdate,
} from "./resolve-hyperverge-identity-profile-update"

jest.mock("@/config/env.config", () => ({
	env: { KYC_VERIFICATION_VALIDITY_DAYS: 365 },
}))

const verifiedProfile = {
	identityStatus: "verified" as const,
	identityVerifiedAt: new Date("2026-01-01T12:00:00.000Z"),
	governmentIdValidUntil: new Date("2026-07-13T12:00:00.000Z"),
	governmentIdExpiryNoticeDismissals: [] as string[],
	governmentIdExpiryNoticeSnoozeUntil: null,
	retakeCount: 0,
}

describe("resolveHypervergeIdentityProfileUpdate", () => {
	it("preserves verified identity when a re-verification attempt is cancelled", () => {
		const result = resolveHypervergeIdentityProfileUpdate("user_cancelled", verifiedProfile, {
			workflowKind: "onboarding",
			webhookReceivedAt: null,
			sdkCallbackAt: null,
			now: new Date("2026-06-30T12:00:00.000Z"),
		})
		expect(result).toEqual({ apply: false, bumpRetake: false })
	})

	it("preserves verified identity when a retake fails but KYC and government ID are still valid", () => {
		const result = resolveHypervergeIdentityProfileUpdate("auto_declined", verifiedProfile, {
			workflowKind: "onboarding",
			webhookReceivedAt: null,
			sdkCallbackAt: null,
			now: new Date("2026-06-30T12:00:00.000Z"),
		})
		expect(result).toEqual({ apply: false, bumpRetake: true })
	})

	const blockedProfile = {
		...verifiedProfile,
		identityStatus: "failed" as const,
		identityVerifiedAt: null,
	}

	it("never re-verifies from the attempt that was blocked as a duplicate identity", () => {
		const result = resolveHypervergeIdentityProfileUpdate("auto_approved", blockedProfile, {
			workflowKind: "onboarding",
			webhookReceivedAt: null,
			sdkCallbackAt: null,
			now: new Date("2026-06-30T12:00:00.000Z"),
			txnBlockedAsDuplicate: true,
		})
		expect(result).toEqual({ apply: false, bumpRetake: false })
	})

	it("lets a fresh attempt update a profile blocked by an earlier attempt and clears the block", () => {
		const now = new Date("2026-06-30T12:00:00.000Z")
		const result = resolveHypervergeIdentityProfileUpdate("auto_approved", blockedProfile, {
			workflowKind: "onboarding",
			webhookReceivedAt: null,
			sdkCallbackAt: null,
			now,
		})
		expect(result).toMatchObject({ apply: true, identityStatus: "verified" })
		if (!result.apply) throw new Error("expected apply")
		expect(identityProfileSetFromUpdate(result, now)).toMatchObject({
			identityReviewReason: null,
			identityReviewMatchedUid: null,
		})
	})

	it("clears the re-verification reason together with the expiry marker on success", () => {
		const now = new Date("2026-06-30T12:00:00.000Z")
		const result = resolveHypervergeIdentityProfileUpdate(
			"auto_approved",
			{ ...verifiedProfile, identityStatus: "unverified", identityVerifiedAt: null },
			{ workflowKind: "onboarding", webhookReceivedAt: null, sdkCallbackAt: null, now }
		)
		if (!result.apply) throw new Error("expected apply")
		expect(identityProfileSetFromUpdate(result, now)).toMatchObject({
			identityLastExpiredAt: null,
			identityReverifyReason: null,
		})
	})

	it("keeps the re-verification reason while a successful attempt waits for dedupe", () => {
		const now = new Date("2026-06-30T12:00:00.000Z")
		const result = resolveHypervergeIdentityProfileUpdate(
			"auto_approved",
			{ ...verifiedProfile, identityStatus: "unverified", identityVerifiedAt: null },
			{
				workflowKind: "onboarding",
				webhookReceivedAt: null,
				sdkCallbackAt: null,
				now,
				successPendingDedupe: true,
			}
		)
		if (!result.apply) throw new Error("expected apply")
		expect(identityProfileSetFromUpdate(result, now)).not.toHaveProperty("identityReverifyReason")
	})

	it("marks first-time verification failures as declined", () => {
		const result = resolveHypervergeIdentityProfileUpdate(
			"auto_declined",
			{
				...verifiedProfile,
				identityStatus: "unverified",
				identityVerifiedAt: null,
			},
			{
				workflowKind: "onboarding",
				webhookReceivedAt: null,
				sdkCallbackAt: null,
			}
		)
		expect(result).toMatchObject({
			apply: true,
			identityStatus: "failed",
			identityVerifiedAt: null,
			bumpRetake: true,
		})
	})

	it("sets pending when HyperVerge needs manual review", () => {
		const result = resolveHypervergeIdentityProfileUpdate("needs_review", verifiedProfile, {
			workflowKind: "onboarding",
			webhookReceivedAt: null,
			sdkCallbackAt: null,
		})
		expect(result).toMatchObject({
			apply: true,
			identityStatus: "pending",
			identityVerifiedAt: verifiedProfile.identityVerifiedAt,
		})
	})

	it("verifies identity when HyperVerge dashboard manually approves", () => {
		const now = new Date("2026-06-30T12:00:00.000Z")
		const result = resolveHypervergeIdentityProfileUpdate(
			"manually_approved",
			{
				...verifiedProfile,
				identityStatus: "pending",
			},
			{
				workflowKind: "onboarding",
				webhookReceivedAt: null,
				sdkCallbackAt: new Date("2026-06-30T11:00:00.000Z"),
				now,
			}
		)
		expect(result).toMatchObject({
			apply: true,
			identityStatus: "verified",
			identityVerifiedAt: now,
			bumpRetake: false,
		})
	})

	it("holds success as pending until dedupe promotes it", () => {
		const result = resolveHypervergeIdentityProfileUpdate(
			"auto_approved",
			{ ...verifiedProfile, identityStatus: "unverified", identityVerifiedAt: null },
			{
				workflowKind: "onboarding",
				webhookReceivedAt: null,
				sdkCallbackAt: null,
				successPendingDedupe: true,
			}
		)
		expect(result).toMatchObject({
			apply: true,
			identityStatus: "pending",
			identityVerifiedAt: null,
			clearIdentityLastExpiredAt: false,
		})
	})
})
