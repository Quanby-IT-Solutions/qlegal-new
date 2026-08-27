import { HypervergeKycReconcileService } from "./hyperverge-kyc-reconcile.service"

jest.mock("@/config/env.config", () => ({
	env: {},
}))

jest.mock("@/services/hyperverge/hyperverge-kyc-logs.service", () => ({
	__esModule: true,
	HypervergeKycLogsService: class HypervergeKycLogsService {},
}))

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

	function mockSelectBatches(
		needsReview: unknown[],
		unverifiedSuccess: unknown[] = [],
		started: unknown[] = [],
		missingArtifacts: unknown[] = []
	) {
		const batches = [needsReview, unverifiedSuccess, started, missingArtifacts]
		let i = 0
		mockDb.select.mockImplementation(() => {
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
		mockDb.update.mockReturnValue({
			set: () => ({
				where: async () => undefined,
			}),
		})
		service = new HypervergeKycReconcileService(
			{ getKycLogs } as never,
			{ handleVerifiedJsonPayload } as never,
			{} as never
		)
	})

	it("skips liveness, still-review, and missing application status", async () => {
		mockSelectBatches(
			[
				{
					id: "live-row",
					hvTransactionId: "live-1",
					status: "needs_review",
					rawResponseJson: { workflowKind: "liveness" },
				},
				{
					id: "review-row",
					hvTransactionId: "review-1",
					status: "needs_review",
					rawResponseJson: { workflowKind: "onboarding" },
				},
			],
			[],
			[
				{
					id: "empty-row",
					hvTransactionId: "empty-1",
					status: "started",
					rawResponseJson: { workflowKind: "onboarding" },
				},
			]
		)
		getKycLogs.mockImplementation(async (id: string) => {
			if (id === "review-1")
				return { status: "success", result: { applicationStatus: "needs_review" } }
			return { status: "success", result: {} }
		})

		const result = await service.reconcileStuckTransactions()
		expect(getKycLogs).toHaveBeenCalledTimes(2)
		expect(handleVerifiedJsonPayload).not.toHaveBeenCalled()
		expect(result).toEqual({ scanned: 3, applied: 0, skipped: 3, failed: 0 })
	})

	it("applies dashboard approve/decline and backfills unverified success profiles", async () => {
		mockSelectBatches(
			[
				{
					id: "approve-row",
					hvTransactionId: "approve-1",
					status: "needs_review",
					rawResponseJson: { workflowKind: "onboarding" },
				},
				{
					id: "decline-row",
					hvTransactionId: "decline-1",
					status: "needs_review",
					rawResponseJson: {},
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
				},
			],
			[
				{
					id: "started-row",
					hvTransactionId: "started-1",
					status: "started",
					rawResponseJson: { workflowKind: "onboarding" },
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
		expect(handleVerifiedJsonPayload).toHaveBeenCalledTimes(3)
		expect(result).toEqual({ scanned: 4, applied: 3, skipped: 1, failed: 0 })
	})
})
