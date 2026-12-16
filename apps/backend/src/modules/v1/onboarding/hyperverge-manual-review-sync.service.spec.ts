import { ORPCError } from "@orpc/server"

import {
	HypervergeRateLimitError,
	HypervergeTransactionNotFoundError,
} from "@/services/hyperverge/hyperverge-kyc-logs.service"

import {
	hvManualDecisionReady,
	HypervergeManualReviewSyncService,
	kycArtifactsMissing,
} from "./hyperverge-manual-review-sync.service"
import { syncKycArtifactsFromHyperverge } from "./lib/sync-kyc-artifacts-from-hyperverge"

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

jest.mock("@/modules/v1/files/files.service", () => ({
	__esModule: true,
	FilesService: class FilesService {},
}))

jest.mock("./lib/sync-kyc-artifacts-from-hyperverge", () => ({
	syncKycArtifactsFromHyperverge: jest.fn(),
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
			{ check: rateLimitCheck } as never,
			{} as never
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
			needsImageUrls: false,
			retryNotFound: true,
		})
		expect(handleVerifiedJsonPayload).toHaveBeenCalledWith(
			{
				transactionId: "hv-1",
				applicationStatus: "manually_approved",
				status: "manually_approved",
			},
			{ adminSync: true, origin: "admin_sync", keepResultsSnapshot: true, logsReady: true }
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

	it("applies a manual approval for a row previously marked transaction_not_found", async () => {
		mockTxn({
			status: "needs_review",
			rawResponseJson: {
				workflowKind: "onboarding",
				lastReconcileSkip: "transaction_not_found",
				kycArtifactsUnavailable: "transaction_not_found",
			},
		})
		getKycLogs.mockResolvedValue({
			status: "success",
			result: { applicationStatus: "manually_approved" },
		})

		await expect(service.syncFromHyperverge("txn-1", "admin-1")).resolves.toEqual({
			result: "applied",
			status: "manually_approved",
		})
		expect(getKycLogs).toHaveBeenCalledWith(
			"hv-1",
			expect.objectContaining({ retryNotFound: true })
		)
		expect(handleVerifiedJsonPayload).toHaveBeenCalledWith(
			{
				transactionId: "hv-1",
				applicationStatus: "manually_approved",
				status: "manually_approved",
			},
			{ adminSync: true, origin: "admin_sync", keepResultsSnapshot: true, logsReady: true }
		)
	})

	it("surfaces HyperVerge rate limiting as TOO_MANY_REQUESTS", async () => {
		getKycLogs.mockRejectedValue(new HypervergeRateLimitError("429"))

		await expect(service.syncFromHyperverge("txn-1", "admin-1")).rejects.toMatchObject({
			code: "TOO_MANY_REQUESTS",
		})
	})

	it("rate-limits the apply after Logs so a decline-reason confirm can follow a probe", async () => {
		getKycLogs.mockResolvedValue({
			status: "success",
			result: { applicationStatus: "manually_approved" },
		})
		rateLimitCheck.mockRejectedValueOnce(
			new ORPCError("TOO_MANY_REQUESTS", { message: "slow down" })
		)

		await expect(service.syncFromHyperverge("txn-1", "admin-1")).rejects.toMatchObject({
			code: "TOO_MANY_REQUESTS",
		})
		expect(getKycLogs).toHaveBeenCalled()
		expect(handleVerifiedJsonPayload).not.toHaveBeenCalled()
	})

	it("refuses approved cases that already have their ID images", async () => {
		mockTxn({ status: "success", idImageFileId: "file-1", ocrJson: { modules: [] } })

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

	it("asks for a decline reason before applying manually_declined", async () => {
		getKycLogs.mockResolvedValue({
			status: "success",
			result: { applicationStatus: "manually_declined" },
		})

		await expect(service.syncFromHyperverge("txn-1", "admin-1")).resolves.toEqual({
			result: "needs_decline_reason",
			status: "manually_declined",
		})
		expect(handleVerifiedJsonPayload).not.toHaveBeenCalled()
		expect(rateLimitCheck).not.toHaveBeenCalled()
		expect(auditRows).toHaveLength(0)
	})

	it.each(["face_dedupe", "plain_decline"] as const)(
		"applies manually_declined with %s",
		async manualDeclineReason => {
			getKycLogs.mockResolvedValue({
				status: "success",
				result: { applicationStatus: "manually_declined" },
			})

			await expect(
				service.syncFromHyperverge("txn-1", "admin-1", { manualDeclineReason })
			).resolves.toEqual({
				result: "applied",
				status: "manually_declined",
			})
			expect(handleVerifiedJsonPayload).toHaveBeenCalledWith(
				{
					transactionId: "hv-1",
					applicationStatus: "manually_declined",
					status: "manually_declined",
				},
				{
					adminSync: true,
					origin: "admin_sync",
					keepResultsSnapshot: true,
					logsReady: true,
					manualDeclineReason,
				}
			)
			expect(auditRows[0]).toMatchObject({
				eventType: "admin_hyperverge_review_synced",
				payload: expect.objectContaining({ manualDeclineReason }),
			})
		}
	)

	it("fetches missing ID images for an approved case with one Link KYC read", async () => {
		mockTxn({ status: "success", idImageFileId: null, ocrJson: null })
		getKycLogs.mockResolvedValue({
			status: "success",
			result: { applicationStatus: "auto_approved" },
		})
		jest.mocked(syncKycArtifactsFromHyperverge).mockResolvedValue({ synced: true })

		await expect(service.syncFromHyperverge("txn-1", "admin-1")).resolves.toEqual({
			result: "artifacts_synced",
		})
		expect(getKycLogs).toHaveBeenCalledTimes(1)
		expect(getKycLogs).toHaveBeenCalledWith("hv-1", {
			fresh: true,
			recheckReview: true,
			requireModules: true,
			storeAsDefault: true,
			needsImageUrls: true,
			retryNotFound: true,
		})
		expect(syncKycArtifactsFromHyperverge).toHaveBeenCalledWith(expect.anything(), {
			txnId: "txn-1",
			userId: "u1",
			hvTransactionId: "hv-1",
		})
		expect(handleVerifiedJsonPayload).not.toHaveBeenCalled()
		expect(auditRows[0]).toMatchObject({ eventType: "admin_hyperverge_artifacts_synced" })
	})

	it("reports when HyperVerge has no ID images for an approved case", async () => {
		mockTxn({ status: "success", idImageFileId: null, ocrJson: null })
		getKycLogs.mockResolvedValue({
			status: "success",
			result: { applicationStatus: "auto_approved" },
		})
		jest.mocked(syncKycArtifactsFromHyperverge).mockResolvedValue({ synced: false })

		await expect(service.syncFromHyperverge("txn-1", "admin-1")).resolves.toEqual({
			result: "artifacts_unavailable",
		})
	})

	it("applies a manual approval on a local in-progress transaction", async () => {
		mockTxn({ status: "started" })
		getKycLogs.mockResolvedValue({
			status: "success",
			result: { applicationStatus: "manually_approved" },
		})

		await expect(service.syncFromHyperverge("txn-1", "admin-1")).resolves.toEqual({
			result: "applied",
			status: "manually_approved",
		})
		expect(handleVerifiedJsonPayload).toHaveBeenCalledWith(
			{
				transactionId: "hv-1",
				applicationStatus: "manually_approved",
				status: "manually_approved",
			},
			{ adminSync: true, origin: "admin_sync", keepResultsSnapshot: true, logsReady: true }
		)
	})

	it("stores needs_review when HyperVerge is still reviewing an in-progress transaction", async () => {
		mockTxn({ status: "started" })
		getKycLogs.mockResolvedValue({
			status: "success",
			result: { applicationStatus: "needs_review" },
		})

		await expect(service.syncFromHyperverge("txn-1", "admin-1")).resolves.toEqual({
			result: "still_review",
			status: "needs_review",
		})
		expect(handleVerifiedJsonPayload).toHaveBeenCalled()
	})

	it("does not decline an in-progress transaction HyperVerge has not decided", async () => {
		mockTxn({ status: "started" })
		getKycLogs.mockResolvedValue({
			status: "success",
			result: { applicationStatus: "kyc_in_progress" },
		})

		await expect(service.syncFromHyperverge("txn-1", "admin-1")).resolves.toEqual({
			result: "still_review",
			status: "kyc_in_progress",
		})
		expect(handleVerifiedJsonPayload).not.toHaveBeenCalled()
	})

	it("refuses liveness transactions", async () => {
		mockTxn({ rawResponseJson: { workflowKind: "liveness" } })

		await expect(service.syncFromHyperverge("txn-1", "admin-1")).rejects.toMatchObject({
			code: "BAD_REQUEST",
		})
	})
})

describe("kycArtifactsMissing", () => {
	const base = {
		status: "success",
		hvTransactionId: "hv-1",
		idImageFileId: null,
		ocrJson: null,
		rawResponseJson: { workflowKind: "onboarding" },
	}

	it("flags approved onboarding KYC without saved ID images or OCR", () => {
		expect(kycArtifactsMissing(base)).toBe(true)
		expect(kycArtifactsMissing({ ...base, idImageFileId: "f", ocrJson: { modules: [] } })).toBe(
			false
		)
	})

	it("ignores undecided, liveness and not-found transactions", () => {
		expect(kycArtifactsMissing({ ...base, status: "needs_review" })).toBe(false)
		expect(kycArtifactsMissing({ ...base, rawResponseJson: { workflowKind: "liveness" } })).toBe(
			false
		)
		expect(
			kycArtifactsMissing({
				...base,
				rawResponseJson: { workflowKind: "onboarding", lastReconcileSkip: "transaction_not_found" },
			})
		).toBe(false)
	})
})

describe("hvManualDecisionReady", () => {
	it("is true only when a reviewer decision webhook is pending sync", () => {
		expect(hvManualDecisionReady({ hvManualDecision: { status: "manually_approved" } })).toBe(true)
		expect(hvManualDecisionReady({ workflowKind: "onboarding" })).toBe(false)
		expect(hvManualDecisionReady(null)).toBe(false)
	})
})
