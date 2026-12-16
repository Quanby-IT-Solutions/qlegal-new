import {
	adminKycApproveBlockFor,
	appendAdminDecisionHistory,
	isAdminKycApprovable,
	kycAttemptPredatesIdentityLapse,
} from "./admin-approve-declined-kyc"

jest.mock("@/config/env.config", () => ({ env: {} }))

const base = {
	status: "fail",
	source: "hyperverge",
	hvTransactionId: "hv-1",
	rawResponseJson: { workflowKind: "onboarding", applicationStatus: "auto_declined" },
}

describe("adminKycApproveBlockFor", () => {
	it.each(["auto_declined", "manually_declined", "declined", "rejected", "fail"])(
		"allows a %s decision",
		applicationStatus => {
			expect(
				adminKycApproveBlockFor({
					...base,
					rawResponseJson: { workflowKind: "onboarding", applicationStatus },
				})
			).toBeNull()
		}
	)

	it("refuses approved, under-review and in-progress records", () => {
		expect(adminKycApproveBlockFor({ ...base, status: "success" })).toBe("not_declined")
		expect(adminKycApproveBlockFor({ ...base, status: "needs_review" })).toBe("not_declined")
		expect(adminKycApproveBlockFor({ ...base, status: "started" })).toBe("not_declined")
		expect(
			adminKycApproveBlockFor({
				...base,
				rawResponseJson: { applicationStatus: "kyc_in_progress" },
			})
		).toBe("not_declined")
		expect(adminKycApproveBlockFor({ ...base, rawResponseJson: {} })).toBe("not_declined")
	})

	it("refuses a cancelled attempt", () => {
		expect(
			adminKycApproveBlockFor({ ...base, rawResponseJson: { applicationStatus: "user_cancelled" } })
		).toBe("cancelled_attempt")
	})

	it("refuses liveness checks, manual ID rows, rows without a HyperVerge id and blocklist hits", () => {
		expect(
			adminKycApproveBlockFor({
				...base,
				rawResponseJson: { workflowKind: "liveness", applicationStatus: "auto_declined" },
			})
		).toBe("liveness_check")
		expect(adminKycApproveBlockFor({ ...base, source: "admin_manual" })).toBe("manual_id_record")
		expect(adminKycApproveBlockFor({ ...base, hvTransactionId: null })).toBe("not_kyc_record")
		expect(
			adminKycApproveBlockFor({
				...base,
				rawResponseJson: {
					applicationStatus: "manually_declined",
					dedupeReview: { status: "rejected", blocklisted: true },
				},
			})
		).toBe("blocklisted")
		expect(isAdminKycApprovable(base)).toBe(true)
	})

	it("still allows a face-duplicate decline that is not a blocklist hit", () => {
		expect(
			adminKycApproveBlockFor({
				...base,
				rawResponseJson: {
					applicationStatus: "manually_declined",
					dedupeReview: { status: "rejected", reason: "duplicate_identity" },
				},
			})
		).toBeNull()
	})
})

describe("kycAttemptPredatesIdentityLapse", () => {
	it("is true only when the attempt began before the last identity reset", () => {
		const t = new Date("2026-12-10T00:00:00Z")
		expect(kycAttemptPredatesIdentityLapse(t, new Date("2026-12-11T00:00:00Z"))).toBe(true)
		expect(kycAttemptPredatesIdentityLapse(t, new Date("2026-12-09T00:00:00Z"))).toBe(false)
		expect(kycAttemptPredatesIdentityLapse(t, null)).toBe(false)
	})
})

describe("appendAdminDecisionHistory", () => {
	it("keeps the stored payload and earlier history entries", () => {
		const entry = {
			action: "admin_approved" as const,
			previousStatus: "fail",
			previousApplicationStatus: "manually_declined",
			previousReviewedAt: null,
			previousIdentityStatus: "failed",
			appliedStatus: "manually_approved" as const,
			actorUserId: "admin-1",
			at: "2026-12-17T00:00:00.000Z",
			reason: "ID valid on second look",
		}
		const once = appendAdminDecisionHistory({ applicationStatus: "manually_declined", x: 1 }, entry)
		expect(once).toEqual({
			applicationStatus: "manually_declined",
			x: 1,
			adminDecisionHistory: [entry],
		})
		const twice = appendAdminDecisionHistory(once, { ...entry, reason: "again" })
		expect((twice.adminDecisionHistory as unknown[]).length).toBe(2)
	})
})
