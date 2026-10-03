import { applyStaleIdentityFromHypervergeOutcome } from "./apply-stale-identity-from-hyperverge"

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		update: jest.fn(),
	},
}))

jest.mock("@/config/env.config", () => ({
	env: {},
}))

describe("applyStaleIdentityFromHypervergeOutcome", () => {
	const mockDb = require("@/common/database/database.client").db as {
		select: jest.Mock
		update: jest.Mock
	}
	let updateSets: unknown[]

	beforeEach(() => {
		jest.clearAllMocks()
		updateSets = []
		mockDb.update.mockReturnValue({
			set: (patch: unknown) => {
				updateSets.push(patch)
				return { where: async () => undefined }
			},
		})
	})

	function mockUnverifiedProfile() {
		mockDb.select
			.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [
							{
								userId: "u1",
								identityStatus: "unverified",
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
	}

	const replay = (hyperStatus: string) =>
		applyStaleIdentityFromHypervergeOutcome({
			userId: "u1",
			txnId: "txn-1",
			hyperStatus,
			workflowKind: "onboarding",
			webhookReceivedAt: new Date("2026-08-14T10:00:00.000Z"),
			sdkCallbackAt: new Date("2026-08-13T21:00:00.000Z"),
			now: new Date("2026-08-15T00:00:00.000Z"),
		})

	it("moves an unverified profile to pending on auto-approval so dedupe can promote it", async () => {
		mockUnverifiedProfile()

		await expect(replay("auto_approved")).resolves.toBe(true)
		expect(updateSets[0]).toMatchObject({
			identityStatus: "pending",
			latestHypervergeTxnId: "txn-1",
		})
	})

	it("verifies right away on a reviewer's manual approval", async () => {
		mockUnverifiedProfile()

		await expect(replay("manually_approved")).resolves.toBe(true)
		expect(updateSets[0]).toMatchObject({
			identityStatus: "verified",
			latestHypervergeTxnId: "txn-1",
		})
	})

	it("does not restore a reset profile from a pre-reset KYC replay", async () => {
		mockDb.select
			.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [
							{
								userId: "u1",
								identityStatus: "unverified",
								identityVerifiedAt: null,
								identityLastExpiredAt: new Date("2026-09-29T07:00:00.000Z"),
								latestHypervergeTxnId: "txn-old",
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
			txnId: "txn-old",
			hyperStatus: "auto_approved",
			workflowKind: "onboarding",
			webhookReceivedAt: new Date("2026-09-21T12:30:00.000Z"),
			sdkCallbackAt: new Date("2026-09-21T12:25:00.000Z"),
			txnCreatedAt: new Date("2026-09-21T12:24:00.000Z"),
			now: new Date("2026-09-29T15:40:00.000Z"),
		})

		expect(applied).toBe(false)
		expect(updateSets).toHaveLength(0)
	})

	it("does not send a profile verified by this attempt back to pending", async () => {
		mockDb.select
			.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [
							{
								userId: "u1",
								identityStatus: "verified",
								identityVerifiedAt: new Date("2026-01-01T00:00:00.000Z"),
								latestHypervergeTxnId: "txn-1",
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
