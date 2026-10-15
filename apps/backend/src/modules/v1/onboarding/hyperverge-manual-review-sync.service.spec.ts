import { ORPCError } from "@orpc/server"

import {
	HypervergeRateLimitError,
	HypervergeTransactionNotFoundError,
} from "@/services/hyperverge/hyperverge-kyc-logs.service"

import {
	hvManualDecisionReady,
	HypervergeManualReviewSyncService,
} from "./hyperverge-manual-review-sync.service"

jest.mock("@/config/env.config", () => ({ env: {} }))

jest.mock("@/services/hyperverge/hyperverge-kyc-logs.service", () => {
	class HypervergeTransactionNotFoundError extends Error {
		constructor(transactionId: string) {
			super(`not found ${transactionId}`)
		}
	}
	class HypervergeRateLimitError extends Error {}
	return {
		__esModule: true,
		HypervergeKycLogsService: class HypervergeKycLogsService {},
		HypervergeTransactionNotFoundError,
		HypervergeRateLimitError,
	}
})

jest.mock("./hyperverge-webhook.service", () => ({
	__esModule: true,
	HypervergeWebhookService: class HypervergeWebhookService {},
}))

jest.mock("@/common/rate-limit/sliding-window-rate-limit.service", () => ({
	__esModule: true,
	SlidingWindowRateLimitService: class SlidingWindowRateLimitService {},
}))

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), insert: jest.fn() },
}))

describe("HypervergeManualReviewSyncService", () => {
	const mockDb = require("@/common/database/database.client").db as {
		select: jest.Mock
		insert: jest.Mock
	}
	const getKycLogs = jest.fn()
	const handleVerifiedJsonPayload = jest.fn(async () => ({}))
	const rateLimitCheck = jest.fn(async () => undefined)
	const auditRows: Record<string, unknown>[] = []
	let service: HypervergeManualReviewSyncService

	function mockTxn(overrides: Record<string, unknown> = {}) {
		mockDb.select.mockReturnValue({
			from: () => ({
				where: () => ({
					limit: async () => [
						{
							id: "txn-1",
							userId: "u1",
							hvTransactionId: "hv-1",
							status: "needs_review",
							rawResponseJson: { workflowKind: "onboarding" },
							...overrides,
						},
					],
				}),
			}),
		})
	}

	beforeEach(() => {
		jest.clearAllMocks()
		auditRows.length = 0
		mockDb.insert.mockReturnValue({
			values: async (row: Record<string, unknown>) => {
				auditRows.push(row)
			},
		})
		service = new HypervergeManualReviewSyncService(
			{ getKycLogs } as never,
			{ handleVerifiedJsonPayload } as never,
			{ check: rateLimitCheck } as never
		)
		mockTxn()
	})

	it("applies HyperVerge's reviewer decision with exactly one Logs call", async () => {
		getKycLogs.mockResolvedValue({
			status: "success",
			result: { applicationStatus: "manually_approved" },
		})

		await expect(service.syncFromHyperverge("txn-1", "admin-1")).resolves.toEqual({
			result: "applied",
			status: "manually_approved",
		})
		expect(getKycLogs).toHaveBeenCalledTimes(1)
		expect(getKycLogs).toHaveBeenCalledWith("hv-1", {
			fresh: true,
			recheckReview: true,
			requireModules: true,
			storeAsDefault: true,
		})
		expect(handleVerifiedJsonPayload).toHaveBeenCalledWith(
			{
				transactionId: "hv-1",
				applicationStatus: "manually_approved",
				status: "manually_approved",
			},
			{ adminSync: true, keepResultsSnapshot: true, logsReady: true }
		)
		expect(rateLimitCheck).toHaveBeenCalledWith(
			"hv:admin-sync:txn-1",
			expect.objectContaining({ limit: 1 })
		)
		expect(auditRows[0]).toMatchObject({
			actorUserId: "admin-1",
			eventType: "admin_hyperverge_review_synced",
			targetId: "txn-1",
		})
	})

	it("leaves the case untouched while HyperVerge still has it under review", async () => {
		getKycLogs.mockResolvedValue({
			status: "success",
			result: { applicationStatus: "needs_review" },
		})

		await expect(service.syncFromHyperverge("txn-1", "admin-1")).resolves.toEqual({
			result: "still_review",
			status: "needs_review",
		})
		expect(handleVerifiedJsonPayload).not.toHaveBeenCalled()
		expect(auditRows).toHaveLength(0)
	})

	it("reports a transaction HyperVerge does not know", async () => {
		getKycLogs.mockRejectedValue(new HypervergeTransactionNotFoundError("hv-1", 404, ""))

		await expect(service.syncFromHyperverge("txn-1", "admin-1")).resolves.toEqual({
			result: "not_found",
		})
		expect(handleVerifiedJsonPayload).not.toHaveBeenCalled()
	})

	it("surfaces HyperVerge rate limiting as TOO_MANY_REQUESTS", async () => {
		getKycLogs.mockRejectedValue(new HypervergeRateLimitError("429"))

		await expect(service.syncFromHyperverge("txn-1", "admin-1")).rejects.toMatchObject({
			code: "TOO_MANY_REQUESTS",
		})
	})

	it("does not call HyperVerge when the per-case sync limit is hit", async () => {
		rateLimitCheck.mockRejectedValueOnce(
			new ORPCError("TOO_MANY_REQUESTS", { message: "slow down" })
		)

		await expect(service.syncFromHyperverge("txn-1", "admin-1")).rejects.toMatchObject({
			code: "TOO_MANY_REQUESTS",
		})
		expect(getKycLogs).not.toHaveBeenCalled()
	})

	it("refuses cases that are not awaiting review", async () => {
		mockTxn({ status: "success" })

		await expect(service.syncFromHyperverge("txn-1", "admin-1")).rejects.toMatchObject({
			code: "BAD_REQUEST",
		})
		expect(getKycLogs).not.toHaveBeenCalled()
	})

	it("allows a decided case once a reviewer decision webhook is recorded", async () => {
		mockTxn({
			status: "fail",
			rawResponseJson: {
				workflowKind: "onboarding",
				hvManualDecision: { status: "manually_approved", at: "2026-10-15T00:00:00Z" },
			},
		})
		getKycLogs.mockResolvedValue({ result: { applicationStatus: "manually_approved" } })

		await expect(service.syncFromHyperverge("txn-1", "admin-1")).resolves.toMatchObject({
			result: "applied",
		})
	})

	it("refuses liveness transactions", async () => {
		mockTxn({ rawResponseJson: { workflowKind: "liveness" } })

		await expect(service.syncFromHyperverge("txn-1", "admin-1")).rejects.toMatchObject({
			code: "BAD_REQUEST",
		})
	})
})

describe("hvManualDecisionReady", () => {
	it("is true only when a reviewer decision webhook is pending sync", () => {
		expect(hvManualDecisionReady({ hvManualDecision: { status: "manually_approved" } })).toBe(true)
		expect(hvManualDecisionReady({ workflowKind: "onboarding" })).toBe(false)
		expect(hvManualDecisionReady(null)).toBe(false)
	})
})
