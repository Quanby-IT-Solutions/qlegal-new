import { BadRequestException } from "@nestjs/common"
import { unlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { Express } from "express"

import { db } from "@/common/database/database.client"

import { FILE_STORAGE_ADAPTER, type FileStorageAdapter } from "./file-storage.adapter"
import { FilesService } from "./files.service"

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
		subOrgs: table,
		users: table,
	}
})

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
	},
}))

function createTempFile(name: string, bytes: string): Promise<string> {
	const path = join(tmpdir(), `${Date.now()}-${name}`)
	return writeFile(path, bytes).then(() => path)
}

describe("FilesService", () => {
	const mockDb = db as unknown as {
		select: jest.Mock
		insert: jest.Mock
	}
	const storage: jest.Mocked<FileStorageAdapter> = {
		putObjectFromFile: jest.fn(),
		openReadStream: jest.fn(),
		getSignedGetUrl: jest.fn(),
	}
	let service: FilesService
	let insertedValues: Record<string, unknown> | undefined

	beforeEach(() => {
		jest.clearAllMocks()
		insertedValues = undefined
		service = new FilesService(storage)
		mockDb.insert.mockReturnValue({
			values: jest.fn((values: Record<string, unknown>) => {
				insertedValues = values
				return {
					returning: jest.fn().mockResolvedValue([{ id: "file-object-id" }]),
				}
			}),
		})
	})

	it("stores legal template uploads under the ENP profile sub-org", async () => {
		const tempPath = await createTempFile("template.pdf", "pdf")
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
		expect(insertedValues).toMatchObject({
			subOrgId: "enp-sub-org",
			ownerUserId: "enp-user-id",
			bucket: "qlegal-documents",
			mime: "application/pdf",
			sizeBytes: 3,
			purpose: "legal_template_upload",
			virusScanStatus: "pending",
		})
		expect(storage.putObjectFromFile).toHaveBeenCalledWith(
			expect.objectContaining({
				bucket: "qlegal-documents",
				subOrgId: "enp-sub-org",
				filePath: tempPath,
				contentType: "application/pdf",
			})
		)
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
		await unlink(tempPath)
	})
})
