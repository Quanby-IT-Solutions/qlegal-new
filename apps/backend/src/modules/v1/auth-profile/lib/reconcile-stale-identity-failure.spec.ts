import { db } from "@/common/database/database.client"

import { reconcileStaleIdentityFailure } from "./reconcile-stale-identity-failure"

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		update: jest.fn(),
	},
}))

jest.mock("@/config/env.config", () => ({
	env: {},
}))

jest.mock("./government-id-expiry-validation", () => ({
	deriveGovernmentIdValidation: jest.fn(() => ({ blocked: false })),
	governmentIdValidationInputFromProfile: (row: unknown) => row,
}))

const mockDb = db as unknown as { select: jest.Mock; update: jest.Mock }

function selectReturning(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const orderBy = jest.fn().mockReturnValue({ limit })
	const where = jest.fn().mockReturnValue({ limit, orderBy })
	return { from: jest.fn().mockReturnValue({ where }) }
}

function failedEnp(identityLastExpiredAt: Date | null) {
	return {
		userId: "u1",
		identityStatus: "failed",
		identityVerifiedAt: null,
		identityLastExpiredAt,
		governmentIdValidUntil: null,
		governmentIdExpiryNoticeDismissals: [],
		governmentIdExpiryNoticeSnoozeUntil: null,
		latestHypervergeTxnId: "txn-new",
		hypervergeDedupeEnrolledAt: null,
		hypervergeDedupeUid: null,
		identityReviewReason: null,
	}
}

const oldSuccess = {
	id: "txn-old",
	userId: "u1",
	status: "success",
	rawResponseJson: {},
	webhookReceivedAt: new Date("2026-09-21T12:30:00.000Z"),
	sdkCallbackAt: null,
	createdAt: new Date("2026-09-21T12:24:00.000Z"),
	updatedAt: new Date("2026-09-21T12:30:00.000Z"),
}

describe("reconcileStaleIdentityFailure", () => {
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

	it("does not heal a failure with a success from before the identity lapsed", async () => {
		mockDb.select
			.mockReturnValueOnce(selectReturning([failedEnp(new Date("2026-09-29T07:00:00.000Z"))]))
			.mockReturnValueOnce(selectReturning([oldSuccess]))

		await expect(reconcileStaleIdentityFailure("u1")).resolves.toBe(false)
		expect(updateSets).toHaveLength(0)
	})

	it("heals a failed retake with the last success when the identity never lapsed", async () => {
		mockDb.select
			.mockReturnValueOnce(selectReturning([failedEnp(null)]))
			.mockReturnValueOnce(selectReturning([oldSuccess]))

		await expect(reconcileStaleIdentityFailure("u1")).resolves.toBe(true)
		expect(updateSets[0]).toMatchObject({
			identityStatus: "verified",
			latestHypervergeTxnId: "txn-old",
		})
	})
})
