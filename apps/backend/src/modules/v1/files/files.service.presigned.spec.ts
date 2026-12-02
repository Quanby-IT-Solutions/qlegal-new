import { BadRequestException } from "@nestjs/common"
import { createHash, randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { readFile, stat, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { Express } from "express"

import { PRESIGNED_PDF_NOTICE, ZIP_UPLOAD_MESSAGE } from "@repo/contracts"

import { db } from "@/common/database/database.client"

import { runAiCompressionAgent } from "./ai-compression-agent"
import { type FileStorageAdapter } from "./file-storage.adapter"
import { FilesService } from "./files.service"

jest.mock("./resolve-document-storage-labels", () => ({
	resolveDocumentStorageLabels: jest.fn().mockResolvedValue({
		orgName: "Test Firm",
		personName: "Atty. Test Enp",
	}),
}))

jest.mock("@repo/db/schema", () => {
	const table = new Proxy({}, { get: (_target, property) => String(property) })
	return new Proxy({}, { get: () => table })
})

jest.mock("@/config/env.config", () => ({
	env: new Proxy(
		{ NODE_ENV: "test" },
		{ get: (target, key) => (key in target ? target[key as keyof typeof target] : undefined) }
	),
	publicAppUrl: () => "http://localhost:3000",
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

/** Shared fixtures (see packages/contracts/src/utils/__fixtures__/presigned-pdf/README.md). */
const FIXTURES = join(
	__dirname,
	"../../../../../../packages/contracts/src/utils/__fixtures__/presigned-pdf"
)
const fixture = (name: string) => readFileSync(join(FIXTURES, name))
const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex")

describe("FilesService uploads of PDFs signed elsewhere", () => {
	jest.setTimeout(20_000)

	const mockDb = db as unknown as { insert: jest.Mock; transaction: jest.Mock }
	const storage: jest.Mocked<FileStorageAdapter> = {
		putObjectFromFile: jest.fn(),
		copyObject: jest.fn(),
		openReadStream: jest.fn(),
		getSignedGetUrl: jest.fn(),
		deleteObject: jest.fn(),
	}
	const optimizeUpload = jest.fn()
	let service: FilesService
	let inserted: Record<string, unknown>[]
	let stored: Map<string, Buffer>

	beforeEach(() => {
		jest.clearAllMocks()
		inserted = []
		stored = new Map()
		storage.putObjectFromFile.mockImplementation(async ({ key, filePath }) => {
			stored.set(key, await readFile(filePath))
		})
		optimizeUpload.mockResolvedValue(null)
		service = new FilesService(
			storage,
			{
				optimizeUpload,
				cleanupOutput: jest.fn().mockResolvedValue(undefined),
				shouldRun: jest.fn().mockReturnValue(true),
				isEnabled: jest.fn().mockReturnValue(true),
			} as never,
			{ rememberUploadedProof: jest.fn() } as never
		)
		mockDb.transaction.mockImplementation(async (callback: (tx: typeof mockDb) => unknown) =>
			callback(mockDb)
		)
		mockDb.insert.mockReturnValue({
			values: jest.fn((values: Record<string, unknown>) => {
				inserted.push(values)
				return { returning: jest.fn().mockResolvedValue([{ id: "file-object-id" }]) }
			}),
		})
	})

	async function upload(
		bytes: Buffer,
		{
			purpose = "appointment_attachment",
			mimetype = "application/pdf",
			originalname = "Agreement.pdf",
		}: { purpose?: string; mimetype?: string; originalname?: string } = {}
	) {
		const tempPath = join(tmpdir(), `${randomUUID()}-upload`)
		await writeFile(tempPath, bytes)
		const outcome = await service
			.uploadMultipart({
				subOrgId: "enp-sub-org",
				userId: "client-user-id",
				file: { path: tempPath, mimetype, size: bytes.length, originalname } as Express.Multer.File,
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
		return { ...outcome, tempLeft }
	}

	const fileRow = () => inserted.find(v => "virusScanStatus" in v)
	const evidenceRow = () => inserted.find(v => "originalSha256" in v)

	it.each(["appointment_attachment", "qs_original"])(
		"%s: stores a Dropbox-style signed PDF byte for byte, keeps the original on record and records the signer",
		async purpose => {
			const bytes = fixture("signed-approval.pdf")
			const { result, error, tempLeft } = await upload(bytes, { purpose })

			expect(error).toBeNull()
			const row = fileRow()!
			expect(row).toMatchObject({ mime: "application/pdf", sha256: sha256(bytes), purpose })
			expect(stored.get(String(row.s3Key))?.equals(bytes)).toBe(true)
			// The untouched original, beside the upload.
			expect(stored.get(`${String(row.s3Key)}.signed-original`)?.equals(bytes)).toBe(true)
			expect(evidenceRow()).toMatchObject({
				fileObjectId: "file-object-id",
				subOrgId: "enp-sub-org",
				originalS3Key: `${String(row.s3Key)}.signed-original`,
				originalSha256: sha256(bytes),
				originalSizeBytes: bytes.length,
				signatureCount: 1,
				certified: false,
				docMdpPermission: null,
				provider: "Dropbox Sign",
				signatures: [
					expect.objectContaining({
						signerName: "Test Dropbox-like Signer",
						issuer: "Test Dropbox-like Signer",
						signingTime: "2026-12-02T03:30:41.000Z",
						certification: false,
					}),
				],
			})
			expect(evidenceRow()?.detectedAt).toBeInstanceOf(Date)
			expect(result).toEqual({
				fileObjectId: "file-object-id",
				priorSignatures: {
					signatureCount: 1,
					certified: false,
					docMdpPermission: null,
					provider: "Dropbox Sign",
					originalSha256: sha256(bytes),
					notice: PRESIGNED_PDF_NOTICE,
				},
			})
			expect(tempLeft).toBe(false)
		}
	)

	it("lets a certified (DocMDP P=1) PDF through the same way and notes it", async () => {
		const bytes = fixture("signed-certified-nochange.pdf")
		const { error, result } = await upload(bytes, { purpose: "qs_original" })
		expect(error).toBeNull()
		expect(stored.get(String(fileRow()!.s3Key))?.equals(bytes)).toBe(true)
		expect(evidenceRow()).toMatchObject({ certified: true, docMdpPermission: 1 })
		expect(result?.priorSignatures).toMatchObject({ certified: true, docMdpPermission: 1 })
	})

	it("records a DocuSign signer from a cross-reference-stream file", async () => {
		await upload(fixture("docusign-like-xrefstream-signed.pdf"))
		expect(evidenceRow()).toMatchObject({
			provider: "DocuSign",
			signatures: [
				expect.objectContaining({
					signerName: "Maria Santos",
					issuerOrganization: "DocuSign, Inc.",
				}),
			],
		})
	})

	it("types an extension-less octet-stream upload by its %PDF bytes", async () => {
		const bytes = fixture("signed-noext")
		const { error } = await upload(bytes, {
			mimetype: "application/octet-stream",
			originalname: "signed-noext",
		})
		expect(error).toBeNull()
		expect(fileRow()).toMatchObject({ mime: "application/pdf" })
		expect(storage.putObjectFromFile).toHaveBeenCalledWith(
			expect.objectContaining({ contentType: "application/pdf" })
		)
		expect(evidenceRow()).toBeDefined()
	})

	it("never hands a signed PDF to the AI Compression Agent's rewrite", async () => {
		// The service under test uses the real agent here, so a rebuild would show in the bytes.
		optimizeUpload.mockImplementation(args => runAiCompressionAgent(args))
		const bytes = fixture("big-signed-certified.pdf")
		const { error, result } = await upload(bytes)
		expect(error).toBeNull()
		expect(result?.compression).toMatchObject({ status: "skipped", reason: "signed_pdf" })
		expect(stored.get(String(fileRow()!.s3Key))?.equals(bytes)).toBe(true)
		const report = (await optimizeUpload.mock.results[0]?.value) as {
			status: string
			reason: string
		}
		expect(report).toMatchObject({ status: "skipped", reason: "signed_pdf" })
	})

	it.each([
		["application/zip", "dropbox-signed-bundle.zip"],
		["application/octet-stream", "Agreement"],
	])(
		"refuses a ZIP bundle (%s, %s) with the download-only-the-signed-PDF message",
		async (mimetype, originalname) => {
			const { error, tempLeft } = await upload(fixture("dropbox-signed-bundle.zip"), {
				mimetype,
				originalname,
			})
			expect(error).toBeInstanceOf(BadRequestException)
			expect((error as BadRequestException).message).toBe(ZIP_UPLOAD_MESSAGE)
			expect(storage.putObjectFromFile).not.toHaveBeenCalled()
			expect(mockDb.transaction).not.toHaveBeenCalled()
			expect(tempLeft).toBe(false)
		}
	)

	it("refuses a signed-then-encrypted QuickSign original (PDF_ENCRYPTED) and stores nothing", async () => {
		const { error } = await upload(fixture("signed-then-encrypted.pdf"), { purpose: "qs_original" })
		expect(error).toBeInstanceOf(BadRequestException)
		expect((error as BadRequestException).getResponse()).toMatchObject({ code: "PDF_ENCRYPTED" })
		expect(storage.putObjectFromFile).not.toHaveBeenCalled()
	})

	it("records nothing for an unsigned PDF", async () => {
		const { error, result } = await upload(fixture("base.pdf"))
		expect(error).toBeNull()
		expect(evidenceRow()).toBeUndefined()
		expect(result).toEqual({ fileObjectId: "file-object-id" })
		expect([...stored.keys()].some(key => key.endsWith(".signed-original"))).toBe(false)
	})

	const ENCRYPTED = [
		"enc-open-password-aes256.pdf",
		"enc-owner-aes256.pdf",
		"enc-owner-aes128.pdf",
		"signed-then-encrypted.pdf",
		"xrefstream-enc-owner-aes256.pdf",
		"incremental-over-encrypted.pdf",
	]
	it.each(
		["appointment_attachment", "qs_original"].flatMap(purpose =>
			ENCRYPTED.map(name => [purpose, name] as const)
		)
	)(
		"%s: refuses %s (PDF_ENCRYPTED) before anything is stored or recorded",
		async (purpose, name) => {
			const { error, tempLeft } = await upload(fixture(name), { purpose })
			expect(error).toBeInstanceOf(BadRequestException)
			expect((error as BadRequestException).getResponse()).toMatchObject({
				code: "PDF_ENCRYPTED",
			})
			expect(storage.putObjectFromFile).not.toHaveBeenCalled()
			expect(mockDb.transaction).not.toHaveBeenCalled()
			expect(evidenceRow()).toBeUndefined()
			expect(tempLeft).toBe(false)
		}
	)

	it("removes the stored object and its .signed-original when the evidence insert fails", async () => {
		storage.deleteObject.mockImplementation(async ({ key }) => {
			stored.delete(key)
		})
		mockDb.transaction.mockRejectedValueOnce(new Error("evidence insert failed"))
		const bytes = fixture("signed-approval.pdf")
		const { error, tempLeft } = await upload(bytes)

		expect(error).toBeInstanceOf(Error)
		expect((error as Error).message).toBe("evidence insert failed")
		const deleted = storage.deleteObject.mock.calls.map(([params]) => params.key)
		expect(deleted).toHaveLength(2)
		expect(deleted.some(key => key.endsWith(".signed-original"))).toBe(true)
		expect(stored.size).toBe(0)
		expect(tempLeft).toBe(false)
	})

	it("still reports the insert failure when the cleanup delete fails too", async () => {
		storage.deleteObject.mockRejectedValue(new Error("storage down"))
		mockDb.transaction.mockRejectedValueOnce(new Error("evidence insert failed"))
		const { error } = await upload(fixture("signed-approval.pdf"))
		expect((error as Error).message).toBe("evidence insert failed")
		expect(storage.deleteObject).toHaveBeenCalledTimes(2)
	})

	it("keeps nothing when the main object fails to store after the evidence copy", async () => {
		storage.deleteObject.mockImplementation(async ({ key }) => {
			stored.delete(key)
		})
		storage.putObjectFromFile
			.mockImplementationOnce(async ({ key, filePath }) => {
				stored.set(key, await readFile(filePath))
			})
			.mockRejectedValueOnce(new Error("disk full"))
		const { error } = await upload(fixture("signed-approval.pdf"))
		expect((error as Error).message).toBe("disk full")
		expect(stored.size).toBe(0)
		expect(mockDb.transaction).not.toHaveBeenCalled()
	})

	it("fails the upload when the evidence copy cannot be stored", async () => {
		storage.putObjectFromFile.mockRejectedValueOnce(new Error("disk full"))
		const { error } = await upload(fixture("signed-approval.pdf"))
		expect(error).toBeInstanceOf(Error)
		expect(mockDb.transaction).not.toHaveBeenCalled()
	})
})
