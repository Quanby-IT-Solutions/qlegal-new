import { BadRequestException } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { readFile, stat, unlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Readable } from "node:stream"
import type { Express } from "express"
import { PDFDocument, PDFName } from "pdf-lib"

import { sanitizePdfForSigning } from "@repo/signing"

import { db } from "@/common/database/database.client"
import { assertEnpCanNotarize } from "@/modules/v1/appointments/lib/assert-enp-can-notarize"
import { isCtcSourceCopyLockedForViewer } from "@/modules/v1/document-review-requests/lib/ctc-download-gate"
import { secretaryCanActForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"
import { assertSameFirmOrIndependent } from "@/modules/v1/sub-orgs/lib/firm-scope"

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
		paymentIntents: table,
		presignedPdfEvidence: table,
		quicksignProjects: table,
		subOrgs: table,
		users: table,
	}
})

jest.mock("@repo/contracts", () => {
	const ren = jest.requireActual(
		"../../../../../../packages/contracts/src/modules/v1/appointments/ren-recording-preference.ts"
	)
	// Upload type sniffing and pre-signed PDF detection run on every document upload.
	const pdfInspect = jest.requireActual(
		"../../../../../../packages/contracts/src/utils/pdf-inspect.ts"
	)
	return {
		...pdfInspect,
		canAccessRenSessionRecording: ren.canAccessRenSessionRecording,
	}
})

jest.mock("@/modules/v1/appointments/lib/assert-enp-can-notarize", () => ({
	...jest.requireActual("@/modules/v1/appointments/lib/assert-enp-can-notarize"),
	assertEnpCanNotarize: jest.fn().mockResolvedValue(undefined),
}))

jest.mock("@/modules/v1/document-review-requests/lib/ctc-download-gate", () => ({
	isCtcSourceCopyLockedForViewer: jest.fn().mockResolvedValue(false),
}))

jest.mock("@/modules/v1/secretary/lib/secretary-can-act-for-enp", () => ({
	secretaryCanActForEnp: jest.fn().mockResolvedValue(false),
}))

jest.mock("@/modules/v1/sub-orgs/lib/firm-scope", () => ({
	...jest.requireActual("@/modules/v1/sub-orgs/lib/firm-scope"),
	assertSameFirmOrIndependent: jest.fn().mockResolvedValue(undefined),
}))

jest.mock("@/config/env.config", () => ({
	env: new Proxy(
		{ NODE_ENV: "test" },
		{ get: (target, key) => (key in target ? target[key as keyof typeof target] : undefined) }
	),
	publicAppUrl: () => "http://localhost:3000",
}))

// The admin upload path loads these on use; mocked so the commit/read split can be driven.
jest.mock("@/modules/v1/admin/lib/enp-commission-certificates", () => ({
	approveCommissionCertificateUploadedForUser: jest.fn(),
	getEnpCommissionCertificate: jest.fn(),
	loadAdminCertificateUploadTarget: jest.fn(),
}))
jest.mock("@/modules/v1/admin/lib/enp-commission-admin-upload-notice", () => ({
	deliverEnpCommissionAdminUploadNotice: jest.fn(),
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
		transaction: jest.fn(),
		delete: jest.fn(),
	},
}))

function createTempFile(name: string, bytes: string): Promise<string> {
	// randomUUID (not Date.now()) avoids same-millisecond path collisions between tests that
	// reuse the same `name` (e.g. two "template.pdf" fixtures) within this file.
	const path = join(tmpdir(), `${randomUUID()}-${name}`)
	return writeFile(path, bytes).then(() => path)
}

