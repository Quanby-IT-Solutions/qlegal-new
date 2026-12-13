import {
	HypervergeRateLimitError,
	HypervergeTransactionNotFoundError,
	type HypervergeKycLogsService,
} from "@/services/hyperverge/hyperverge-kyc-logs.service"
import { db } from "@/common/database/database.client"
import type { FilesService } from "@/modules/v1/files/files.service"

import { syncKycArtifactsFromHyperverge } from "./sync-kyc-artifacts-from-hyperverge"

jest.mock("@/config/env.config", () => ({
	env: {
		HYPERVERGE_APP_ID: "test-app-id",
		HYPERVERGE_APP_KEY: "test-app-key",
		HYPERVERGE_API_URL: "https://sgp.idv.hyperverge.co",
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		update: jest.fn(),
		insert: jest.fn(),
	},
}))

const mockDb = db as jest.Mocked<typeof db>

function chainSelect(rows: unknown[]) {
	return {
		from: jest.fn().mockReturnValue({
			where: jest.fn().mockReturnValue({
				limit: jest.fn().mockResolvedValue(rows),
			}),
		}),
	}
}

describe("syncKycArtifactsFromHyperverge", () => {
	const kycLogs = { getKycLogs: jest.fn() } as unknown as HypervergeKycLogsService
	const files = {
		uploadKycImageBuffer: jest.fn(),
		ensureKycOwnerSubOrgId: jest.fn(),
	} as unknown as FilesService

	beforeEach(() => {
		jest.clearAllMocks()
		mockDb.update.mockReturnValue({
			set: jest.fn().mockReturnValue({
				where: jest.fn().mockResolvedValue(undefined),
			}),
		} as never)
	})

	it("returns early when front file and OCR already exist", async () => {
		mockDb.select.mockReturnValueOnce(
			chainSelect([
				{
					id: "txn-1",
					idImageFileId: "front-1",
					idImageBackFileId: null,
					ocrJson: { modules: [] },
				},
			]) as never
		)

		const result = await syncKycArtifactsFromHyperverge(
			{ kycLogs, files },
			{ txnId: "txn-1", userId: "u1", hvTransactionId: "hv-1" }
		)

		expect(result).toEqual({ synced: true, frontFileId: "front-1" })
		expect(kycLogs.getKycLogs).not.toHaveBeenCalled()
	})

	it("uploads front image and persists OCR on success", async () => {
		mockDb.select.mockReturnValueOnce(
			chainSelect([
				{
					id: "txn-1",
					idImageFileId: null,
					idImageBackFileId: null,
					ocrJson: null,
				},
			]) as never
		)

		kycLogs.getKycLogs = jest.fn().mockResolvedValue({
			status: "success",
			result: {
				results: [
					{
						module: "ID Card Validation front",
						croppedDocumentImage: "https://hv.example/front.jpg",
						fieldsExtracted: { fullName: "JANE DOE" },
					},
				],
			},
		})

		const fetchSpy = jest.spyOn(
			await import("@/services/hyperverge/hyperverge-kyc-artifacts"),
			"fetchImageBufferFromUrl"
		)
		fetchSpy.mockResolvedValue({
			buffer: Buffer.from("image"),
			mime: "image/jpeg",
			extension: "jpg",
		})

		files.uploadKycImageBuffer = jest.fn().mockResolvedValue({ fileObjectId: "file-front" })
		files.ensureKycOwnerSubOrgId = jest.fn().mockResolvedValue("org-1")

		const result = await syncKycArtifactsFromHyperverge(
			{ kycLogs, files },
			{ txnId: "txn-1", userId: "u1", hvTransactionId: "hv-1" }
		)

		expect(result.synced).toBe(true)
		expect(result.frontFileId).toBe("file-front")
		expect(kycLogs.getKycLogs).toHaveBeenCalledWith("hv-1", {
			fresh: false,
			needsImageUrls: true,
			requireModules: true,
		})
		expect(files.uploadKycImageBuffer).toHaveBeenCalledWith(
			expect.objectContaining({
				subOrgId: "org-1",
				ownerUserId: "u1",
				purpose: "kyc_id",
			})
		)
		expect(mockDb.update).toHaveBeenCalled()
		const setCall = mockDb.update.mock.results[0]?.value.set as jest.Mock
		expect(setCall).toHaveBeenCalledWith(
			expect.objectContaining({
				idImageFileId: "file-front",
				ocrJson: expect.objectContaining({ hvTransactionId: "hv-1" }),
				kycArtifactsSyncedAt: expect.any(Date),
			})
		)

		fetchSpy.mockRestore()
	})

	it("stops retrying and records when HyperVerge has no transaction", async () => {
		mockDb.select.mockReturnValueOnce(
			chainSelect([
				{
					id: "txn-1",
					idImageFileId: null,
					idImageBackFileId: null,
					ocrJson: null,
					rawResponseJson: { workflowKind: "onboarding" },
				},
			]) as never
		)
		files.ensureKycOwnerSubOrgId = jest.fn().mockResolvedValue("org-1")
		kycLogs.getKycLogs = jest
			.fn()
			.mockRejectedValue(
				new HypervergeTransactionNotFoundError(
					"hv-missing",
					400,
					'{"error":"TransactionId not found"}'
				)
			)

		const result = await syncKycArtifactsFromHyperverge(
			{ kycLogs, files },
			{ txnId: "txn-1", userId: "u1", hvTransactionId: "hv-missing" }
		)

		expect(result).toEqual({ synced: false, skipReason: "transaction_not_found" })
		expect(kycLogs.getKycLogs).toHaveBeenCalledTimes(1)
		const setCall = mockDb.update.mock.results[0]?.value.set as jest.Mock
		expect(setCall).toHaveBeenCalledWith(
			expect.objectContaining({
				rawResponseJson: expect.objectContaining({
					workflowKind: "onboarding",
					lastReconcileSkip: "transaction_not_found",
					kycArtifactsUnavailable: "transaction_not_found",
				}),
			})
		)
	})

	it("reads settled Results once and gives up, since they will never gain artifacts", async () => {
		mockDb.select.mockReturnValueOnce(
			chainSelect([
				{
					id: "txn-1",
					idImageFileId: null,
					idImageBackFileId: null,
					ocrJson: null,
					rawResponseJson: { workflowKind: "onboarding" },
				},
			]) as never
		)
		files.ensureKycOwnerSubOrgId = jest.fn().mockResolvedValue("org-1")
		kycLogs.getKycLogs = jest
			.fn()
			.mockResolvedValue({ status: "success", result: { applicationStatus: "auto_approved" } })

		const result = await syncKycArtifactsFromHyperverge(
			{ kycLogs, files },
			{ txnId: "txn-1", userId: "u1", hvTransactionId: "hv-1" }
		)

		expect(result).toEqual({ synced: false })
		expect(kycLogs.getKycLogs).toHaveBeenCalledTimes(1)
		const setCall = mockDb.update.mock.results[0]?.value.set as jest.Mock
		const patch = setCall.mock.calls[0]?.[0] as { rawResponseJson: Record<string, unknown> }
		expect(patch.rawResponseJson).toMatchObject({
			kycArtifactsAttempts: 1,
			kycArtifactsUnavailable: "no_artifacts_in_results",
		})
	})

	it("gives up after the third miss so the backfill stops calling HyperVerge", async () => {
		mockDb.select.mockReturnValueOnce(
			chainSelect([
				{
					id: "txn-1",
					idImageFileId: null,
					idImageBackFileId: null,
					ocrJson: null,
					rawResponseJson: { workflowKind: "onboarding", kycArtifactsAttempts: 2 },
				},
			]) as never
		)
		files.ensureKycOwnerSubOrgId = jest.fn().mockResolvedValue("org-1")
		kycLogs.getKycLogs = jest
			.fn()
			.mockResolvedValue({ status: "success", result: { applicationStatus: "auto_approved" } })

		await syncKycArtifactsFromHyperverge(
			{ kycLogs, files },
			{ txnId: "txn-1", userId: "u1", hvTransactionId: "hv-1" }
		)

		const setCall = mockDb.update.mock.results[0]?.value.set as jest.Mock
		expect(setCall).toHaveBeenCalledWith(
			expect.objectContaining({
				rawResponseJson: expect.objectContaining({
					kycArtifactsAttempts: 3,
					kycArtifactsUnavailable: "no_artifacts_in_results",
				}),
			})
		)
	})

	it("does not call Logs when lastReconcileSkip is already transaction_not_found", async () => {
		mockDb.select.mockReturnValueOnce(
			chainSelect([
				{
					id: "txn-1",
					idImageFileId: null,
					idImageBackFileId: null,
					ocrJson: null,
					rawResponseJson: { lastReconcileSkip: "transaction_not_found" },
				},
			]) as never
		)

		const result = await syncKycArtifactsFromHyperverge(
			{ kycLogs, files },
			{ txnId: "txn-1", userId: "u1", hvTransactionId: "hv-1" }
		)

		expect(result).toEqual({ synced: false, skipReason: "transaction_not_found" })
		expect(kycLogs.getKycLogs).not.toHaveBeenCalled()
	})

	it("stores the selfie and appends the raw result for a decline, and a replay does not throw", async () => {
		mockDb.select.mockReturnValueOnce(
			chainSelect([
				{
					id: "txn-1",
					idImageFileId: null,
					idImageBackFileId: null,
					selfieFileId: null,
					ocrJson: null,
					rawResponseJson: { workflowKind: "onboarding" },
				},
			]) as never
		)
		const onConflictDoNothing = jest.fn().mockResolvedValue(undefined)
		mockDb.insert.mockReturnValue({
			values: jest.fn().mockReturnValue({ onConflictDoNothing }),
		} as never)
		files.ensureKycOwnerSubOrgId = jest.fn().mockResolvedValue("org-1")
		kycLogs.getKycLogs = jest.fn().mockResolvedValue({
			status: "success",
			result: {
				applicationStatus: "auto_declined",
				results: [
					{
						module: "ID Card Validation front",
						croppedDocumentImage: "https://hv.example/front.jpg",
						fieldsExtracted: { idType: "dl", fullName: "JANE DOE" },
					},
					{
						moduleId: "module_liveness",
						apiResponse: { result: { image: "https://hv.example/selfie.jpg" } },
					},
				],
			},
		})
		const fetchSpy = jest.spyOn(
			await import("@/services/hyperverge/hyperverge-kyc-artifacts"),
			"fetchImageBufferFromUrl"
		)
		fetchSpy.mockResolvedValue({
			buffer: Buffer.from("image"),
			mime: "image/jpeg",
			extension: "jpg",
		})
		files.uploadKycImageBuffer = jest
			.fn()
			.mockResolvedValueOnce({ fileObjectId: "file-front" })
			.mockResolvedValueOnce({ fileObjectId: "file-selfie" })

		const audit = {
			decisionKey: "auto_declined:2026-12-13T00:00:00.000Z",
			applicationStatus: "auto_declined",
			reasonHint: "face mismatch",
			mode: "decision" as const,
			swallowErrors: true,
		}
		const result = await syncKycArtifactsFromHyperverge(
			{ kycLogs, files },
			{ txnId: "txn-1", userId: "u1", hvTransactionId: "hv-1", audit }
		)

		expect(result.synced).toBe(true)
		expect(result.selfieFileId).toBe("file-selfie")
		expect(files.uploadKycImageBuffer).toHaveBeenCalledWith(
			expect.objectContaining({
				purpose: "kyc_liveness",
				originalName: expect.stringContaining("kyc-selfie"),
			})
		)
		expect(onConflictDoNothing).toHaveBeenCalled()
		const inserted = mockDb.insert.mock.results[0]?.value.values as jest.Mock
		expect(inserted).toHaveBeenCalledWith(
			expect.objectContaining({
				decisionKey: audit.decisionKey,
				applicationStatus: "auto_declined",
				rawResultJson: expect.objectContaining({ source: "hyperverge_logs" }),
			})
		)
		fetchSpy.mockRestore()
	})

	it("logs a storage failure for a decline and still returns", async () => {
		mockDb.select
			.mockReturnValueOnce(
				chainSelect([
					{
						id: "txn-1",
						idImageFileId: null,
						ocrJson: null,
						rawResponseJson: { workflowKind: "onboarding" },
					},
				]) as never
			)
			.mockReturnValueOnce(
				chainSelect([{ rawResponseJson: { workflowKind: "onboarding" } }]) as never
			)
		files.ensureKycOwnerSubOrgId = jest.fn().mockResolvedValue("org-1")
		const rateLimit = new HypervergeRateLimitError("slow down")
		kycLogs.getKycLogs = jest.fn().mockRejectedValue(rateLimit)

		const result = await syncKycArtifactsFromHyperverge(
			{ kycLogs, files },
			{
				txnId: "txn-1",
				userId: "u1",
				hvTransactionId: "hv-1",
				audit: {
					decisionKey: "auto_declined:t",
					applicationStatus: "auto_declined",
					mode: "decision",
					swallowErrors: true,
				},
			}
		)

		expect(result).toEqual({ synced: false })
		const setCall = mockDb.update.mock.results.at(-1)?.value.set as jest.Mock
		expect(setCall).toHaveBeenCalledWith(
			expect.objectContaining({
				rawResponseJson: expect.objectContaining({ kycAuditSyncError: rateLimit.message }),
			})
		)
	})
})
