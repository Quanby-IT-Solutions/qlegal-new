import { PgDialect } from "drizzle-orm/pg-core"

import {
	HypervergeRateLimitError,
	HypervergeTransactionNotFoundError,
} from "@/services/hyperverge/hyperverge-kyc-logs.service"

import { HypervergeKycReconcileService, pendingPollDue } from "./hyperverge-kyc-reconcile.service"

jest.mock("@/config/env.config", () => ({
	env: {},
}))

jest.mock("@/services/hyperverge/hyperverge-kyc-logs-retry", () => ({
	sleepMs: jest.fn(async () => undefined),
}))

jest.mock("@/services/hyperverge/hyperverge-kyc-logs.service", () => {
	class HypervergeTransactionNotFoundError extends Error {
		readonly transactionId: string
		readonly status: number
		constructor(transactionId: string, status: number, body: string) {
			super(`HyperVerge Logs API error: ${status} - ${body}`)
			this.name = "HypervergeTransactionNotFoundError"
			this.transactionId = transactionId
			this.status = status
		}
	}
	class HypervergeRateLimitError extends Error {
		readonly status = 429
		constructor(body: string) {
			super(`HyperVerge Logs API error: 429 - ${body}`)
			this.name = "HypervergeRateLimitError"
		}
	}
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

jest.mock("@repo/db/schema", () => ({
	__esModule: true,
	hypervergeTransactions: {
		id: "id",
		userId: "userId",
		deletedAt: "deletedAt",
		hvTransactionId: "hvTransactionId",
		status: "status",
		rawResponseJson: "rawResponseJson",
		sdkCallbackAt: "sdkCallbackAt",
		webhookReceivedAt: "webhookReceivedAt",
		selfieFileId: "selfieFileId",
		idImageFileId: "idImageFileId",
		ocrJson: "ocrJson",
		createdAt: "createdAt",
		updatedAt: "updatedAt",
	},
	enpProfiles: { userId: "enpUserId", identityStatus: "enpIdentityStatus" },
	clientProfiles: { userId: "clientUserId", identityStatus: "clientIdentityStatus" },
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		update: jest.fn(),
	},
}))

/** A transaction whose SDK closed but no webhook ever arrived. */
function stuckStarted(id: string, rawResponseJson: Record<string, unknown> = {}) {
	return {
		id: `${id}-row`,
		hvTransactionId: id,
		status: "started",
		rawResponseJson: { workflowKind: "onboarding", ...rawResponseJson },
		sdkCallbackAt: new Date("2026-01-01"),
		webhookReceivedAt: null,
	}
}

describe("HypervergeKycReconcileService", () => {
	const getKycLogs = jest.fn()
	const handleVerifiedJsonPayload = jest.fn()
	let mockDb: { select: jest.Mock; update: jest.Mock }
	let service: HypervergeKycReconcileService
	let updateSets: Array<{ rawResponseJson?: Record<string, unknown> }>
	let selectBatchCount: number

	function mockSelectBatches(unverifiedSuccess: unknown[], started: unknown[] = []) {
		const batches = [unverifiedSuccess, started]
		selectBatchCount = 0
		mockDb.select.mockImplementation((fields?: Record<string, unknown>) => {
			if (fields && Object.keys(fields).length === 1 && "rawResponseJson" in fields) {
				return { from: () => ({ where: () => ({ limit: async () => [] }) }) }
			}
			const rows = batches[selectBatchCount++] ?? []
			const limit = async () => rows
			const orderBy = () => ({ limit })
			const where = () => ({ orderBy, limit })
			const leftJoin = () => ({ leftJoin, where, orderBy })
			return { from: () => ({ where, leftJoin }) }
		})
	}

	beforeEach(() => {
		jest.clearAllMocks()
		mockDb = require("@/common/database/database.client").db
		updateSets = []
		mockDb.update.mockReturnValue({
			set: (values: { rawResponseJson?: Record<string, unknown> }) => {
				updateSets.push(values)
				return { where: async () => undefined }
			},
		})
		service = new HypervergeKycReconcileService(
			{ getKycLogs } as never,
			{ handleVerifiedJsonPayload } as never
		)
	})

	it("never selects needs_review rows: superadmin sync owns them", async () => {
		mockSelectBatches([], [])

		const result = await service.reconcileStuckTransactions()
		// unverified-success and started only: no needs_review query and no artifact backfill
		expect(selectBatchCount).toBe(2)
		expect(getKycLogs).not.toHaveBeenCalled()
		expect(result).toEqual({ scanned: 0, applied: 0, skipped: 0, failed: 0 })
	})

	it("skips liveness and asks HyperVerge about a started row with no local webhook", async () => {
		mockSelectBatches(
			[],
			[
				{ ...stuckStarted("live-1"), rawResponseJson: { workflowKind: "liveness" } },
				{
					id: "empty-row",
					hvTransactionId: "empty-1",
					status: "started",
					rawResponseJson: { workflowKind: "onboarding" },
					sdkCallbackAt: null,
					webhookReceivedAt: null,
				},
			]
		)
		getKycLogs.mockResolvedValue({
			status: "success",
			result: { applicationStatus: "manually_approved" },
		})

		const result = await service.reconcileStuckTransactions()
		expect(getKycLogs).toHaveBeenCalledTimes(1)
		expect(getKycLogs).toHaveBeenCalledWith("empty-1", { fresh: true, recheckReview: true })
		expect(handleVerifiedJsonPayload).toHaveBeenCalledWith(
			expect.objectContaining({
				transactionId: "empty-1",
				applicationStatus: "manually_approved",
				status: "manually_approved",
			}),
			expect.objectContaining({ decisionSource: "reconcile" })
		)
		expect(result).toEqual({ scanned: 2, applied: 1, skipped: 1, failed: 0 })
	})

	it("records a stuck row HyperVerge holds for review once, without polling it again", async () => {
		mockSelectBatches([], [stuckStarted("review-1")])
		getKycLogs.mockResolvedValue({
			status: "success",
			result: { applicationStatus: "needs_review" },
		})

		const result = await service.reconcileStuckTransactions(new Date("2026-01-02T00:00:00Z"))
		expect(getKycLogs).toHaveBeenCalledWith("review-1", { fresh: true, recheckReview: true })
		expect(handleVerifiedJsonPayload).toHaveBeenCalledWith(
			expect.objectContaining({
				transactionId: "review-1",
				applicationStatus: "needs_review",
				status: "needs_review",
			}),
			expect.objectContaining({ decisionSource: "reconcile" })
		)
		expect(result).toEqual({ scanned: 1, applied: 0, skipped: 1, failed: 0 })
		expect(updateSets[0]?.rawResponseJson).toMatchObject({
			lastReconcileSkip: "awaiting_admin_review",
			lastReconcileAttemptAt: "2026-01-02T00:00:00.000Z",
		})
	})

	it("asks HyperVerge before skipping a started row that has no local webhook", async () => {
		mockSelectBatches(
			[],
			[
				{
					id: "abandoned-row",
					hvTransactionId: "abandoned-1",
					status: "started",
					rawResponseJson: { workflowKind: "onboarding" },
					sdkCallbackAt: null,
					webhookReceivedAt: null,
				},
			]
		)
		getKycLogs.mockResolvedValue({
			status: "success",
			result: { applicationStatus: "kyc_in_progress" },
		})

		const result = await service.reconcileStuckTransactions()
		expect(getKycLogs).toHaveBeenCalledWith("abandoned-1", { fresh: true, recheckReview: true })
		expect(handleVerifiedJsonPayload).not.toHaveBeenCalled()
		expect(result).toEqual({ scanned: 1, applied: 0, skipped: 1, failed: 0 })
	})

	it("applies missed auto decisions and backfills unverified success profiles", async () => {
		mockSelectBatches(
			[
				{
					id: "stale-success",
					hvTransactionId: "success-1",
					status: "success",
					rawResponseJson: {
						workflowKind: "onboarding",
						sdkCallback: { status: "auto_approved" },
					},
					sdkCallbackAt: new Date("2026-01-01"),
					webhookReceivedAt: null,
				},
			],
			[stuckStarted("started-1"), stuckStarted("declined-1")]
		)
		getKycLogs.mockImplementation(async (id: string) => {
			if (id === "started-1") {
				return { status: "success", result: { applicationStatus: "auto_approved" } }
			}
			if (id === "declined-1") return { applicationStatus: "auto_declined" }
			return { status: "success", result: {} }
		})

		const result = await service.reconcileStuckTransactions()
		expect(handleVerifiedJsonPayload).toHaveBeenNthCalledWith(
			1,
			expect.objectContaining({
				transactionId: "success-1",
				applicationStatus: "auto_approved",
			}),
			expect.objectContaining({ decisionSource: "reconcile" })
		)
		expect(handleVerifiedJsonPayload).toHaveBeenNthCalledWith(
			2,
			expect.objectContaining({
				transactionId: "started-1",
				applicationStatus: "auto_approved",
			}),
			expect.objectContaining({ decisionSource: "reconcile" })
		)
		expect(handleVerifiedJsonPayload).toHaveBeenNthCalledWith(
			3,
			expect.objectContaining({
				transactionId: "declined-1",
				applicationStatus: "auto_declined",
			}),
			expect.objectContaining({ decisionSource: "reconcile" })
		)
		expect(result).toEqual({ scanned: 3, applied: 3, skipped: 0, failed: 0 })
	})

	it("skips HyperVerge transaction-not-found without counting as failed", async () => {
		mockSelectBatches([], [stuckStarted("missing-1")])
		getKycLogs.mockRejectedValue(
			new HypervergeTransactionNotFoundError(
				"missing-1",
				400,
				'{"error":"TransactionId not found"}'
			)
		)

		const result = await service.reconcileStuckTransactions()
		expect(handleVerifiedJsonPayload).not.toHaveBeenCalled()
		expect(result).toEqual({ scanned: 1, applied: 0, skipped: 1, failed: 0 })
		expect(mockDb.update).toHaveBeenCalled()
	})

	it("aborts the batch on HyperVerge rate limit", async () => {
		mockSelectBatches([], [stuckStarted("rl-1"), stuckStarted("next-1")])
		getKycLogs.mockRejectedValue(
			new HypervergeRateLimitError('{"message":"Requests rate limit exceeded"}')
		)

		const result = await service.reconcileStuckTransactions()
		expect(getKycLogs).toHaveBeenCalledTimes(1)
		expect(getKycLogs).toHaveBeenCalledWith("rl-1", { fresh: true, recheckReview: true })
		expect(result).toEqual({
			scanned: 2,
			applied: 0,
			skipped: 0,
			failed: 1,
			abortedForRateLimit: true,
		})
	})

	it("permanently skips when success side effects report transactionNotFound", async () => {
		mockSelectBatches([
			{
				id: "stale-success",
				hvTransactionId: "success-missing",
				status: "success",
				rawResponseJson: {
					workflowKind: "onboarding",
					sdkCallback: { status: "auto_approved" },
				},
				sdkCallbackAt: new Date("2026-01-01"),
				webhookReceivedAt: null,
			},
		])
		handleVerifiedJsonPayload.mockResolvedValue({ transactionNotFound: true })

		const result = await service.reconcileStuckTransactions()
		expect(getKycLogs).not.toHaveBeenCalled()
		expect(handleVerifiedJsonPayload).toHaveBeenCalledWith(
			expect.objectContaining({
				transactionId: "success-missing",
				applicationStatus: "auto_approved",
				status: "auto_approved",
			}),
			expect.objectContaining({ decisionSource: "reconcile" })
		)
		expect(result).toEqual({ scanned: 1, applied: 0, skipped: 1, failed: 0 })
		expect(mockDb.update).toHaveBeenCalled()
	})

	it("marks applied rows so the success backfill runs only once", async () => {
		mockSelectBatches([], [stuckStarted("approve-1")])
		getKycLogs.mockResolvedValue({
			status: "success",
			result: { applicationStatus: "auto_approved" },
		})
		handleVerifiedJsonPayload.mockResolvedValue({})

		const result = await service.reconcileStuckTransactions()
		expect(result).toEqual({ scanned: 1, applied: 1, skipped: 0, failed: 0 })
		expect(updateSets[0]?.rawResponseJson).toMatchObject({
			reconcileAppliedStatus: "success",
			lastReconcileSkip: null,
		})
	})
})

describe("pendingPollDue", () => {
	it("compares naive UTC columns against naive UTC instants", () => {
		const now = new Date("2026-09-29T03:00:00.000Z")
		const query = new PgDialect().sqlToQuery(pendingPollDue(now))
		const text = query.sql.replace(/\s+/g, " ")

		expect(text).not.toMatch(/::timestamptz(?! AT TIME ZONE 'UTC')/)
		expect(text.match(/AT TIME ZONE 'UTC'/g)).toHaveLength(3)
		expect(query.params).toEqual(
			expect.arrayContaining(["2026-09-29T03:00:00.000Z", "2026-09-15T03:00:00.000Z"])
		)
	})
})
