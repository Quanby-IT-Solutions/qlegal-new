import { BadRequestException } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { unlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Readable } from "node:stream"
import type { Express } from "express"

import { db } from "@/common/database/database.client"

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
		enpCommissions: table,
		enpProfiles: table,
		fileObjects: table,
		fileScanJobs: table,
		quicksignProjects: table,
		subOrgs: table,
		users: table,
	}
})

jest.mock("@repo/contracts", () => {
	const ren = jest.requireActual(
		"../../../../../../packages/contracts/src/modules/v1/appointments/ren-recording-preference.ts"
	)
	return {
		canAccessRenSessionRecording: ren.canAccessRenSessionRecording,
	}
})

jest.mock("@/modules/v1/secretary/lib/secretary-can-act-for-enp", () => ({
	secretaryCanActForEnp: jest.fn().mockResolvedValue(false),
}))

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
		copyObject: jest.fn(),
		openReadStream: jest.fn(),
		getSignedGetUrl: jest.fn(),
	}
	let service: FilesService
	let insertedValues: Record<string, unknown> | undefined

	beforeEach(() => {
		jest.clearAllMocks()
		insertedValues = undefined
		mockResolveLabels.mockResolvedValue({
			orgName: "Test Firm",
			personName: "Atty. Test Enp",
		})
		service = new FilesService(storage, {
			optimizeUpload: jest.fn().mockResolvedValue(null),
			cleanupOutput: jest.fn().mockResolvedValue(undefined),
			shouldRun: jest.fn().mockReturnValue(false),
			isEnabled: jest.fn().mockReturnValue(true),
		} as never)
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

			// The stored mime travels with the id (`WN-222`): a Word document converted on
			// the way in is a PDF by the time it is stored, and the client is told which.
			expect(result).toEqual({
				fileObjectId: "file-object-id",
				mimeType: "application/pdf",
			})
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

	it("stores a firm client's open upload under the firm, not refused", async () => {
		// `WN-223`: this threw `FIRM_OPEN_POOL_MESSAGE`, which left the mobile wizard — whose
		// document step has no notary picker and so can only take this route — with no way for
		// a firm's client to attach anything at all.
		const tempPath = await createTempFile("deed.pdf", "pdf")
		try {
			mockDb.select.mockReturnValue({
				from: jest.fn().mockReturnValue({
					leftJoin: jest.fn().mockReturnValue({
						where: jest.fn().mockReturnValue({
							limit: jest
								.fn()
								.mockResolvedValue([
									{ firmSubOrgId: "firm-sub-org", kind: "firm", deletedAt: null },
								]),
						}),
					}),
				}),
			})

			const result = await service.uploadOpenDocumentForClient({
				userId: "firm-client-id",
				file: {
					path: tempPath,
					mimetype: "application/pdf",
					size: 3,
					originalname: "deed.pdf",
				} as Express.Multer.File,
			})

			expect(result.fileObjectId).toBe("file-object-id")
			// The firm's own sub-org, so the notaries who may claim it can read the bytes and
			// nobody outside the firm can.
			expect(insertedValues).toMatchObject({
				subOrgId: "firm-sub-org",
				ownerUserId: "firm-client-id",
				purpose: "appointment_attachment",
			})
			expect(storage.putObjectFromFile).toHaveBeenCalledWith(
				expect.objectContaining({ subOrgId: "firm-sub-org" })
			)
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

	// ── WN-231 ────────────────────────────────────────────────────────────────
	// The app accepts any `image/*`; Gotenberg's LibreOffice route reads five of them. The
	// rest uploaded cleanly, sat in the list looking like documents, and failed only once
	// signing began — with a notary already waiting.
	it("refuses a photo format that will never convert, and names it", async () => {
		const tempPath = await createTempFile("deed.heic", "heic")
		try {
			await expect(
				service.uploadOpenDocumentForClient({
					userId: "firm-client-id",
					file: {
						path: tempPath,
						mimetype: "image/heic",
						size: 3,
						originalname: "deed.heic",
					} as Express.Multer.File,
				})
			).rejects.toThrow(BadRequestException)

			// The format is in the message: "unsupported file type" sends the user back to
			// guess which part of the file was wrong.
			await expect(
				service.uploadOpenDocumentForClient({
					userId: "firm-client-id",
					file: {
						path: tempPath,
						mimetype: "image/heic",
						size: 3,
						originalname: "deed.heic",
					} as Express.Multer.File,
				})
			).rejects.toThrow(/HEIC/)
		} finally {
			await unlink(tempPath).catch(() => undefined)
		}
	})

	it("does not refuse a format the converter can read when it is simply down", async () => {
		// A JPEG that is still a JPEG means the converter did not answer, which is
		// transient and already has an answer: store the original and say so. Refusing it
		// would turn a Gotenberg outage into a wall of upload failures.
		const tempPath = await createTempFile("scan.jpg", "jpg")
		try {
			mockDb.select.mockReturnValue({
				from: jest.fn().mockReturnValue({
					leftJoin: jest.fn().mockReturnValue({
						where: jest.fn().mockReturnValue({
							limit: jest
								.fn()
								.mockResolvedValue([
									{ firmSubOrgId: "firm-sub-org", kind: "firm", deletedAt: null },
								]),
						}),
					}),
				}),
			})

			await expect(
				service.uploadOpenDocumentForClient({
					userId: "firm-client-id",
					file: {
						path: tempPath,
						mimetype: "image/jpeg",
						size: 3,
						originalname: "scan.jpg",
					} as Express.Multer.File,
				})
			).resolves.toBeDefined()
		} finally {
			await unlink(tempPath).catch(() => undefined)
		}
	})

	describe("combineOpenDocumentPagesForClient (MUL-2)", () => {
		const page = (id: string, overrides: Record<string, unknown> = {}) => ({
			id,
			ownerUserId: "client-id",
			mime: "application/pdf",
			virusScanStatus: "clean",
			deletedAt: null,
			...overrides,
		})
		const rowsAre = (rows: unknown[]) =>
			mockDb.select.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockResolvedValue(rows),
				}),
			})
		const onePagePdf = async (width: number) => {
			const { PDFDocument } = await import("pdf-lib")
			const doc = await PDFDocument.create()
			doc.addPage([width, 800])
			return Buffer.from(await doc.save())
		}

		it("stores one PDF of every page, in order, through the open-upload path", async () => {
			rowsAre([page("p1"), page("p2"), page("p3")])
			const widths: Record<string, number> = { p1: 300, p2: 400, p3: 500 }
			jest
				.spyOn(service, "readStoredFileBuffer")
				.mockImplementation(async (id: string) => onePagePdf(widths[id]!))
			let stored: Express.Multer.File | undefined
			let storedBytes: Buffer | undefined
			const upload = jest
				.spyOn(service, "uploadOpenDocumentForClient")
				.mockImplementation(async args => {
					stored = args.file
					const { readFile } = await import("node:fs/promises")
					storedBytes = await readFile(args.file.path)
					return { fileObjectId: "combined-id", mimeType: "application/pdf" }
				})

			const result = await service.combineOpenDocumentPagesForClient({
				userId: "client-id",
				fileObjectIds: ["p1", "p2", "p3"],
				title: "Deed of Sale",
			})

			expect(result).toEqual({
				fileObjectId: "combined-id",
				mimeType: "application/pdf",
				sourceFileObjectIds: ["p1", "p2", "p3"],
			})
			expect(upload).toHaveBeenCalledTimes(1)
			expect(stored).toMatchObject({
				mimetype: "application/pdf",
				originalname: "Deed_of_Sale.pdf",
			})
			const { PDFDocument } = await import("pdf-lib")
			const combined = await PDFDocument.load(storedBytes!)
			expect(combined.getPages().map(p => p.getWidth())).toEqual([300, 400, 500])
		})

		it("refuses a page that belongs to someone else, as not found", async () => {
			rowsAre([page("p1"), page("p2", { ownerUserId: "someone-else" })])
			await expect(
				service.combineOpenDocumentPagesForClient({
					userId: "client-id",
					fileObjectIds: ["p1", "p2"],
				})
			).rejects.toThrow("One of the pages could not be found.")
		})

		it("refuses a page that is not stored as a PDF, or failed its scan", async () => {
			rowsAre([page("p1"), page("p2", { mime: "image/jpeg" })])
			await expect(
				service.combineOpenDocumentPagesForClient({
					userId: "client-id",
					fileObjectIds: ["p1", "p2"],
				})
			).rejects.toThrow(BadRequestException)
			rowsAre([page("p1"), page("p2", { virusScanStatus: "infected" })])
			await expect(
				service.combineOpenDocumentPagesForClient({
					userId: "client-id",
					fileObjectIds: ["p1", "p2"],
				})
			).rejects.toThrow("One of the pages failed the security scan.")
		})

		it("refuses fewer than two pages, more than twenty, or a page twice", async () => {
			for (const ids of [["p1"], Array.from({ length: 21 }, (_, i) => `p${i}`), ["p1", "p1"]]) {
				await expect(
					service.combineOpenDocumentPagesForClient({ userId: "client-id", fileObjectIds: ids })
				).rejects.toThrow(BadRequestException)
			}
			expect(mockDb.select).not.toHaveBeenCalled()
		})
	})

	describe("copyReviewAttachmentToQsOriginal", () => {
		const sourceRow = {
			id: "source-file-id",
			bucket: "qlegal-documents",
			s3Key: "enp-sub-org/source-file-id/contract.pdf",
			mime: "application/pdf",
			sizeBytes: 2048,
			sha256: "source-sha",
			purpose: "appointment_attachment",
		}

		beforeEach(() => {
			mockDb.select.mockReturnValue({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([sourceRow]),
					}),
				}),
			})
		})

		it("copies inside storage and reuses the source hash and size", async () => {
			const result = await service.copyReviewAttachmentToQsOriginal({
				sourceFileId: "source-file-id",
				enpUserId: "enp-user-id",
				subOrgId: "enp-sub-org",
				displayName: "contract.pdf",
			})

			expect(result).toEqual({ fileObjectId: "file-object-id" })
			expect(storage.copyObject).toHaveBeenCalledWith(
				expect.objectContaining({
					sourceBucket: "qlegal-documents",
					sourceKey: sourceRow.s3Key,
					bucket: "qlegal-documents",
					subOrgId: "enp-sub-org",
					contentType: "application/pdf",
					key: insertedValues?.s3Key,
				})
			)
			expect(storage.openReadStream).not.toHaveBeenCalled()
			expect(storage.putObjectFromFile).not.toHaveBeenCalled()
			expect(insertedValues).toMatchObject({
				subOrgId: "enp-sub-org",
				ownerUserId: "enp-user-id",
				sizeBytes: 2048,
				sha256: "source-sha",
				purpose: "qs_original",
				virusScanStatus: "pending",
			})
		})

		it("falls back to download and re-upload when the storage copy fails", async () => {
			storage.copyObject.mockRejectedValueOnce(new Error("copy not supported"))
			storage.openReadStream.mockResolvedValueOnce({
				stream: Readable.from([Buffer.from("pdf-bytes")]),
				contentType: "application/pdf",
				contentLength: 9,
			})

			const result = await service.copyReviewAttachmentToQsOriginal({
				sourceFileId: "source-file-id",
				enpUserId: "enp-user-id",
				subOrgId: "enp-sub-org",
				displayName: "contract.pdf",
			})

			expect(result).toEqual({
				fileObjectId: "file-object-id",
				mimeType: "application/pdf",
			})
			expect(storage.putObjectFromFile).toHaveBeenCalledTimes(1)
			expect(insertedValues).toMatchObject({ purpose: "qs_original", sizeBytes: 9 })
		})
	})
})
