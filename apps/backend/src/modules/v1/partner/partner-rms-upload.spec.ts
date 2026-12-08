import { ForbiddenException, GoneException, NotFoundException } from "@nestjs/common"

import { db } from "@/common/database/database.client"

import { PartnerDocumentsService } from "./partner-documents.service"

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn() },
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
	hashPartnerSecret: (token: string) => `hash:${token}`,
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

/** Each `db.select()` chain resolves to the next queued result, whatever the chain looks like. */
function queueSelects(...results: unknown[][]) {
	const queue = [...results]
	;(db.select as jest.Mock).mockImplementation(() => {
		const next = queue.shift() ?? []
		const chain: Record<string, unknown> = {}
		for (const method of ["from", "innerJoin", "where"]) chain[method] = () => chain
		chain.limit = async () => next
		return chain
	})
}

const ctx = { userId: "user-1", activeContext: "personal" } as never
const row = (overrides: Record<string, unknown> = {}) => ({
	id: "handoff-1",
	apiKeyId: "key-1",
	fileName: "deed.pdf",
	sizeBytes: 1234,
	mime: "application/pdf",
	stagedS3Key: "partner-handoffs/key-1/rms/handoff-1/deed.pdf",
	claimedByUserId: "user-1",
	fileObjectId: "file-1",
	reviewRequestId: null,
	expiresAt: new Date(Date.now() + 60_000),
	...overrides,
})
const ACTIVE_LINK = [{ id: "link-1" }]

function setup() {
	const locks = { withLock: jest.fn((_key: string, _ttl: number, fn: () => unknown) => fn()) }
	const service = new PartnerDocumentsService(
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		locks as never,
		{} as never
	)
	const copy = jest
		.spyOn(service as never as { copyStagedFileToUser: () => unknown }, "copyStagedFileToUser")
		.mockResolvedValue("copied-file" as never)
	return { service, copy }
}

beforeEach(() => jest.clearAllMocks())

describe("PartnerDocumentsService.prepareRmsUpload", () => {
	it("returns the already imported file as the document for the claiming user", async () => {
		// initial row, row in lock, active link, attached lookup
		queueSelects([row()], [row()], ACTIVE_LINK, [], [{ id: "file-1" }])
		const { service, copy } = setup()
		await expect(service.prepareRmsUpload(ctx, "qlh_token")).resolves.toEqual({
			document: {
				fileObjectId: "file-1",
				displayName: "deed.pdf",
				sizeBytes: 1234,
				mimeType: "application/pdf",
			},
			reviewRequestId: null,
		})
		expect(copy).not.toHaveBeenCalled()
	})

	it("imports for the selected client through the secretary upload path", async () => {
		queueSelects([row()], [row()], ACTIVE_LINK, [])
		const { service, copy } = setup()
		const secretary = { userId: "user-1", role: "secretary" } as never
		await service.prepareRmsUpload(secretary, "qlh_token", "notary", "client")
		expect(copy).toHaveBeenCalledWith(
			secretary,
			expect.objectContaining({ id: "handoff-1" }),
			"notary",
			"client"
		)
	})

	it("copies the staged file when nothing was imported yet", async () => {
		queueSelects([row({ fileObjectId: null })], [row({ fileObjectId: null })], ACTIVE_LINK)
		const { service, copy } = setup()
		const result = await service.prepareRmsUpload(ctx, "qlh_token")
		expect(copy).toHaveBeenCalledTimes(1)
		expect(result.document?.fileObjectId).toBe("copied-file")
	})

	it("returns the existing review request instead of a document once the file was submitted", async () => {
		queueSelects([row()], [row()], ACTIVE_LINK, [{ reviewRequestId: "review-9" }])
		const { service } = setup()
		await expect(service.prepareRmsUpload(ctx, "qlh_token")).resolves.toEqual({
			document: null,
			reviewRequestId: "review-9",
		})
	})

	it("hides an unknown token and another user's handoff as not found", async () => {
		queueSelects([])
		await expect(setup().service.prepareRmsUpload(ctx, "qlh_forged")).rejects.toBeInstanceOf(
			NotFoundException
		)
		queueSelects([row({ claimedByUserId: "someone-else" })])
		await expect(setup().service.prepareRmsUpload(ctx, "qlh_token")).rejects.toBeInstanceOf(
			NotFoundException
		)
	})

	it("refuses an expired transfer (410)", async () => {
		const expired = row({ expiresAt: new Date(Date.now() - 1) })
		queueSelects([expired], [expired])
		await expect(setup().service.prepareRmsUpload(ctx, "qlh_token")).rejects.toBeInstanceOf(
			GoneException
		)
	})

	it("refuses when the RMS upload permission is no longer active (403)", async () => {
		queueSelects([row()], [row()], [])
		await expect(setup().service.prepareRmsUpload(ctx, "qlh_token")).rejects.toBeInstanceOf(
			ForbiddenException
		)
	})
})
