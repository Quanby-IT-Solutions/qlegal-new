import { BadRequestException, ForbiddenException, HttpException } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { unlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { Express, Response } from "express"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

import { DOCUMENT_STORAGE_PLATFORM } from "./document-storage-key"
import { type FileStorageAdapter } from "./file-storage.adapter"
import { FilesService } from "./files.service"
import { resolveDocumentStorageLabels } from "./resolve-document-storage-labels"

jest.mock("./resolve-document-storage-labels", () => ({
	resolveDocumentStorageLabels: jest.fn().mockResolvedValue({
		orgName: "Test Firm",
		personName: "Atty. Test Enp",
	}),
}))

jest.mock("@repo/db/schema", () => {
	const table = new Proxy(
		{},
		{
			get: (_target, property) => String(property),
		}
	)
	return {
		appointmentDocuments: table,
		appointments: table,
		clientProfiles: table,
		commissionHearingRooms: table,
		dmConversations: table,
		dmMessages: table,
		documentReviewRequestFiles: table,
		documentReviewRequests: table,
		enpCommissionApplicationDocuments: table,
		enpCommissionApplications: table,
		enpProfiles: table,
		fileObjects: table,
		fileScanJobs: table,
		subOrgs: table,
		users: table,
	}
})

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		transaction: jest.fn(),
	},
}))

function createTempFile(name: string, bytes: string): Promise<string> {
	// randomUUID (not Date.now()) avoids same-millisecond path collisions between tests that
	// reuse the same `name` (e.g. two "template.pdf" fixtures) within this file.
	const path = join(tmpdir(), `${randomUUID()}-${name}`)
	return writeFile(path, bytes).then(() => path)
}

