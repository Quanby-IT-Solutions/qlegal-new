import { BadRequestException } from "@nestjs/common"
import { unlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { Express } from "express"

import { db } from "@/common/database/database.client"

import { type FileStorageAdapter } from "./file-storage.adapter"
import { FilesService } from "./files.service"
import { GotenbergService } from "./gotenberg.service"
import { conversionKindOf } from "./upload-pdf-conversion"

jest.mock("@/config/env.config", () => ({
	env: new Proxy(
		{ NODE_ENV: "test" },
		{ get: (target, key) => (key in target ? target[key as keyof typeof target] : undefined) }
	),
	publicAppUrl: () => "http://localhost:3000",
}))

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), insert: jest.fn(), update: jest.fn(), transaction: jest.fn() },
}))

jest.mock("./resolve-document-storage-labels", () => ({
	resolveDocumentStorageLabels: jest.fn().mockResolvedValue({
		orgName: "Test Firm",
		personName: "Atty. Test Enp",
	}),
}))

jest.mock("@repo/db/schema", () => {
	const table = new Proxy({}, { get: (_target, property) => String(property) })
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

jest.mock("mammoth", () => ({
	__esModule: true,
	default: { extractRawText: jest.fn(async () => ({ value: "Deed of sale" })) },
}))

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

describe("VD-28 upload conversion to PDF", () => {
	jest.setTimeout(20_000)

	const mockDb = db as unknown as {
		insert: jest.Mock
		update: jest.Mock
		transaction: jest.Mock
	}
	const storage: jest.Mocked<FileStorageAdapter> = {
		putObjectFromFile: jest.fn(),
		copyObject: jest.fn(),
		openReadStream: jest.fn(),
		getSignedGetUrl: jest.fn(),
		deleteObject: jest.fn(),
	}
	let inserted: Record<string, unknown> | undefined
	const savedUrl = process.env["GOTENBERG_URL"]

	function makeService(gotenberg?: GotenbergService): FilesService {
		return new FilesService(
			storage,
			{
				optimizeUpload: jest.fn().mockResolvedValue(null),
				cleanupOutput: jest.fn().mockResolvedValue(undefined),
				shouldRun: jest.fn().mockReturnValue(false),
				isEnabled: jest.fn().mockReturnValue(true),
			} as never,
			{ rememberUploadedProof: jest.fn() } as never,
			undefined,
			gotenberg
		)
	}

	beforeEach(() => {
		jest.clearAllMocks()
		inserted = undefined
		storage.putObjectFromFile.mockImplementation(async () => undefined)
		mockDb.transaction.mockImplementation(async (cb: (tx: typeof mockDb) => unknown) => cb(mockDb))
		mockDb.insert.mockReturnValue({
			values: jest.fn((values: Record<string, unknown>) => {
				if ("virusScanStatus" in values) inserted = values
				return { returning: jest.fn().mockResolvedValue([{ id: "file-object-id" }]) }
			}),
		})
		mockDb.update.mockReturnValue({
			set: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue(undefined) }),
		})
	})

	afterEach(() => {
		if (savedUrl === undefined) delete process.env["GOTENBERG_URL"]
		else process.env["GOTENBERG_URL"] = savedUrl
	})

	async function tempFile(name: string, bytes: Buffer | string): Promise<Express.Multer.File> {
		const path = join(tmpdir(), `vd28-${Date.now()}-${Math.random().toString(36).slice(2)}-${name}`)
		await writeFile(path, bytes)
		return {
			path,
			mimetype: "",
			size: Buffer.byteLength(bytes),
			originalname: name,
		} as Express.Multer.File
	}

	async function upload(
		service: FilesService,
		file: Express.Multer.File,
		mime: string,
		purpose = "appointment_attachment"
	) {
		file.mimetype = mime
		try {
			return await service.uploadMultipart({
				subOrgId: "client-sub-org",
				userId: "client-user-id",
				file,
				rawBucket: "qlegal-documents",
				rawPurpose: purpose,
			})
		} finally {
			await unlink(file.path).catch(() => undefined)
		}
	}

	function fakeGotenberg(enabled: boolean, result: Buffer | Error): GotenbergService {
		const g = new GotenbergService()
		jest.spyOn(g, "isEnabled").mockReturnValue(enabled)
		const convert = jest.spyOn(g, "convertToPdf")
		if (result instanceof Error) convert.mockRejectedValue(result)
		else convert.mockResolvedValue(result)
		return g
	}

	it("classifies Office and image uploads", () => {
		expect(conversionKindOf(DOCX, "a.docx")).toBe("docx")
		expect(conversionKindOf("application/msword", "a.doc")).toBe("office")
		expect(
			conversionKindOf(
				"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
				"a.xlsx"
			)
		).toBe("office")
		expect(conversionKindOf("application/octet-stream", "slides.pptx")).toBe("office")
		expect(conversionKindOf("image/tiff", "scan.tiff")).toBe("image")
		expect(conversionKindOf("application/pdf", "a.pdf")).toBeNull()
	})

	it("uses Gotenberg for a DOCX upload and stores the PDF", async () => {
		const g = fakeGotenberg(true, Buffer.from("%PDF-1.7 from gotenberg"))
		const file = await tempFile("deed.docx", "docx bytes")
		await upload(makeService(g), file, DOCX)
		expect(g.convertToPdf).toHaveBeenCalledWith(expect.any(Buffer), "deed.docx")
		expect(inserted).toMatchObject({ mime: "application/pdf" })
	})

	it("uses Gotenberg for an XLSX upload, which would otherwise be refused as a ZIP", async () => {
		const g = fakeGotenberg(true, Buffer.from("%PDF-1.7 sheet"))
		const file = await tempFile("sheet.xlsx", Buffer.from("PK\\x03\\x04 zip"))
		await upload(
			makeService(g),
			file,
			"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
		)
		expect(g.convertToPdf).toHaveBeenCalled()
		expect(inserted).toMatchObject({ mime: "application/pdf" })
	})

	it("uses Gotenberg for a TIFF upload", async () => {
		const g = fakeGotenberg(true, Buffer.from("%PDF-1.7 tiff"))
		const file = await tempFile("scan.tiff", "tiff bytes")
		await upload(makeService(g), file, "image/tiff")
		expect(g.convertToPdf).toHaveBeenCalled()
		expect(inserted).toMatchObject({ mime: "application/pdf" })
	})

	it("falls back to mammoth + pdf-lib for DOCX when Gotenberg fails", async () => {
		const g = fakeGotenberg(true, new Error("Gotenberg answered 503"))
		const file = await tempFile("deed.docx", "docx bytes")
		await upload(makeService(g), file, DOCX)
		expect(g.convertToPdf).toHaveBeenCalled()
		expect(inserted).toMatchObject({ mime: "application/pdf" })
	})

	it("falls back to mammoth + pdf-lib for DOCX when Gotenberg is disabled", async () => {
		delete process.env["GOTENBERG_URL"]
		const file = await tempFile("deed.docx", "docx bytes")
		await upload(makeService(new GotenbergService()), file, DOCX)
		expect(inserted).toMatchObject({ mime: "application/pdf" })
	})

	it("leaves images to the existing path when Gotenberg is disabled", async () => {
		delete process.env["GOTENBERG_URL"]
		const file = await tempFile("photo.gif", "GIF89a")
		await upload(makeService(new GotenbergService()), file, "image/gif")
		expect(inserted).toMatchObject({ mime: "image/gif" })
	})

	it("refuses other Office types with a 400 when Gotenberg is disabled", async () => {
		delete process.env["GOTENBERG_URL"]
		for (const [name, mime] of [
			["old.doc", "application/msword"],
			["sheet.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
			["notes.txt", "text/plain"],
			["slides.odp", "application/vnd.oasis.opendocument.presentation"],
		] as const) {
			const file = await tempFile(name, "office bytes")
			const error = await upload(makeService(new GotenbergService()), file, mime).catch(e => e)
			expect(error).toBeInstanceOf(BadRequestException)
			expect(String((error as BadRequestException).message)).toMatch(/converted to PDF/)
		}
		expect(storage.putObjectFromFile).not.toHaveBeenCalled()
	})

	it("refuses other Office types when Gotenberg times out", async () => {
		const g = fakeGotenberg(true, new Error("Gotenberg timed out after 60000ms"))
		const file = await tempFile("sheet.ods", "office bytes")
		const error = await upload(
			makeService(g),
			file,
			"application/vnd.oasis.opendocument.spreadsheet"
		).catch(e => e)
		expect(error).toBeInstanceOf(BadRequestException)
	})

	it("does not accept the new Office types for other purposes", async () => {
		const g = fakeGotenberg(true, Buffer.from("%PDF"))
		const file = await tempFile("notes.txt", "hello")
		const error = await upload(makeService(g), file, "text/plain", "dm_attachment").catch(e => e)
		expect(error).toBeInstanceOf(BadRequestException)
		expect(g.convertToPdf).not.toHaveBeenCalled()
	})
})
