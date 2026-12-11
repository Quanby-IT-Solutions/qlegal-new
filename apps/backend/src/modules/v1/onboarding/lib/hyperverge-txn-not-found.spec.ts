import {
	clearHypervergeTxnNotFound,
	hypervergeRecordMissing,
	isHypervergeTxnPermanentlySkipped,
	isHypervergeTxnPermanentlySkippedByHvId,
	markHypervergeTxnNotFound,
} from "./hyperverge-txn-not-found"

const mockSelectLimit = jest.fn()
const mockUpdateWhere = jest.fn()
const mockUpdateSet = jest.fn()

jest.mock("@repo/db/schema", () => ({
	hypervergeTransactions: {
		id: "id",
		hvTransactionId: "hvTransactionId",
		rawResponseJson: "rawResponseJson",
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(() => ({
			from: jest.fn(() => ({
				where: jest.fn(() => ({
					limit: (...args: unknown[]) => mockSelectLimit(...args),
				})),
			})),
		})),
		update: jest.fn(() => ({
			set: (patch: unknown) => {
				mockUpdateSet(patch)
				return {
					where: (...args: unknown[]) => mockUpdateWhere(...args),
				}
			},
		})),
	},
}))

jest.mock("drizzle-orm", () => ({
	eq: jest.fn((...args: unknown[]) => args),
}))

describe("hyperverge-txn-not-found", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("detects permanent skip from raw flags", () => {
		expect(isHypervergeTxnPermanentlySkipped({ lastReconcileSkip: "transaction_not_found" })).toBe(
			true
		)
		expect(
			isHypervergeTxnPermanentlySkipped({ kycArtifactsUnavailable: "transaction_not_found" })
		).toBe(true)
		expect(isHypervergeTxnPermanentlySkipped({ lastReconcileSkip: "error" })).toBe(false)
		expect(isHypervergeTxnPermanentlySkipped(null)).toBe(false)
	})

	it("flags HyperVerge-missing separately from other skip reasons", () => {
		expect(hypervergeRecordMissing({ lastReconcileSkip: "transaction_not_found" })).toBe(true)
		expect(hypervergeRecordMissing({ lastReconcileSkip: "still_pending" })).toBe(false)
		expect(hypervergeRecordMissing({ lastReconcileSkip: "error" })).toBe(false)
	})

	it("looks up skip by HyperVerge transaction id", async () => {
		mockSelectLimit.mockResolvedValueOnce([
			{ rawResponseJson: { lastReconcileSkip: "transaction_not_found" } },
		])
		await expect(isHypervergeTxnPermanentlySkippedByHvId("hv-1")).resolves.toBe(true)

		mockSelectLimit.mockResolvedValueOnce([])
		await expect(isHypervergeTxnPermanentlySkippedByHvId("missing")).resolves.toBe(false)
	})

	it("marks both reconcile and artifact skip flags", async () => {
		mockSelectLimit.mockResolvedValueOnce([
			{ id: "row-1", rawResponseJson: { workflowKind: "onboarding" } },
		])
		mockUpdateWhere.mockResolvedValue(undefined)

		await expect(markHypervergeTxnNotFound("hv-1")).resolves.toBe(true)
		expect(mockUpdateSet).toHaveBeenCalledWith(
			expect.objectContaining({
				rawResponseJson: expect.objectContaining({
					workflowKind: "onboarding",
					lastReconcileSkip: "transaction_not_found",
					kycArtifactsUnavailable: "transaction_not_found",
				}),
			})
		)
	})

	it("clears stale transaction_not_found markers", async () => {
		mockSelectLimit.mockResolvedValueOnce([
			{
				id: "row-1",
				rawResponseJson: {
					workflowKind: "onboarding",
					lastReconcileSkip: "transaction_not_found",
					lastReconcileSkipAt: "2026-11-24T09:58:51.375Z",
					kycArtifactsUnavailable: "transaction_not_found",
					kycArtifactsUnavailableAt: "2026-11-24T09:58:51.375Z",
				},
			},
		])
		mockUpdateWhere.mockResolvedValue(undefined)

		await expect(clearHypervergeTxnNotFound("hv-1")).resolves.toBe(true)
		expect(mockUpdateSet).toHaveBeenCalledWith(
			expect.objectContaining({
				rawResponseJson: { workflowKind: "onboarding" },
			})
		)
	})

	it("returns false when there is no not-found skip to clear", async () => {
		mockSelectLimit.mockResolvedValueOnce([
			{ id: "row-1", rawResponseJson: { workflowKind: "onboarding" } },
		])

		await expect(clearHypervergeTxnNotFound("hv-1")).resolves.toBe(false)
		expect(mockUpdateSet).not.toHaveBeenCalled()
	})
})