describe("FilesService", () => {
	const mockDb = db as unknown as {
		select: jest.Mock
		insert: jest.Mock
		transaction: jest.Mock
	}
	const mockResolveLabels = resolveDocumentStorageLabels as jest.MockedFunction<
		typeof resolveDocumentStorageLabels
	>
	const storage: jest.Mocked<FileStorageAdapter> = {
		putObjectFromFile: jest.fn(),
		openReadStream: jest.fn(),
		getSignedGetUrl: jest.fn(),
	}
	let service: FilesService
	let insertedValues: Record<string, unknown> | undefined
	const ownerContext: QlegalSessionContext = {
		userId: "file-owner-id",
		sessionId: "session-id",
		role: "client",
		subOrgIds: [],
		complianceAuditAccess: false,
	}

	function activeFile(virusScanStatus: "pending" | "clean" | "infected" | "error" | "skipped") {
		return {
			id: "file-id",
			subOrgId: "sub-org-id",
			ownerUserId: ownerContext.userId,
			bucket: "qlegal-documents" as const,
			s3Key: "sub-org-id/document.pdf",
			purpose: "appointment_attachment",
			mime: "application/pdf",
			virusScanStatus,
		}
	}

	function mockActiveFile(row: ReturnType<typeof activeFile>) {
		mockDb.select.mockReturnValue({
			from: jest.fn().mockReturnValue({
				where: jest.fn().mockReturnValue({
					limit: jest.fn().mockResolvedValue([row]),
				}),
			}),
		})
	}

	beforeEach(() => {
		jest.clearAllMocks()
		insertedValues = undefined
		mockResolveLabels.mockResolvedValue({
			orgName: "Test Firm",
			personName: "Atty. Test Enp",
		})
		service = new FilesService(storage)
		mockDb.transaction.mockImplementation(async (callback: (tx: typeof mockDb) => unknown) =>
			callback(mockDb)
		)
		mockDb.insert.mockReturnValue({
			values: jest.fn((values: Record<string, unknown>) => {
				if ("virusScanStatus" in values) insertedValues = values
				return {
					returning: jest.fn().mockResolvedValue([{ id: "file-object-id" }]),
				}
			}),
		})
	})

	it("stores legal template uploads under the ENP profile sub-org", async () => {
		const tempPath = await createTempFile("template.pdf", "pdf")
		try {
			mockDb.select.mockReturnValue({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([{ subOrgId: "enp-sub-org" }]),
					}),
				}),
			})

			const result = await service.uploadLegalTemplateForEnp({
				userId: "enp-user-id",
				file: {
					path: tempPath,
					mimetype: "application/pdf",
					size: 3,
					originalname: "template.pdf",
				} as Express.Multer.File,
			})

			expect(result).toEqual({ fileObjectId: "file-object-id" })
			expect(mockResolveLabels).toHaveBeenCalledWith({
				subOrgId: "enp-sub-org",
				preferredUserId: "enp-user-id",
			})
			expect(insertedValues).toMatchObject({
				subOrgId: "enp-sub-org",
				ownerUserId: "enp-user-id",
				bucket: "qlegal-documents",
				mime: "application/pdf",
				sizeBytes: 3,
				purpose: "legal_template_upload",
				virusScanStatus: "pending",
			})
			expect(String(insertedValues?.s3Key)).toMatch(
				new RegExp(
					`^${DOCUMENT_STORAGE_PLATFORM}/Test Firm/Atty\\. Test Enp/documents/enp-sub-org/[^/]+/template\\.pdf$`
				)
			)
			expect(storage.putObjectFromFile).toHaveBeenCalledWith(
				expect.objectContaining({
					bucket: "qlegal-documents",
					subOrgId: "enp-sub-org",
					filePath: tempPath,
					contentType: "application/pdf",
					key: insertedValues?.s3Key,
				})
			)
			expect(mockDb.transaction).toHaveBeenCalledTimes(1)
			expect(mockDb.insert).toHaveBeenCalledTimes(2)
			expect(mockDb.insert.mock.results[1]?.value.values).toHaveBeenCalledWith({
				fileObjectId: "file-object-id",
			})
		} finally {
			await unlink(tempPath).catch(() => undefined)
		}
	})

	it("rejects legal template uploads through the generic multipart path", async () => {
		const tempPath = await createTempFile("generic-template.pdf", "pdf")
		try {
			await expect(
				service.uploadMultipart({
					subOrgId: "caller-selected-sub-org",
					userId: "enp-user-id",
					file: {
						path: tempPath,
						mimetype: "application/pdf",
						size: 3,
						originalname: "generic-template.pdf",
					} as Express.Multer.File,
					rawBucket: "qlegal-documents",
					rawPurpose: "legal_template_upload",
				})
			).rejects.toThrow(BadRequestException)
		} finally {
			await unlink(tempPath).catch(() => undefined)
		}
	})

	it("rejects legal template uploads when the user has no ENP profile", async () => {
		const tempPath = await createTempFile("template.pdf", "pdf")
		try {
			mockDb.select.mockReturnValue({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([]),
					}),
				}),
			})

			await expect(
				service.uploadLegalTemplateForEnp({
					userId: "client-user-id",
					file: {
						path: tempPath,
						mimetype: "application/pdf",
						size: 3,
						originalname: "template.pdf",
					} as Express.Multer.File,
				})
			).rejects.toThrow(BadRequestException)
		} finally {
			await unlink(tempPath).catch(() => undefined)
		}
	})

	it.each([
		["pending", HttpException, 423, "FILE_SCAN_PENDING", true],
		["infected", ForbiddenException, 403, "FILE_MALWARE_DETECTED", undefined],
		["error", ForbiddenException, 403, "FILE_SCAN_ERROR", undefined],
	] as const)(
		"blocks %s files on every storage serve path",
		async (virusScanStatus, exceptionType, statusCode, code, retryable) => {
			mockActiveFile(activeFile(virusScanStatus))
			const response = { setHeader: jest.fn() } as Pick<Response, "setHeader">
			const servePaths = [
				() => service.getSignedDownloadUrl("file-id", ownerContext, 60),
				() => service.getSignedDownloadUrlForTenant("file-id", ["sub-org-id"], 60),
				() => service.getSignedDownloadUrlById("file-id", 60),
				() => service.openDownloadStream("file-id", ownerContext),
				() => service.openDownloadStreamForTenant("file-id", ["sub-org-id"]),
				() => service.openDownloadStreamById("file-id"),
				() => service.readStoredFileBuffer("file-id"),
				() => service.pipeStoredFileToResponse("file-id", response as Response),
			]

			for (const serve of servePaths) {
				const error = await serve().catch((caught: unknown) => caught)
				expect(error).toBeInstanceOf(exceptionType)
				if (!(error instanceof HttpException)) throw error
				expect(error.getStatus()).toBe(statusCode)
				expect(error.getResponse()).toMatchObject({
					code,
					...(retryable === undefined ? {} : { retryable }),
				})
			}

			expect(storage.getSignedGetUrl).not.toHaveBeenCalled()
			expect(storage.openReadStream).not.toHaveBeenCalled()
			expect(response.setHeader).not.toHaveBeenCalled()
		}
	)

	it.each(["clean", "skipped"] as const)("serves %s files", async virusScanStatus => {
		mockActiveFile(activeFile(virusScanStatus))
		storage.getSignedGetUrl.mockResolvedValue("https://storage.example.test/file")

		await expect(service.getSignedDownloadUrl("file-id", ownerContext, 60)).resolves.toEqual({
			url: "https://storage.example.test/file",
			expiresInSeconds: 60,
		})

		expect(storage.getSignedGetUrl).toHaveBeenCalledWith({
			bucket: "qlegal-documents",
			key: "sub-org-id/document.pdf",
			expiresSeconds: 60,
		})
	})

	it("allows a pending file to be served once the worker marks it clean", async () => {
		const file = activeFile("pending")
		mockActiveFile(file)

		await expect(service.getSignedDownloadUrl("file-id", ownerContext, 60)).rejects.toThrow(
			HttpException
		)

		file.virusScanStatus = "clean"
		storage.getSignedGetUrl.mockResolvedValue("https://storage.example.test/file")

		await expect(service.getSignedDownloadUrl("file-id", ownerContext, 60)).resolves.toEqual({
			url: "https://storage.example.test/file",
			expiresInSeconds: 60,
		})
	})
})
