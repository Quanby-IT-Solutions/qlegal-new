import { describe, expect, it } from "@jest/globals"

import { identityDeclineReasonForProfile, identityPendingKind } from "./identity-customer-fields"

describe("identity customer fields", () => {
	it("distinguishes a manual review from processing", () => {
		expect(identityPendingKind("pending", "needs_review")).toBe("manual_review")
		expect(identityPendingKind("pending", "started")).toBe("processing")
		expect(identityPendingKind("pending", null)).toBe("processing")
		expect(identityPendingKind("verified", "needs_review")).toBeNull()
	})

	it("exposes a stored code only on a decline, and treats a dedupe block as duplicate_account", () => {
		expect(
			identityDeclineReasonForProfile({
				apiIdentityStatus: "rejected",
				stored: "id_unreadable",
				identityReviewReason: null,
			})
		).toBe("id_unreadable")
		expect(
			identityDeclineReasonForProfile({
				apiIdentityStatus: "rejected",
				stored: null,
				identityReviewReason: "dedupe_match",
			})
		).toBe("duplicate_account")
		expect(
			identityDeclineReasonForProfile({
				apiIdentityStatus: "verified",
				stored: "id_expired",
				identityReviewReason: null,
			})
		).toBeNull()
		expect(
			identityDeclineReasonForProfile({
				apiIdentityStatus: "rejected",
				stored: "Selfie Validation: Liveness failed with high confidence",
				identityReviewReason: null,
			})
		).toBeNull()
	})
})
