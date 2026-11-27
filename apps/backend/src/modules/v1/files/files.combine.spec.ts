import { BadRequestException, Logger, NotFoundException } from "@nestjs/common"
import type { Express } from "express"
import { PDFDocument } from "pdf-lib"

import { FilesService } from "./files.service"

let mockRows: Array<Record<string, unknown>> = []

jest.mock("@/config/env.config", () => ({ env: {} }))

jest.mock("@/common/database/database.client", () => {
	const chain: Record<string, unknown> = {}
	chain.from = () => chain
	chain.where = async () => mockRows
	return { db: { select: () => chain } }
})

async function onePagePdf(): Promise<Buffer> {
	const doc = await PDFDocument.create()
	doc.addPage([100, 100])
	return Buffer.from(await doc.save())
}

function serviceWith(bytes: Record<string, Buffer>) {
	const service = Object.create(FilesService.prototype) as FilesService
	const uploads: Express.Multer.File[] = []
	Object.assign(service, {
		logger: new Logger("test"),
		readStoredFileBuffer: jest.fn(async (id: string) => bytes[id]!),
		uploadOpenDocumentForClient: jest.fn(async (args: { file: Express.Multer.File }) => {
			uploads.push(args.file)
			return { fileObjectId: "combined-1" }
		}),
	})
	return { service, uploads }
}

const page = (id: string, extra: Record<string, unknown> = {}) => ({
	id,
	ownerUserId: "u1",
	mime: "application/pdf",
	virusScanStatus: "clean",
	...extra,
})

describe("FilesService.combineOpenDocumentPagesForClient", () => {
	beforeEach(() => {
		mockRows = []
	})

	it("joins the caller's pages and stores them through the open-pool upload path", async () => {
		mockRows = [page("p1"), page("p2")]
		const { service, uploads } = serviceWith({ p1: await onePagePdf(), p2: await onePagePdf() })
		const result = await service.combineOpenDocumentPagesForClient({
			userId: "u1",
			fileObjectIds: ["p1", "p2"],
			title: "Deed of Sale",
		})
		expect(result).toEqual({ fileObjectId: "combined-1", sourceFileObjectIds: ["p1", "p2"] })
		expect(uploads).toHaveLength(1)
		expect(uploads[0]!.mimetype).toBe("application/pdf")
		expect(uploads[0]!.originalname).toBe("Deed of Sale.pdf")
	})

	it("refuses fewer than two pages and repeated pages", async () => {
		const { service } = serviceWith({})
		await expect(
			service.combineOpenDocumentPagesForClient({ userId: "u1", fileObjectIds: ["p1"] })
		).rejects.toBeInstanceOf(BadRequestException)
		await expect(
			service.combineOpenDocumentPagesForClient({ userId: "u1", fileObjectIds: ["p1", "p1"] })
		).rejects.toBeInstanceOf(BadRequestException)
	})

	it("answers someone else's page as not found", async () => {
		mockRows = [page("p1"), page("p2", { ownerUserId: "someone-else" })]
		const { service } = serviceWith({})
		await expect(
			service.combineOpenDocumentPagesForClient({ userId: "u1", fileObjectIds: ["p1", "p2"] })
		).rejects.toBeInstanceOf(NotFoundException)
	})

	it("refuses an infected or unsupported page", async () => {
		mockRows = [page("p1"), page("p2", { virusScanStatus: "infected" })]
		const { service } = serviceWith({})
		await expect(
			service.combineOpenDocumentPagesForClient({ userId: "u1", fileObjectIds: ["p1", "p2"] })
		).rejects.toThrow("security scan")

		mockRows = [page("p1"), page("p2", { mime: "image/heic" })]
		await expect(
			service.combineOpenDocumentPagesForClient({ userId: "u1", fileObjectIds: ["p1", "p2"] })
		).rejects.toThrow("PDF, JPEG or PNG")
	})
})
