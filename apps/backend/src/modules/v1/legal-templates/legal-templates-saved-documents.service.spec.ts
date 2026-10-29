jest.mock("@/config/env.config", () => ({
	env: new Proxy(
		{ NODE_ENV: "test" },
		{ get: (target, key) => (key in target ? target[key as keyof typeof target] : undefined) }
	),
	publicAppUrl: () => "http://localhost:3000",
}))

import { ConflictException, NotFoundException } from "@nestjs/common"

import { db } from "@/common/database/database.client"
import type { FilesService } from "@/modules/v1/files/files.service"

import { type DocumentConversionService } from "./document-conversion.service"
import { LegalTemplatesService } from "./legal-templates.service"

jest.mock("@repo/contracts", () => ({
	allowedDefaultTemplateIds: () => [],
	LEGAL_TEMPLATE_SAVED_DOCUMENT_LIMIT: 5,
}))

jest.mock("@repo/db/schema", () => {
	const table = new Proxy({}, { get: (_target, property) => String(property) })
	return new Proxy({}, { get: () => table })
})

jest.mock("@/modules/v1/sub-orgs/lib/firm-scope", () => ({
	firmSubOrgIdForDirectoryViewer: jest.fn().mockResolvedValue(null),
}))

jest.mock("./docx-template-utils", () => ({
	extractDocxPlaceholderKeys: jest.fn(),
	extractDocxPreviewText: jest.fn(),
	isDocxFile: jest.fn(),
	isDocxMimeType: jest.fn(),
	renderDocxTemplate: jest.fn(),
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
		delete: jest.fn(),
		execute: jest.fn(),
		transaction: jest.fn(),
	},
}))

const NOW = new Date("2026-10-15T08:00:00.000Z")

function makeRow(overrides?: Record<string, unknown>) {
	return {
		id: "doc-1",
		userId: "enp-a",
		templateId: "deed-of-absolute-sale",
		title: "Villanueva to Bautista — Lot 12",
		data: { tctNo: "123-2021004817" },
		createdAt: NOW,
		updatedAt: NOW,
		...overrides,
	}
}

describe("LegalTemplatesService saved documents", () => {
	const mockDb = db as unknown as {
		select: jest.Mock
		insert: jest.Mock
		update: jest.Mock
		delete: jest.Mock
		execute: jest.Mock
		transaction: jest.Mock
	}
	let service: LegalTemplatesService

	beforeEach(() => {
		jest.clearAllMocks()
		mockDb.transaction.mockImplementation(async (callback: (tx: typeof mockDb) => unknown) =>
			callback(mockDb)
		)
		service = new LegalTemplatesService(
			{} as unknown as FilesService,
			{} as unknown as DocumentConversionService
		)
	})

	it("lists the user's documents and skips templates no longer in the catalogue", async () => {
		const orderBy = jest
			.fn()
			.mockResolvedValue([makeRow(), makeRow({ id: "doc-2", templateId: "retired-template" })])
		mockDb.select.mockReturnValue({
			from: jest.fn().mockReturnValue({ where: jest.fn().mockReturnValue({ orderBy }) }),
		})

		const documents = await service.listSavedDocuments({ userId: "enp-a" })

		expect(documents).toEqual([
			{
				id: "doc-1",
				templateId: "deed-of-absolute-sale",
				title: "Villanueva to Bautista — Lot 12",
				data: { tctNo: "123-2021004817" },
				createdAt: NOW.toISOString(),
				updatedAt: NOW.toISOString(),
			},
		])
	})

	function enqueueCount(count: number) {
		mockDb.select.mockReturnValueOnce({
			from: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue([{ count }]) }),
		})
	}

	it("saves a new document for the user", async () => {
		enqueueCount(2)
		const values = jest
			.fn()
			.mockReturnValue({ returning: jest.fn().mockResolvedValue([makeRow()]) })
		mockDb.insert.mockReturnValue({ values })

		const document = await service.createSavedDocument({
			userId: "enp-a",
			input: {
				templateId: "deed-of-absolute-sale",
				title: "Villanueva to Bautista — Lot 12",
				data: { tctNo: "123-2021004817" },
			},
		})

		expect(values).toHaveBeenCalledWith({
			userId: "enp-a",
			templateId: "deed-of-absolute-sale",
			title: "Villanueva to Bautista — Lot 12",
			data: { tctNo: "123-2021004817" },
		})
		expect(document.id).toBe("doc-1")
		expect(mockDb.execute).toHaveBeenCalledTimes(1)
	})

	it("refuses a sixth saved document", async () => {
		enqueueCount(5)

		await expect(
			service.createSavedDocument({
				userId: "enp-a",
				input: { templateId: "deed-of-absolute-sale", title: "One too many", data: {} },
			})
		).rejects.toBeInstanceOf(ConflictException)
		expect(mockDb.insert).not.toHaveBeenCalled()
	})

	it("renames a document without touching its contents", async () => {
		const set = jest.fn().mockReturnValue({
			where: jest.fn().mockReturnValue({
				returning: jest.fn().mockResolvedValue([makeRow({ title: "Renamed" })]),
			}),
		})
		mockDb.update.mockReturnValue({ set })

		const document = await service.updateSavedDocument({
			userId: "enp-a",
			input: { id: "doc-1", title: "Renamed" },
		})

		expect(set).toHaveBeenCalledWith({ title: "Renamed", updatedAt: expect.any(Date) })
		expect(document.title).toBe("Renamed")
	})

	it("refuses to update a document the user does not own", async () => {
		mockDb.update.mockReturnValue({
			set: jest.fn().mockReturnValue({
				where: jest.fn().mockReturnValue({ returning: jest.fn().mockResolvedValue([]) }),
			}),
		})

		await expect(
			service.updateSavedDocument({ userId: "enp-b", input: { id: "doc-1", data: {} } })
		).rejects.toBeInstanceOf(NotFoundException)
	})

	it("deletes only the user's own document", async () => {
		mockDb.delete
			.mockReturnValueOnce({
				where: jest.fn().mockReturnValue({
					returning: jest.fn().mockResolvedValue([{ id: "doc-1" }]),
				}),
			})
			.mockReturnValueOnce({
				where: jest.fn().mockReturnValue({ returning: jest.fn().mockResolvedValue([]) }),
			})

		await expect(service.deleteSavedDocument({ userId: "enp-a", id: "doc-1" })).resolves.toEqual({
			id: "doc-1",
		})
		await expect(
			service.deleteSavedDocument({ userId: "enp-b", id: "doc-1" })
		).rejects.toBeInstanceOf(NotFoundException)
	})
})