describe("FilesService", () => {
	// Real file hashing in uploadMultipart can exceed Jest's 5s limit during a full pre-push run.
	jest.setTimeout(20_000)

	const mockDb = db as unknown as {
		select: jest.Mock
		insert: jest.Mock
		update: jest.Mock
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
		deleteObject: jest.fn(),
	}
	let service: FilesService
	let insertedValues: Record<string, unknown> | undefined

	beforeEach(() => {
		jest.clearAllMocks()
		storage.putObjectFromFile.mockImplementation(async () => undefined)
		insertedValues = undefined
		mockResolveLabels.mockResolvedValue({
			orgName: "Test Firm",
			personName: "Atty. Test Enp",
		})
		service = new FilesService(
			storage,
			{
				optimizeUpload: jest.fn().mockResolvedValue(null),
				cleanupOutput: jest.fn().mockResolvedValue(undefined),
				shouldRun: jest.fn().mockReturnValue(false),
				isEnabled: jest.fn().mockReturnValue(true),
			} as never,
			{ rememberUploadedProof: jest.fn() } as never
		)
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
		mockDb.update.mockReturnValue({
			set: jest.fn().mockReturnValue({
				where: jest.fn().mockResolvedValue(undefined),
			}),
		})
	})

	it("writes the sealed PDF on the caller transaction and deletes the temp file", async () => {
		const batches: Record<string, unknown>[] = []
		mockDb.insert.mockReturnValue({
			values: jest.fn((values: Record<string, unknown>) => {
				batches.push(values)
				return {
					returning: jest.fn().mockResolvedValue([{ id: "sealed-file" }]),
				}
			}),
		})
		let storedPath = ""
		storage.putObjectFromFile.mockImplementation(async params => {
			storedPath = params.filePath
		})

		const result = await service.uploadNotarizedPdfBuffer({
			subOrgId: "org-1",
			ownerUserId: "enp-1",
			buffer: Buffer.from("%PDF-1.4 sealed"),
			originalName: "Local acknowledgment",
			tx: { insert: mockDb.insert },
		})

		expect(result).toEqual({ fileObjectId: "sealed-file" })
		expect(mockDb.transaction).not.toHaveBeenCalled()
		expect(batches[0]).toMatchObject({
			subOrgId: "org-1",
			ownerUserId: "enp-1",
			purpose: "qs_signed",
			mime: "application/pdf",
		})
		expect(batches[0]?.createdAt).toBeInstanceOf(Date)
		expect(batches[1]).toMatchObject({ fileObjectId: "sealed-file" })
		expect(batches[1]?.availableAt).toBeInstanceOf(Date)
		expect(batches[1]?.createdAt).toBeInstanceOf(Date)
		expect(batches[1]?.updatedAt).toBeInstanceOf(Date)
		await expect(stat(storedPath)).rejects.toThrow()
	})

	it("deletes the sealed PDF temp file when storage fails before the row insert", async () => {
		let storedPath = ""
		storage.putObjectFromFile.mockImplementation(async params => {
			storedPath = params.filePath
			throw new Error("disk failed")
		})

		await expect(
			service.uploadNotarizedPdfBuffer({
				subOrgId: "org-1",
				ownerUserId: "enp-1",
				buffer: Buffer.from("%PDF-1.4 sealed"),
				originalName: "Local acknowledgment",
				tx: { insert: mockDb.insert },
			})
		).rejects.toThrow("disk failed")
		expect(mockDb.insert).not.toHaveBeenCalled()
		await expect(stat(storedPath)).rejects.toThrow()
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

	describe("QuickSign originals are sanitized at upload (QUA-629)", () => {
		const FIXTURES = join(
			__dirname,
			"../../../../../../packages/signing/src/__fixtures__/pdf-structure"
		)
		const fixtureBytes = (name: string) => readFileSync(join(FIXTURES, `${name}.pdf`))

		async function upload(bytes: Buffer, purpose = "qs_original") {
			const tempPath = join(tmpdir(), `${randomUUID()}-original.pdf`)
			await writeFile(tempPath, bytes)
			let stored: Buffer | undefined
			storage.putObjectFromFile.mockImplementation(async ({ filePath }) => {
				stored = await readFile(filePath)
			})
			const outcome = await service
				.uploadMultipart({
					subOrgId: "enp-sub-org",
					userId: "enp-user-id",
					file: {
						path: tempPath,
						mimetype: "application/pdf",
						size: bytes.length,
						originalname: "original.pdf",
					} as Express.Multer.File,
					rawBucket: "qlegal-documents",
					rawPurpose: purpose,
				})
				.then(
					result => ({ result, error: null as unknown }),
					(error: unknown) => ({ result: null, error })
				)
			const tempLeft = await stat(tempPath).then(
				() => true,
				() => false
			)
			return { ...outcome, stored, tempLeft }
		}

		it("stores the repaired bytes, and the row records their size", async () => {
			const raw = fixtureBytes("pages-xref-points-at-info-byterange-text")
			const { result, stored, error } = await upload(raw)
			expect(error).toBeNull()
			expect(result).toEqual({ fileObjectId: "file-object-id" })
			expect(stored).toBeDefined()
			expect(stored!.equals(raw)).toBe(false)
			// What was stored is what the preview, the backdrop and Complete read.
			const again = await sanitizePdfForSigning(new Uint8Array(raw))
			expect(Buffer.from(again.bytes).equals(stored!)).toBe(true)
			expect(insertedValues).toMatchObject({ purpose: "qs_original", sizeBytes: stored!.length })
		})

		it("refuses an encrypted PDF with a 400, PDF_ENCRYPTED and a user message, and stores nothing", async () => {
			const doc = await PDFDocument.create()
			doc.addPage([200, 200])
			doc.context.trailerInfo.Encrypt = doc.context.register(
				doc.context.obj({ Filter: PDFName.of("Standard"), V: 1, R: 2, P: -4 })
			)
			const { error, tempLeft } = await upload(
				Buffer.from(await doc.save({ useObjectStreams: false }))
			)
			expect(error).toBeInstanceOf(BadRequestException)
			expect((error as BadRequestException).getStatus()).toBe(400)
			expect((error as BadRequestException).getResponse()).toEqual({
				code: "PDF_ENCRYPTED",
				message: expect.stringMatching(/password-protected or encrypted/i),
			})
			expect(storage.putObjectFromFile).not.toHaveBeenCalled()
			expect(mockDb.transaction).not.toHaveBeenCalled()
			expect(tempLeft).toBe(false)
		})

		it("refuses a corrupt PDF with a 400, PDF_UNREADABLE, and none of the parser's wording", async () => {
			const { error } = await upload(fixtureBytes("garbage-trailer-after-eof"))
			expect(error).toBeInstanceOf(BadRequestException)
			const body = (error as BadRequestException).getResponse() as { code: string; message: string }
			expect(body.code).toBe("PDF_UNREADABLE")
			expect(body.message).toMatch(/could not be read as a PDF/i)
			expect(body.message).not.toMatch(/Failed to|offset|Expected next byte/i)
			expect(storage.putObjectFromFile).not.toHaveBeenCalled()
		})

		it("leaves other purposes untouched", async () => {
			const raw = fixtureBytes("pages-xref-points-at-info")
			const { stored, error } = await upload(raw, "appointment_attachment")
			expect(error).toBeNull()
			expect(stored!.equals(raw)).toBe(true)
		})
	})

	it("accepts recording_extension_proof through multipart upload", async () => {
		const tempPath = await createTempFile("extension-receipt.pdf", "pdf")
		try {
			const result = await service.uploadMultipart({
				subOrgId: "client-sub-org",
				userId: "client-user-id",
				file: {
					path: tempPath,
					mimetype: "application/pdf",
					size: 3,
					originalname: "extension-receipt.pdf",
				} as Express.Multer.File,
				rawBucket: "qlegal-documents",
				rawPurpose: "recording_extension_proof",
			})

			expect(result).toEqual({ fileObjectId: "file-object-id" })
			expect(insertedValues).toMatchObject({
				subOrgId: "client-sub-org",
				ownerUserId: "client-user-id",
				bucket: "qlegal-documents",
				mime: "application/pdf",
				sizeBytes: 3,
				purpose: "recording_extension_proof",
				virusScanStatus: "pending",
			})
			expect(storage.putObjectFromFile).toHaveBeenCalledWith(
				expect.objectContaining({
					bucket: "qlegal-documents",
					subOrgId: "client-sub-org",
					filePath: tempPath,
					contentType: "application/pdf",
					key: insertedValues?.s3Key,
				})
			)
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

	describe("uploadQreditPurchaseProof", () => {
		const proofFile = {
			path: "/tmp/unused.pdf",
			mimetype: "application/pdf",
			size: 3,
			originalname: "receipt.pdf",
		} as Express.Multer.File

		function mockIntentSelect(
			intent:
				| {
						userId: string
						purpose: string
						provider: string
						status: string
				  }
				| undefined
		) {
			mockDb.select.mockReturnValue({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue(intent ? [intent] : []),
					}),
				}),
			})
		}

		it("rejects intents that are not Quanby bank transfers", async () => {
			mockIntentSelect({
				userId: "enp-user-id",
				purpose: "meeting_session",
				provider: "external",
				status: "pending",
			})

			await expect(
				service.uploadQreditPurchaseProof({
					userId: "enp-user-id",
					paymentIntentId: "pi-1",
					file: proofFile,
				})
			).rejects.toThrow("This purchase does not accept proof of payment")
		})

		it("accepts a pending postpaid statement bank transfer", async () => {
			mockIntentSelect({
				userId: "enp-user-id",
				purpose: "postpaid_statement",
				provider: "external",
				status: "pending",
			})
			jest
				.spyOn(
					service as unknown as { resolveUploaderSubOrgId: (userId: string) => Promise<string> },
					"resolveUploaderSubOrgId"
				)
				.mockResolvedValue("enp-sub-org")
			jest.spyOn(service, "uploadMultipart").mockResolvedValue({ fileObjectId: "proof-file-id" })

			await expect(
				service.uploadQreditPurchaseProof({
					userId: "enp-user-id",
					paymentIntentId: "pi-statement",
					file: proofFile,
				})
			).resolves.toEqual({ fileObjectId: "proof-file-id" })

			expect(service.uploadMultipart).toHaveBeenCalledWith(
				expect.objectContaining({
					subOrgId: "enp-sub-org",
					userId: "enp-user-id",
					rawPurpose: "qredit_purchase_proof",
				})
			)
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
			// A real PDF: QuickSign originals are sanitized (QUA-629), and a stub would be refused.
			const real = await PDFDocument.create()
			real.addPage([200, 200])
			const realBytes = Buffer.from(await real.save())
			storage.openReadStream.mockResolvedValueOnce({
				stream: Readable.from([realBytes]),
				contentType: "application/pdf",
				contentLength: realBytes.length,
			})

			const result = await service.copyReviewAttachmentToQsOriginal({
				sourceFileId: "source-file-id",
				enpUserId: "enp-user-id",
				subOrgId: "enp-sub-org",
				displayName: "contract.pdf",
			})

			expect(result).toEqual({ fileObjectId: "file-object-id" })
			expect(storage.putObjectFromFile).toHaveBeenCalledTimes(1)
			expect(insertedValues).toMatchObject({
				purpose: "qs_original",
				sizeBytes: expect.any(Number),
			})
		})
	})

	describe("uploadAppointmentAttachmentForNotary firm pairing (QUA-294)", () => {
		const mockAssert = assertSameFirmOrIndependent as jest.MockedFunction<
			typeof assertSameFirmOrIndependent
		>
		const file = { originalname: "doc.pdf" } as Express.Multer.File

		function mockNotaryRow() {
			const limit = jest
				.fn()
				.mockResolvedValue([{ subOrgId: "enp-personal-org", certificateStatus: "certified" }])
			const where = jest.fn().mockReturnValue({ limit })
			const innerJoin = jest.fn().mockReturnValue({ where })
			mockDb.select.mockReturnValue({ from: jest.fn().mockReturnValue({ innerJoin }) })
		}

		beforeEach(() => {
			mockAssert.mockReset()
			mockAssert.mockResolvedValue("independent")
			mockNotaryRow()
			jest
				.spyOn(service, "uploadMultipart")
				.mockResolvedValue({ fileObjectId: "file-object-id" } as never)
		})

		it("passes the public client's personal context so a firm ENP pairs as personal practice", async () => {
			await service.uploadAppointmentAttachmentForNotary({
				notaryUserId: "firm-enp",
				userId: "public-client",
				file,
				clientActiveContext: "personal",
			})
			expect(mockAssert).toHaveBeenCalledWith("public-client", "firm-enp", {
				clientActiveContext: "personal",
			})
			expect(service.uploadMultipart).toHaveBeenCalledWith(
				expect.objectContaining({ subOrgId: "enp-personal-org", userId: "public-client" })
			)
		})

		it("keeps firm pairing for firm-context uploads", async () => {
			await service.uploadAppointmentAttachmentForNotary({
				notaryUserId: "firm-enp",
				userId: "firm-client",
				file,
				clientActiveContext: "firm",
			})
			expect(mockAssert).toHaveBeenCalledWith("firm-client", "firm-enp", {
				clientActiveContext: "firm",
			})
		})

		it("surfaces the firm pairing error without touching storage", async () => {
			const { ORPCError } = await import("@orpc/server")
			mockAssert.mockRejectedValueOnce(
				new ORPCError("FORBIDDEN", { message: "limited to the firm's notaries" })
			)
			await expect(
				service.uploadAppointmentAttachmentForNotary({
					notaryUserId: "firm-enp",
					userId: "outsider",
					file,
					clientActiveContext: "firm",
				})
			).rejects.toBeDefined()
			expect(service.uploadMultipart).not.toHaveBeenCalled()
		})

		it("keeps legacy strict pairing when no context is supplied", async () => {
			await service.uploadAppointmentAttachmentForNotary({
				notaryUserId: "firm-enp",
				userId: "client",
				file,
			})
			expect(mockAssert).toHaveBeenCalledWith("client", "firm-enp", undefined)
		})
	})

	describe("uploadAppointmentAttachmentForNotary: ENP check before storing (T-007)", () => {
		const mockCanNotarize = assertEnpCanNotarize as jest.MockedFunction<typeof assertEnpCanNotarize>
		const file = { originalname: "doc.pdf" } as Express.Multer.File

		beforeEach(() => {
			mockCanNotarize.mockReset()
			mockCanNotarize.mockResolvedValue(undefined)
			const limit = jest
				.fn()
				.mockResolvedValue([{ subOrgId: "enp-personal-org", certificateStatus: "certified" }])
			const where = jest.fn().mockReturnValue({ limit })
			const innerJoin = jest.fn().mockReturnValue({ where })
			mockDb.select.mockReturnValue({ from: jest.fn().mockReturnValue({ innerJoin }) })
			jest
				.spyOn(service, "uploadMultipart")
				.mockResolvedValue({ fileObjectId: "file-object-id" } as never)
		})

		it("refuses a notarization upload for an ENP who can't notarize, and stores nothing", async () => {
			const { ORPCError } = await import("@orpc/server")
			const { ENP_CANNOT_NOTARIZE_MESSAGE } = jest.requireActual<
				typeof import("@/modules/v1/appointments/lib/assert-enp-can-notarize")
			>("@/modules/v1/appointments/lib/assert-enp-can-notarize")
			mockCanNotarize.mockRejectedValueOnce(
				new ORPCError("BAD_REQUEST", { message: ENP_CANNOT_NOTARIZE_MESSAGE })
			)
			await expect(
				service.uploadAppointmentAttachmentForNotary({
					notaryUserId: "revoked-enp",
					userId: "client",
					file,
					appointmentPurpose: "notarization",
				})
			).rejects.toMatchObject({ code: "BAD_REQUEST", message: ENP_CANNOT_NOTARIZE_MESSAGE })
			expect(mockCanNotarize).toHaveBeenCalledWith("revoked-enp")
			expect(service.uploadMultipart).not.toHaveBeenCalled()
		})

		it("uploads a notarization file once the ENP check passes", async () => {
			await service.uploadAppointmentAttachmentForNotary({
				notaryUserId: "enp",
				userId: "client",
				file,
				appointmentPurpose: "notarization",
			})
			expect(mockCanNotarize).toHaveBeenCalledWith("enp")
			expect(service.uploadMultipart).toHaveBeenCalled()
		})

		it.each([["consultation" as const], [undefined]])(
			"does not apply the ENP check to a %s upload (lawyers take consultations)",
			async appointmentPurpose => {
				await service.uploadAppointmentAttachmentForNotary({
					notaryUserId: "lawyer",
					userId: "client",
					file,
					appointmentPurpose,
				})
				expect(mockCanNotarize).not.toHaveBeenCalled()
				expect(service.uploadMultipart).toHaveBeenCalled()
			}
		)
	})

	describe("uploadAppointmentAttachmentForNotaryOnBehalf firm pairing", () => {
		const mockAssert = assertSameFirmOrIndependent as jest.MockedFunction<
			typeof assertSameFirmOrIndependent
		>
		const mockSecretaryCanAct = secretaryCanActForEnp as jest.MockedFunction<
			typeof secretaryCanActForEnp
		>
		const file = { originalname: "doc.pdf" } as Express.Multer.File

		beforeEach(() => {
			mockAssert.mockReset()
			mockAssert.mockResolvedValue("independent")
			mockSecretaryCanAct.mockResolvedValue(true)
			const limit = jest.fn().mockResolvedValue([{ userId: "firm-client" }])
			const where = jest.fn().mockReturnValue({ limit })
			const innerJoin = jest.fn().mockReturnValue({ where })
			mockDb.select.mockReturnValue({ from: jest.fn().mockReturnValue({ innerJoin }) })
			jest
				.spyOn(service, "uploadAppointmentAttachmentForNotary")
				.mockResolvedValue({ fileObjectId: "file-object-id" } as never)
		})

		it("pairs with firm context and skips the inner notary pairing check", async () => {
			await service.uploadAppointmentAttachmentForNotaryOnBehalf({
				secretaryUserId: "secretary-1",
				clientUserId: "firm-client",
				notaryUserId: "firm-enp",
				file,
			})
			expect(mockAssert).toHaveBeenCalledWith("firm-client", "firm-enp", {
				clientActiveContext: "firm",
			})
			expect(service.uploadAppointmentAttachmentForNotary).toHaveBeenCalledWith({
				notaryUserId: "firm-enp",
				userId: "firm-client",
				file,
				skipFirmPairing: true,
			})
		})

		it("surfaces the firm pairing error without uploading", async () => {
			const { ORPCError } = await import("@orpc/server")
			mockAssert.mockRejectedValueOnce(
				new ORPCError("FORBIDDEN", { message: "limited to the firm's notaries" })
			)
			await expect(
				service.uploadAppointmentAttachmentForNotaryOnBehalf({
					secretaryUserId: "secretary-1",
					clientUserId: "outsider",
					notaryUserId: "firm-enp",
					file,
				})
			).rejects.toBeDefined()
			expect(service.uploadAppointmentAttachmentForNotary).not.toHaveBeenCalled()
		})
	})

	describe("uploadEnpCommissionCertificate", () => {
		function mockEnpSelect(row: {
			subOrgId: string | null
			courseCompletedAt: Date | null
			status: "none" | "pending" | "approved" | "rejected" | "revoked"
			revision?: number
		}) {
			mockDb.select.mockReturnValue({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([{ revision: 3, ...row }]),
					}),
				}),
			})
		}

		/** The conditional write: one row back means it won; none means a revoke/review beat it. */
		function mockConditionalUpdate(rows: Array<{ userId: string }> = [{ userId: "enp-user-id" }]) {
			const where = jest.fn().mockReturnValue({ returning: jest.fn().mockResolvedValue(rows) })
			mockDb.update.mockReturnValue({ set: jest.fn().mockReturnValue({ where }) })
			return where
		}

		beforeEach(() => {
			mockConditionalUpdate()
		})

		it("queues a revoked certificate's replacement as pending and keeps the revocation", async () => {
			const tempPath = await createTempFile("replacement.pdf", "%PDF-1.4")
			try {
				mockEnpSelect({ subOrgId: "enp-sub-org", courseCompletedAt: new Date(), status: "revoked" })
				jest.spyOn(service, "uploadMultipart").mockResolvedValue({ fileObjectId: "replacement-id" })

				const result = await service.uploadEnpCommissionCertificate({
					userId: "enp-user-id",
					file: {
						path: tempPath,
						mimetype: "application/pdf",
						size: 3,
						originalname: "replacement.pdf",
					} as Express.Multer.File,
				})

				expect(result).toEqual({ fileObjectId: "replacement-id", status: "pending" })
				const setArg = mockDb.update.mock.results[0]?.value.set.mock.calls[0]?.[0] as Record<
					string,
					unknown
				>
				expect(setArg).toMatchObject({ commissionCertificateStatus: "pending" })
				// Never approved by an upload, and the active revocation marker is untouched.
				expect(setArg.commissionCertificateStatus).not.toBe("approved")
				for (const key of [
					"commissionCertificateRevokedAt",
					"commissionCertificateRevokedByUserId",
					"commissionCertificateRevocationReason",
				]) {
					expect(setArg).not.toHaveProperty(key)
				}
				expect(setArg).toHaveProperty("commissionCertificateRevision")
			} finally {
				await unlink(tempPath).catch(() => undefined)
			}
		})

		it("refuses an upload that lost a race with a revoke (conditional on the revision read)", async () => {
			const tempPath = await createTempFile("race.pdf", "%PDF-1.4")
			try {
				mockEnpSelect({
					subOrgId: "enp-sub-org",
					courseCompletedAt: new Date(),
					status: "approved",
				})
				jest.spyOn(service, "uploadMultipart").mockResolvedValue({ fileObjectId: "race-id" })
				mockConditionalUpdate([])
				const deleteWhere = jest.fn(() => ({
					returning: jest.fn(async () => [
						{ bucket: "qlegal-documents", s3Key: "k/race.pdf", subOrgId: "enp-sub-org" },
					]),
				}))
				;(db as unknown as { delete: jest.Mock }).delete.mockReturnValue({ where: deleteWhere })

				await expect(
					service.uploadEnpCommissionCertificate({
						userId: "enp-user-id",
						file: {
							path: tempPath,
							mimetype: "application/pdf",
							size: 3,
							originalname: "race.pdf",
						} as Express.Multer.File,
					})
				).rejects.toThrow(/status changed while you were uploading/)
				// The stored file is discarded: its row and the object (and any `.original`).
				expect(deleteWhere).toHaveBeenCalledTimes(1)
				expect(storage.deleteObject).toHaveBeenCalledWith({
					bucket: "qlegal-documents",
					key: "k/race.pdf",
					subOrgId: "enp-sub-org",
				})
				expect(storage.deleteObject).toHaveBeenCalledWith({
					bucket: "qlegal-documents",
					key: "k/race.pdf.original",
					subOrgId: "enp-sub-org",
				})
				expect(existsSync(tempPath)).toBe(false)
			} finally {
				await unlink(tempPath).catch(() => undefined)
			}
		})

		it("queues a new upload as pending for non-approved statuses", async () => {
			const tempPath = await createTempFile("commission.pdf", "%PDF-1.4")
			try {
				mockEnpSelect({
					subOrgId: "enp-sub-org",
					courseCompletedAt: null,
					status: "none",
				})
				jest.spyOn(service, "uploadMultipart").mockResolvedValue({
					fileObjectId: "new-cert-id",
				})

				const result = await service.uploadEnpCommissionCertificate({
					userId: "enp-user-id",
					file: {
						path: tempPath,
						mimetype: "application/pdf",
						size: 3,
						originalname: "commission.pdf",
					} as Express.Multer.File,
				})

				expect(result).toEqual({ fileObjectId: "new-cert-id", status: "pending" })
				expect(mockDb.update).toHaveBeenCalled()
				const setArg = mockDb.update.mock.results[0]?.value.set.mock.calls[0]?.[0] as Record<
					string,
					unknown
				>
				expect(setArg).toMatchObject({
					commissionCertificateFileObjectId: "new-cert-id",
					commissionCertificateStatus: "pending",
					commissionCertificateReviewedAt: null,
					commissionCertificateReviewedByUserId: null,
					commissionCertificateRejectionReason: null,
				})
			} finally {
				await unlink(tempPath).catch(() => undefined)
			}
		})

		it("replaces an approved certificate without changing status", async () => {
			const tempPath = await createTempFile("commission-replace.pdf", "%PDF-1.4")
			try {
				mockEnpSelect({
					subOrgId: "enp-sub-org",
					courseCompletedAt: new Date("2026-10-01"),
					status: "approved",
				})
				jest.spyOn(service, "uploadMultipart").mockResolvedValue({
					fileObjectId: "replaced-cert-id",
				})

				const result = await service.uploadEnpCommissionCertificate({
					userId: "enp-user-id",
					file: {
						path: tempPath,
						mimetype: "application/pdf",
						size: 3,
						originalname: "commission-replace.pdf",
					} as Express.Multer.File,
				})

				expect(result).toEqual({ fileObjectId: "replaced-cert-id", status: "approved" })
				const setArg = mockDb.update.mock.results[0]?.value.set.mock.calls[0]?.[0] as Record<
					string,
					unknown
				>
				expect(setArg).toMatchObject({
					commissionCertificateFileObjectId: "replaced-cert-id",
				})
				expect(setArg).not.toHaveProperty("commissionCertificateStatus")
				expect(setArg).not.toHaveProperty("commissionCertificateReviewedAt")
			} finally {
				await unlink(tempPath).catch(() => undefined)
			}
		})
	})

	describe("adminUploadEnpCommissionCertificateForUser: discard only when the approval fails", () => {
		// eslint-disable-next-line @typescript-eslint/no-require-imports
		const lib = require("@/modules/v1/admin/lib/enp-commission-certificates") as Record<
			string,
			jest.Mock
		>
		// eslint-disable-next-line @typescript-eslint/no-require-imports
		const notice = require("@/modules/v1/admin/lib/enp-commission-admin-upload-notice") as Record<
			string,
			jest.Mock
		>
		const fields = { userId: "enp-user-id", replace: false, clearRevocation: false }
		let deleteWhere: jest.Mock

		async function upload(name: string) {
			const path = await createTempFile(name, "%PDF-1.4")
			try {
				return await service.adminUploadEnpCommissionCertificateForUser({
					actorUserId: "super-admin-id",
					file: {
						path,
						mimetype: "application/pdf",
						size: 8,
						originalname: name,
					} as Express.Multer.File,
					fields,
				})
			} finally {
				await unlink(path).catch(() => undefined)
			}
		}

		beforeEach(() => {
			lib.loadAdminCertificateUploadTarget!.mockResolvedValue({
				subOrgId: "enp-sub-org",
				revision: 3,
			})
			jest.spyOn(service, "uploadMultipart").mockResolvedValue({ fileObjectId: "admin-file-id" })
			deleteWhere = jest.fn(() => ({
				returning: jest.fn(async () => [
					{ bucket: "qlegal-documents", s3Key: "k/admin.pdf", subOrgId: "enp-sub-org" },
				]),
			}))
			;(db as unknown as { delete: jest.Mock }).delete.mockReturnValue({ where: deleteWhere })
		})

		it("keeps the stored file when the approval committed but the follow-up read fails", async () => {
			lib.approveCommissionCertificateUploadedForUser!.mockResolvedValue({
				replaced: false,
				approvedAt: new Date(),
				revision: 4,
			})
			lib.getEnpCommissionCertificate!.mockRejectedValue(new Error("read failed"))

			await expect(upload("committed.pdf")).rejects.toThrow("read failed")
			// The profile now points at the file: neither its row nor the object may go.
			expect(deleteWhere).not.toHaveBeenCalled()
			expect(storage.deleteObject).not.toHaveBeenCalled()
		})

		it("discards the stored file when the approval transaction fails", async () => {
			lib.approveCommissionCertificateUploadedForUser!.mockRejectedValue(new Error("tx failed"))

			await expect(upload("refused.pdf")).rejects.toThrow("tx failed")
			expect(deleteWhere).toHaveBeenCalledTimes(1)
			expect(storage.deleteObject).toHaveBeenCalledWith({
				bucket: "qlegal-documents",
				key: "k/admin.pdf",
				subOrgId: "enp-sub-org",
			})
			expect(lib.getEnpCommissionCertificate).not.toHaveBeenCalled()
		})

		it("returns the certificate read after the commit and sends the notice with it", async () => {
			const approvedAt = new Date()
			lib.approveCommissionCertificateUploadedForUser!.mockResolvedValue({
				replaced: true,
				approvedAt,
				revision: 4,
			})
			lib.getEnpCommissionCertificate!.mockResolvedValue({
				userId: "enp-user-id",
				status: "approved",
			})

			await expect(upload("ok.pdf")).resolves.toEqual({
				certificate: { userId: "enp-user-id", status: "approved" },
				replaced: true,
			})
			expect(notice.deliverEnpCommissionAdminUploadNotice).toHaveBeenCalledWith(
				expect.objectContaining({
					approvedAt,
					certificate: { userId: "enp-user-id", status: "approved" },
				})
			)
			expect(deleteWhere).not.toHaveBeenCalled()
		})
	})

	describe("openOrgLogoStream", () => {
		const storage = {
			putObject: jest.fn(),
			openReadStream: jest.fn().mockResolvedValue({
				stream: Readable.from(["logo"]),
				contentType: "image/png",
				contentLength: 4,
			}),
			deleteObject: jest.fn(),
			getSignedDownloadUrl: jest.fn(),
		} as unknown as FileStorageAdapter

		beforeEach(() => {
			jest.clearAllMocks()
			mockDb.select.mockReset()
		})

		it("streams org_logo files", async () => {
			const files = new FilesService(storage, {} as never, {} as never)
			mockDb.select.mockReturnValue({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([
							{
								id: "11111111-1111-1111-1111-111111111111",
								purpose: "org_logo",
								deletedAt: null,
								bucket: "qlegal-documents",
								s3Key: "logos/a.png",
								mime: "image/png",
							},
						]),
					}),
				}),
			})

			const result = await files.openOrgLogoStream("11111111-1111-1111-1111-111111111111")
			expect(result.contentType).toBe("image/png")
			expect(storage.openReadStream).toHaveBeenCalledWith("qlegal-documents", "logos/a.png")
		})

		it("rejects non-org_logo files", async () => {
			const files = new FilesService(storage, {} as never, {} as never)
			mockDb.select.mockReturnValue({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([]),
					}),
				}),
			})

			await expect(
				files.openOrgLogoStream("11111111-1111-1111-1111-111111111111")
			).rejects.toBeInstanceOf((await import("@nestjs/common")).NotFoundException)
			expect(storage.openReadStream).not.toHaveBeenCalled()
		})
	})

	describe("uploadMultipart for QChat attachments (T-013)", () => {
		const upload = (path: string, mimetype: string, originalname: string, size: number) =>
			service.uploadMultipart({
				subOrgId: "client-sub-org",
				userId: "client-user-id",
				file: { path, mimetype, size, originalname } as Express.Multer.File,
				rawBucket: "qlegal-documents",
				rawPurpose: "dm_attachment",
			})

		it("stores the sniffed type, not the client's", async () => {
			const path = join(tmpdir(), `${randomUUID()}-photo.jpg`)
			await writeFile(path, Buffer.from("\x89PNG\r\n\x1a\n-rest-of-png", "latin1"))
			try {
				await expect(upload(path, "image/jpeg", "photo.jpg", 20)).resolves.toEqual({
					fileObjectId: "file-object-id",
				})
				expect(insertedValues).toMatchObject({ mime: "image/png", purpose: "dm_attachment" })
				expect(storage.putObjectFromFile).toHaveBeenCalledWith(
					expect.objectContaining({ contentType: "image/png", filePath: path })
				)
			} finally {
				await unlink(path).catch(() => undefined)
			}
		})

		it("refuses an SVG (even one called a PNG), stores nothing, and removes the temp file", async () => {
			for (const [mime, name] of [
				["image/svg+xml", "logo.svg"],
				["image/png", "logo.png"],
			] as const) {
				const path = await createTempFile(name, "<svg onload=alert(1)></svg>")
				await expect(upload(path, mime, name, 27)).rejects.toThrow(
					"Only images, PDF, and DOCX files are allowed."
				)
				expect(existsSync(path)).toBe(false)
			}
			expect(storage.putObjectFromFile).not.toHaveBeenCalled()
			expect(insertedValues).toBeUndefined()
		})
	})

	describe("download type and disposition (T-013)", () => {
		const row = (over: Record<string, unknown>) => ({
			id: "file-1",
			subOrgId: "client-sub-org",
			ownerUserId: "client-user-id",
			bucket: "qlegal-documents",
			s3Key: "QuanbyLegal/Firm/Person/documents/client-sub-org/file-1/photo.png",
			mime: "image/png",
			purpose: "dm_attachment",
			deletedAt: null,
			...over,
		})
		const selectReturns = (value: unknown) =>
			mockDb.select.mockReturnValue({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([value]),
					}),
				}),
			})

		it("signs an image with its stored type, inline", async () => {
			selectReturns(row({}))
			storage.getSignedGetUrl.mockResolvedValue("https://storage.invalid/x")
			await service.getSignedDownloadUrlById("file-1", 300)
			expect(storage.getSignedGetUrl).toHaveBeenCalledWith({
				bucket: "qlegal-documents",
				key: row({}).s3Key,
				expiresSeconds: 300,
				responseContentType: "image/png",
				responseContentDisposition: `inline; filename="photo.png"; filename*=UTF-8''photo.png`,
			})
		})

		it("always signs a type not shown in place as an attachment", async () => {
			const svg = row({ mime: "image/svg+xml", s3Key: "sub/file-1/logo.svg" })
			selectReturns(svg)
			storage.getSignedGetUrl.mockResolvedValue("https://storage.invalid/x")
			await service.getSignedDownloadUrlById("file-1", 300)
			expect(storage.getSignedGetUrl).toHaveBeenCalledWith(
				expect.objectContaining({
					responseContentType: "image/svg+xml",
					responseContentDisposition: `attachment; filename="logo.svg"; filename*=UTF-8''logo.svg`,
				})
			)
		})

		it("still forces video/mp4 on a recording's signed URL", async () => {
			selectReturns(
				row({ purpose: "session_recording", mime: "video/webm", s3Key: "sub/f/r.webm" })
			)
			storage.getSignedGetUrl.mockResolvedValue("https://storage.invalid/x")
			await service.getSignedDownloadUrlById("file-1", 300)
			expect(storage.getSignedGetUrl).toHaveBeenCalledWith(
				expect.objectContaining({ responseContentType: "video/mp4" })
			)
			expect(storage.getSignedGetUrl.mock.calls[0]?.[0]?.responseContentDisposition).toMatch(
				/^inline; /
			)
		})

		it("gives the stream a download name from the key and type", async () => {
			selectReturns(row({ s3Key: "sub/file-1/photo.pdf.original", mime: "image/jpeg" }))
			storage.openReadStream.mockResolvedValue({
				stream: Readable.from([]),
				contentType: "application/octet-stream",
				contentLength: 0,
			})
			await expect(
				service.openDownloadStream("file-1", {
					userId: "client-user-id",
					subOrgIds: ["client-sub-org"],
				} as never)
			).resolves.toMatchObject({ contentType: "image/jpeg", fileName: "photo.jpg" })
		})
	})

	describe("RON-201: Certified True Copy source copy", () => {
		const ctcLock = isCtcSourceCopyLockedForViewer as jest.MockedFunction<
			typeof isCtcSourceCopyLockedForViewer
		>
		const ctcCopy = {
			id: "ctc-copy",
			subOrgId: "enp-sub-org",
			ownerUserId: "client-user-id",
			bucket: "qlegal-documents",
			s3Key: "sub/ctc-copy/CTC-source.pdf",
			mime: "application/pdf",
			purpose: "appointment_attachment",
			deletedAt: null,
		}
		const principal = { userId: "client-user-id", subOrgIds: ["client-sub-org"] } as never

		beforeEach(() => {
			ctcLock.mockClear()
			mockDb.select.mockReturnValue({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([ctcCopy]),
					}),
				}),
			})
		})

		afterEach(() => {
			ctcLock.mockResolvedValue(false)
		})

		it("refuses the owning principal before the copy is certified and released", async () => {
			ctcLock.mockResolvedValue(true)

			await expect(service.getActiveRecordForUser("ctc-copy", principal)).resolves.toBeNull()
			await expect(service.userCanAccessFile("ctc-copy", principal)).resolves.toBe(false)
			expect(ctcLock).toHaveBeenCalledWith("ctc-copy", "client-user-id")
		})

		it("lets the owning principal read it once released", async () => {
			ctcLock.mockResolvedValue(false)

			await expect(service.getActiveRecordForUser("ctc-copy", principal)).resolves.toMatchObject({
				id: "ctc-copy",
			})
		})

		it("never checks the lock for a viewer who does not own the copy (the ENP)", async () => {
			ctcLock.mockResolvedValue(true)

			await expect(
				service.getActiveRecordForUser("ctc-copy", {
					userId: "enp-user-id",
					subOrgIds: ["enp-sub-org"],
					adminSubOrgIds: ["enp-sub-org"],
				} as never)
			).resolves.toMatchObject({ id: "ctc-copy" })
			expect(ctcLock).not.toHaveBeenCalled()
		})
	})
})
