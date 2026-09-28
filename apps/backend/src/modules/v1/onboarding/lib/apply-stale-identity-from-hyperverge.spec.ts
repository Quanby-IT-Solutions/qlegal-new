import { applyStaleIdentityFromHypervergeOutcome } from "./apply-stale-identity-from-hyperverge"

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		update: jest.fn(),
	},
}))

jest.mock("@/config/env.config", () => ({
	env: { KYC_VERIFICATION_VALIDITY_DAYS: 365 },
}))

describe("applyStaleIdentityFromHypervergeOutcome", () => {
	const mockDb = require("@/common/database/database.client").db as {
		select: jest.Mock
		update: jest.Mock
	}

	beforeEach(() => {
		jest.clearAllMocks()
		mockDb.update.mockReturnValue({
			set: () => ({
				where: async () => undefined,
			}),
		})
	})

	it("verifies a pending profile after HyperVerge manually approves", async () => {
		mockDb.select
			.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [
							{
								userId: "u1",
								identityStatus: "pending",
								identityVerifiedAt: null,
								governmentIdValidUntil: null,
								governmentIdExpiryNoticeDismissals: [],
								governmentIdExpiryNoticeSnoozeUntil: null,
								retakeCount: 0,
							},
						],
					}),
				}),
			})
			.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [],
					}),
				}),
			})

		const applied = await applyStaleIdentityFromHypervergeOutcome({
			userId: "u1",
			txnId: "txn-1",
			hyperStatus: "manually_approved",
			workflowKind: "onboarding",
			webhookReceivedAt: new Date("2026-08-14T10:00:00.000Z"),
			sdkCallbackAt: new Date("2026-08-13T21:00:00.000Z"),
			now: new Date("2026-08-15T00:00:00.000Z"),
		})

		expect(applied).toBe(true)
		expect(mockDb.update).toHaveBeenCalled()
	})

	it("does not rewrite an already verified profile", async () => {
		mockDb.select
			.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [
							{
								userId: "u1",
								identityStatus: "verified",
								identityVerifiedAt: new Date("2026-01-01T00:00:00.000Z"),
								governmentIdValidUntil: new Date("2027-01-01T00:00:00.000Z"),
								governmentIdExpiryNoticeDismissals: [],
								governmentIdExpiryNoticeSnoozeUntil: null,
								retakeCount: 0,
							},
						],
					}),
				}),
			})
			.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [],
					}),
				}),
			})

		const applied = await applyStaleIdentityFromHypervergeOutcome({
			userId: "u1",
			txnId: "txn-1",
			hyperStatus: "manually_approved",
			workflowKind: "onboarding",
			webhookReceivedAt: null,
			sdkCallbackAt: null,
		})

		expect(applied).toBe(false)
		expect(mockDb.update).not.toHaveBeenCalled()
	})

	it("does not lift a duplicate-identity block on replay", async () => {
		mockDb.select
			.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [
							{
								userId: "u1",
								identityStatus: "failed",
								identityVerifiedAt: null,
								identityReviewReason: "dedupe_match",
								governmentIdValidUntil: null,
								governmentIdExpiryNoticeDismissals: [],
								governmentIdExpiryNoticeSnoozeUntil: null,
								retakeCount: 0,
							},
						],
					}),
				}),
			})
			.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [],
					}),
				}),
			})

		const applied = await applyStaleIdentityFromHypervergeOutcome({
			userId: "u1",
			txnId: "txn-1",
			hyperStatus: "auto_approved",
			workflowKind: "onboarding",
			webhookReceivedAt: new Date("2026-08-14T10:00:00.000Z"),
			sdkCallbackAt: new Date("2026-08-13T21:00:00.000Z"),
		})

		expect(applied).toBe(false)
		expect(mockDb.update).not.toHaveBeenCalled()
	})
})
