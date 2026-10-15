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

jest.mock("./lib/sync-kyc-artifacts-from-hyperverge", () => ({
	syncKycArtifactsFromHyperverge: jest.fn(async () => ({ synced: false })),
}))

jest.mock("@/modules/v1/files/files.service", () => ({
	__esModule: true,
	FilesService: class FilesService {},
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

describe("HypervergeKycReconcileService", () => {
	const getKycLogs = jest.fn()
	const handleVerifiedJsonPayload = jest.fn()
	let mockDb: { select: jest.Mock; update: jest.Mock }
	let service: HypervergeKycReconcileService
	let updateSets: Array<{ rawResponseJson?: Record<string, unknown> }>

	function mockSelectBatches(
		needsReview: unknown[],
		unverifiedSuccess: unknown[] = [],
		started: unknown[] = [],
		missingArtifacts: unknown[] = []
	) {
		const batches = [needsReview, unverifiedSuccess, started, missingArtifacts]
		let i = 0
		mockDb.select.mockImplementation((fields?: Record<string, unknown>) => {
			if (fields && Object.keys(fields).length === 1 && "rawResponseJson" in fields) {
				return { from: () => ({ where: () => ({ limit: async () => [] }) }) }
			}
			const rows = batches[i++] ?? []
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
			{ handleVerifiedJsonPayload } as never,
			{} as never
		)
	})

	it("skips liveness and still-review; never Logs-polls abandoned started rows", async () => {
		mockSelectBatches(
			[
				{
					id: "live-row",
					hvTransactionId: "live-1",
					status: "needs_review",
					rawResponseJson: { workflowKind: "liveness" },
					sdkCallbackAt: null,
					webhookReceivedAt: null,
				},
				{
					id: "review-row",
					hvTransactionId: "review-1",
					status: "needs_review",
					rawResponseJson: { workflowKind: "onboarding" },
					sdkCallbackAt: new Date("2026-01-01"),
					webhookReceivedAt: null,
				},
			],
			[],
			[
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
		getKycLogs.mockImplementation(async (id: string) => {
			if (id === "review-1")
				return { status: "success", result: { applicationStatus: "needs_review" } }
			return { status: "success", result: {} }
		})

		const result = await service.reconcileStuckTransactions()
		expect(getKycLogs).toHaveBeenCalledTimes(1)
		expect(getKycLogs).toHaveBeenCalledWith("review-1", { fresh: true, recheckReview: true })
		expect(handleVerifiedJsonPayload).not.toHaveBeenCalled()
		expect(result).toEqual({ scanned: 3, applied: 0, skipped: 3, failed: 0 })
	})

	it("permanently skips abandoned started rows without calling Logs", async () => {
		mockSelectBatches(
			[],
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

		const result = await service.reconcileStuckTransactions()
		expect(getKycLogs).not.toHaveBeenCalled()
		expect(result).toEqual({ scanned: 1, applied: 0, skipped: 1, failed: 0 })
		expect(mockDb.update).toHaveBeenCalled()
	})

	it("applies dashboard approve/decline and backfills unverified success profiles", async () => {
		mockSelectBatches(
			[
				{
					id: "approve-row",
					hvTransactionId: "approve-1",
					status: "needs_review",
					rawResponseJson: { workflowKind: "onboarding" },
					sdkCallbackAt: new Date("2026-01-01"),
					webhookReceivedAt: null,
				},
				{
					id: "decline-row",
					hvTransactionId: "decline-1",
					status: "needs_review",
					rawResponseJson: {},
					sdkCallbackAt: new Date("2026-01-01"),
					webhookReceivedAt: null,
				},
			],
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
			[
				{
					id: "started-row",
					hvTransactionId: "started-1",
					status: "started",
					rawResponseJson: { workflowKind: "onboarding" },
					sdkCallbackAt: new Date("2026-01-01"),
					webhookReceivedAt: null,
				},
			]
		)
		getKycLogs.mockImplementation(async (id: string) => {
			if (id === "approve-1") {
				return { status: "success", result: { applicationStatus: "manually_approved" } }
			}
			if (id === "decline-1") {
				return { applicationStatus: "manually_declined" }
			}
			if (id === "started-1") {
				return { status: "success", result: { applicationStatus: "auto_approved" } }
			}
			return { status: "success", result: {} }
		})

		const result = await service.reconcileStuckTransactions()
		expect(handleVerifiedJsonPayload).toHaveBeenNthCalledWith(1, {
			transactionId: "approve-1",
			applicationStatus: "manually_approved",
			status: "manually_approved",
		})
		expect(handleVerifiedJsonPayload).toHaveBeenNthCalledWith(2, {
			transactionId: "decline-1",
			applicationStatus: "manually_declined",
			status: "manually_declined",
		})
		expect(handleVerifiedJsonPayload).toHaveBeenNthCalledWith(3, {
			transactionId: "success-1",
			applicationStatus: "auto_approved",
			status: "auto_approved",
		})
		expect(handleVerifiedJsonPayload).toHaveBeenCalledTimes(4)
		expect(result).toEqual({ scanned: 4, applied: 4, skipped: 0, failed: 0 })
	})

	it("skips HyperVerge transaction-not-found without counting as failed", async () => {
		mockSelectBatches([
			{
				id: "missing-row",
				hvTransactionId: "missing-1",
				status: "needs_review",
				rawResponseJson: { workflowKind: "onboarding" },
				sdkCallbackAt: new Date("2026-01-01"),
				webhookReceivedAt: null,
			},
		])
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

	it("aborts the batch on HyperVerge rate limit and skips artifact reconcile", async () => {
		const { syncKycArtifactsFromHyperverge } = require("./lib/sync-kyc-artifacts-from-hyperverge")
		mockSelectBatches(
			[
				{
					id: "rl-row",
					hvTransactionId: "rl-1",
					status: "needs_review",
					rawResponseJson: { workflowKind: "onboarding" },
					sdkCallbackAt: new Date("2026-01-01"),
					webhookReceivedAt: null,
				},
				{
					id: "next-row",
					hvTransactionId: "next-1",
					status: "needs_review",
					rawResponseJson: { workflowKind: "onboarding" },
					sdkCallbackAt: new Date("2026-01-01"),
					webhookReceivedAt: null,
				},
			],
			[],
			[],
			[
				{
					id: "artifact-row",
					hvTransactionId: "art-1",
					userId: "u1",
					status: "success",
					rawResponseJson: { workflowKind: "onboarding" },
				},
			]
		)
		getKycLogs.mockRejectedValue(
			new HypervergeRateLimitError('{"message":"Requests rate limit exceeded"}')
		)

		const result = await service.reconcileStuckTransactions()
		expect(getKycLogs).toHaveBeenCalledTimes(1)
		expect(getKycLogs).toHaveBeenCalledWith("rl-1", { fresh: true, recheckReview: true })
		expect(syncKycArtifactsFromHyperverge).not.toHaveBeenCalled()
		expect(result).toEqual({
			scanned: 2,
			applied: 0,
			skipped: 0,
			failed: 1,
			abortedForRateLimit: true,
		})
	})

	it("permanently skips when success side effects report transactionNotFound", async () => {
		mockSelectBatches(
			[],
			[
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
			]
		)
		handleVerifiedJsonPayload.mockResolvedValue({ transactionNotFound: true })

		const result = await service.reconcileStuckTransactions()
		expect(getKycLogs).not.toHaveBeenCalled()
		expect(handleVerifiedJsonPayload).toHaveBeenCalledWith({
			transactionId: "success-missing",
			applicationStatus: "auto_approved",
			status: "auto_approved",
		})
		expect(result).toEqual({ scanned: 1, applied: 0, skipped: 1, failed: 0 })
		expect(mockDb.update).toHaveBeenCalled()
	})

	it("backs off still-pending rows by recording the poll count", async () => {
		mockSelectBatches([
			{
				id: "pending-row",
				hvTransactionId: "pending-1",
				status: "needs_review",
				rawResponseJson: { workflowKind: "onboarding", pendingReconcilePolls: 2 },
				sdkCallbackAt: new Date("2026-01-01"),
				webhookReceivedAt: new Date("2026-01-01"),
			},
		])
		getKycLogs.mockResolvedValue({
			status: "success",
			result: { applicationStatus: "needs_review" },
		})

		const result = await service.reconcileStuckTransactions(new Date("2026-01-02T00:00:00Z"))
		expect(result).toEqual({ scanned: 1, applied: 0, skipped: 1, failed: 0 })
		expect(updateSets[0]?.rawResponseJson).toMatchObject({
			lastReconcileSkip: "still_pending",
			pendingReconcilePolls: 3,
			lastReconcileAttemptAt: "2026-01-02T00:00:00.000Z",
		})
	})

	it("marks applied rows so the success backfill runs only once", async () => {
		mockSelectBatches([
			{
				id: "approve-row",
				hvTransactionId: "approve-1",
				status: "needs_review",
				rawResponseJson: { workflowKind: "onboarding" },
				sdkCallbackAt: new Date("2026-01-01"),
				webhookReceivedAt: null,
			},
		])
		getKycLogs.mockResolvedValue({
			status: "success",
			result: { applicationStatus: "manually_approved" },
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
