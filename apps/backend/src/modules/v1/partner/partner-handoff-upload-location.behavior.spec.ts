import { db } from "@/common/database/database.client"

import { PartnerDocumentsService } from "./partner-documents.service"

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), update: jest.fn() },
}))
jest.mock("@/config/env.config", () => ({
	env: {},
	publicAppUrl: () => "http://localhost:3000",
}))
jest.mock("@/services/notarized-pdf/notarized-pdf-archive.service", () => ({
	NotarizedPdfArchiveService: class NotarizedPdfArchiveService {},
}))
jest.mock("@/modules/v1/document-review-requests/document-review-requests.service", () => ({
	DocumentReviewRequestsService: class DocumentReviewRequestsService {},
}))
jest.mock("@/modules/v1/files/files.service", () => ({ FilesService: class FilesService {} }))
jest.mock("@/modules/v1/files/file-buckets", () => ({
	assertMimeAllowedForPurpose: jest.fn(),
	MEETING_DOCUMENT_REQUEST_MAX_BYTES: 15 * 1024 * 1024,
}))
jest.mock("@/modules/v1/files/file-storage.adapter", () => ({
	FILE_STORAGE_ADAPTER: "FILE_STORAGE_ADAPTER",
}))
jest.mock("@/modules/v1/files/document-storage-key", () => ({
	safeOriginalFileName: (name: string) => name,
}))
jest.mock("@/modules/v1/external-api/lib/integration-api-key", () => ({
	hashPartnerSecret: jest.fn(),
}))
jest.mock("@/modules/v1/partner-webhooks/partner-webhooks.service", () => ({
	nextBackoffMs: jest.fn(),
}))
jest.mock("@/common/security/envelope-encryption", () => ({
	decryptEnvelopeString: jest.fn(),
}))
jest.mock("@/common/distributed-lock/distributed-lock.service", () => ({
	DistributedLockService: class DistributedLockService {},
}))

const ctx = { userId: "user-1", activeContext: "personal" } as never

const row = {
	id: "handoff-1",
	title: "Deed of Sale",
	note: null,
	fileName: "deed.pdf",
	stagedS3Key: "partner-handoffs/key-1/handoff-1/deed.pdf",
	sessionMode: "remote",
	claimedByUserId: null,
	claimedAt: null,
	reviewRequestId: null,
	fileObjectId: "file-1",
	expiresAt: new Date(Date.now() + 60_000),
}

describe("PartnerDocumentsService.submitHandoff upload location bypass (behavior)", () => {
	it("creates the review with the server-only skipUploadLocationCheck:true bypass, whatever the caller sends", async () => {
		;(db.select as jest.Mock).mockReturnValue({
			from: () => ({ where: () => ({ limit: async () => [row] }) }),
		})
		;(db.update as jest.Mock).mockReturnValue({ set: () => ({ where: async () => undefined }) })
		const create = jest.fn().mockResolvedValue({ id: "review-1" })
		const locks = { withLock: jest.fn((_key: string, _ttl: number, fn: () => unknown) => fn()) }
		const service = new PartnerDocumentsService(
			{} as never,
			{} as never,
			{ create } as never,
			{} as never,
			locks as never,
			{} as never
		)
		jest
			.spyOn(
				service as never as { requireUserVisibleHandoff: () => unknown },
				"requireUserVisibleHandoff"
			)
			.mockResolvedValue(row as never)

		const result = await service.submitHandoff(ctx, "qlh_token", "in_person")

		expect(result).toEqual({ reviewRequestId: "review-1" })
		expect(create).toHaveBeenCalledTimes(1)
		expect(create).toHaveBeenCalledWith(
			ctx,
			expect.objectContaining({
				title: "Deed of Sale",
				appointmentPurpose: "notarization",
				sessionMode: "in_person",
			}),
			{ skipUploadLocationCheck: true }
		)
	})
})
