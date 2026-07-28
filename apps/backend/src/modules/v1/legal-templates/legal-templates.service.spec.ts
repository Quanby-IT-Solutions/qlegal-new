import { ForbiddenException, NotFoundException } from "@nestjs/common"

import { db } from "@/common/database/database.client"
import type { FilesService } from "@/modules/v1/files/files.service"

import { LegalTemplatesService } from "./legal-templates.service"

jest.mock("@repo/db/schema", () => {
	const table = new Proxy(
		{},
		{
			get: (_target, property) => String(property),
		}
	)
	return {
		enpProfiles: table,
		fileObjects: table,
		legalTemplateDrafts: table,
		legalTemplateForms: table,
		legalTemplateUploads: table,
	}
})

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
		transaction: jest.fn(),
	},
}))

const NOW = new Date("2026-07-28T01:00:00.000Z")

function makeForm(overrides?: Record<string, unknown>) {
	return {
		id: "form-id",
		enpUserId: "enp-a",
		builtInTemplateId: "affidavit-of-loss",
		name: "Affidavit of Loss",
		description: "Override",
		status: "active",
		createdAt: NOW,
		updatedAt: NOW,
		deletedAt: null,
		...overrides,
	}
}

function makeUpload(overrides?: Record<string, unknown>) {
	return {
		id: "upload-id",
		formId: "form-id",
		enpUserId: "enp-a",
		fileObjectId: "file-id",
		originalFileName: "custom-affidavit.pdf",
		version: 1,
		isActive: true,
		createdAt: NOW,
		updatedAt: NOW,
		deletedAt: null,
		...overrides,
	}
}

function makeFile(overrides?: Record<string, unknown>) {
	return {
		id: "file-id",
		ownerUserId: "enp-a",
		subOrgId: "sub-org-id",
		bucket: "qlegal-documents",
		s3Key: "sub-org-id/file-id/template.pdf",
		mime: "application/pdf",
		sizeBytes: 12345,
		purpose: "legal_template_upload",
		deletedAt: null,
		...overrides,
	}
}

describe("LegalTemplatesService", () => {
	const mockDb = db as unknown as {
		select: jest.Mock
		insert: jest.Mock
		update: jest.Mock
		transaction: jest.Mock
	}
	const filesService = {
		getSignedDownloadUrlById: jest.fn(),
	} as unknown as jest.Mocked<Pick<FilesService, "getSignedDownloadUrlById">>

	let service: LegalTemplatesService

	beforeEach(() => {
		jest.clearAllMocks()
		mockDb.transaction.mockImplementation(async (callback: (tx: typeof mockDb) => unknown) =>
			callback(mockDb)
		)
		service = new LegalTemplatesService(filesService as unknown as FilesService)
	})

	function enqueueSelectWhere(rows: unknown[]) {
		mockDb.select.mockReturnValueOnce({
			from: jest.fn().mockReturnValue({
				where: jest.fn().mockResolvedValue(rows),
			}),
		})
	}

	function enqueueSelectLimit(rows: unknown[]) {
		mockDb.select.mockReturnValueOnce({
			from: jest.fn().mockReturnValue({
				where: jest.fn().mockReturnValue({
					limit: jest.fn().mockResolvedValue(rows),
				}),
			}),
		})
	}

	function enqueueJoinedWhere(rows: unknown[]) {
		mockDb.select.mockReturnValueOnce({
			from: jest.fn().mockReturnValue({
				innerJoin: jest.fn().mockReturnValue({
					innerJoin: jest.fn().mockReturnValue({
						where: jest.fn().mockResolvedValue(rows),
					}),
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue(rows),
					}),
				}),
			}),
		})
	}

	function enqueueInsert(row: unknown) {
		mockDb.insert.mockReturnValueOnce({
			values: jest.fn().mockReturnValue({
				returning: jest.fn().mockResolvedValue([row]),
			}),
		})
	}

	function enqueueUpdate(row?: unknown) {
		const chain = {
			where: jest.fn().mockResolvedValue(undefined),
			returning: jest.fn().mockResolvedValue(row ? [row] : []),
		}
		mockDb.update.mockReturnValueOnce({
			set: jest.fn().mockReturnValue({
				where: jest.fn().mockReturnValue(chain),
			}),
		})
	}

	it("keeps another ENP's upload from affecting the current ENP list result", async () => {
		enqueueSelectWhere([])
		enqueueSelectLimit([{ userId: "enp-a" }])
		enqueueJoinedWhere([
			{
				formId: "form-a",
				uploadId: "upload-a",
				enpUserId: "enp-a",
				builtInTemplateId: "affidavit-of-loss",
				name: "Affidavit of Loss",
				description: "A override",
				formCreatedAt: NOW,
				uploadUpdatedAt: NOW,
				fileObjectId: "file-a",
				originalFileName: "a.pdf",
				mime: "application/pdf",
				sizeBytes: 111,
			},
		])

		const enpAForms = await service.listForms({ userId: "enp-a" })
		expect(enpAForms.find(form => form.templateId === "affidavit-of-loss")).toMatchObject({
			source: "enp_upload",
			fileObjectId: "file-a",
			upload: { id: "upload-a" },
			uploadedByUserId: "enp-a",
		})

		enqueueSelectWhere([])
		enqueueSelectLimit([{ userId: "enp-b" }])
		enqueueJoinedWhere([])

		const enpBForms = await service.listForms({ userId: "enp-b" })
		expect(enpBForms.find(form => form.templateId === "affidavit-of-loss")).toMatchObject({
			source: "default",
			uploadedByUserId: null,
		})
		expect(enpBForms.find(form => form.templateId === "affidavit-of-loss")).not.toHaveProperty(
			"fileObjectId"
		)
	})

	it("lists ENP custom forms only for the owning ENP", async () => {
		enqueueSelectWhere([])
		enqueueSelectLimit([{ userId: "enp-a" }])
		enqueueJoinedWhere([
			{
				formId: "custom-form",
				uploadId: "custom-upload",
				enpUserId: "enp-a",
				builtInTemplateId: null,
				name: "Lease Addendum",
				description: null,
				formCreatedAt: NOW,
				uploadUpdatedAt: NOW,
				fileObjectId: "custom-file",
				originalFileName: "lease-addendum.pdf",
				mime: "application/pdf",
				sizeBytes: 222,
			},
		])

		const enpForms = await service.listForms({ userId: "enp-a", input: { source: "custom" } })
		expect(enpForms).toEqual([
			expect.objectContaining({
				id: "custom-form",
				source: "custom",
				templateId: undefined,
				upload: { id: "custom-upload" },
				uploadedByUserId: "enp-a",
			}),
		])

		enqueueSelectWhere([])
		enqueueSelectLimit([])

		const clientForms = await service.listForms({
			userId: "client-user",
			input: { source: "custom" },
		})
		expect(clientForms).toEqual([])
	})

	it("requires an ENP profile to create custom forms", async () => {
		enqueueSelectLimit([])

		await expect(
			service.createCustomForm({
				userId: "client-user",
				name: "Client custom",
				fileObjectId: "file-id",
				originalFileName: "client.pdf",
			})
		).rejects.toThrow(ForbiddenException)
	})

	it("creates custom forms and uploads in one transaction", async () => {
		const form = makeForm({ builtInTemplateId: null, name: "Lease Addendum" })
		const upload = makeUpload({ formId: "form-id", originalFileName: "lease-addendum.pdf" })
		const file = makeFile()
		enqueueSelectLimit([{ userId: "enp-a" }])
		enqueueSelectLimit([file])
		enqueueInsert(form)
		enqueueInsert(upload)

		const result = await service.createCustomForm({
			userId: "enp-a",
			name: "Lease Addendum",
			fileObjectId: "file-id",
			originalFileName: "lease-addendum.pdf",
		})

		expect(result).toMatchObject({
			id: "form-id",
			source: "custom",
			fileObjectId: "file-id",
			fileName: "lease-addendum.pdf",
			upload: { id: "upload-id" },
		})
		expect(mockDb.transaction).toHaveBeenCalledTimes(1)
		expect(mockDb.insert).toHaveBeenCalledTimes(2)
	})

	it("registers a built-in upload for the owning ENP file", async () => {
		const form = makeForm()
		const upload = makeUpload()
		const file = makeFile()
		enqueueSelectLimit([{ userId: "enp-a" }])
		enqueueSelectLimit([file])
		enqueueSelectLimit([])
		enqueueInsert(form)
		enqueueUpdate()
		enqueueInsert(upload)

		const result = await service.registerUpload({
			userId: "enp-a",
			builtInTemplateId: "affidavit-of-loss",
			fileObjectId: "file-id",
			originalFileName: "custom-affidavit.pdf",
		})

		expect(result).toMatchObject({
			id: "form-id",
			templateId: "affidavit-of-loss",
			source: "enp_upload",
			fileObjectId: "file-id",
			fileName: "custom-affidavit.pdf",
			upload: { id: "upload-id" },
		})
		expect(mockDb.transaction).toHaveBeenCalledTimes(1)
		expect(mockDb.insert).toHaveBeenCalledTimes(2)
		expect(mockDb.update).toHaveBeenCalledTimes(1)
	})

	it("deleting a built-in upload restores default fallback without archiving the form", async () => {
		enqueueSelectLimit([{ userId: "enp-a" }])
		enqueueSelectLimit([makeForm({ builtInTemplateId: "affidavit-of-loss" })])
		enqueueUpdate()

		const result = await service.deleteUpload({ userId: "enp-a", formId: "form-id" })

		expect(result).toEqual({ success: true, formId: "form-id" })
		expect(mockDb.transaction).toHaveBeenCalledTimes(1)
		expect(mockDb.update).toHaveBeenCalledTimes(1)
	})

	it("deleting a custom form soft-deletes the form", async () => {
		enqueueSelectLimit([{ userId: "enp-a" }])
		enqueueSelectLimit([makeForm({ builtInTemplateId: null })])
		enqueueUpdate()
		enqueueUpdate()

		await expect(service.deleteUpload({ userId: "enp-a", formId: "custom-form" })).resolves.toEqual(
			{
				success: true,
				formId: "custom-form",
			}
		)
		expect(mockDb.transaction).toHaveBeenCalledTimes(1)
		expect(mockDb.update).toHaveBeenCalledTimes(2)
	})

	it("returns private upload access only for an owned active upload", async () => {
		jest.useFakeTimers().setSystemTime(NOW)
		filesService.getSignedDownloadUrlById.mockResolvedValue({
			url: "https://files.example.test/template.pdf",
			expiresInSeconds: 600,
		})
		enqueueSelectLimit([{ userId: "enp-a" }])
		enqueueJoinedWhere([
			{
				uploadId: "upload-id",
				formId: "form-id",
				enpUserId: "enp-a",
				fileObjectId: "file-id",
			},
		])

		const access = await service.getUploadAccess({ userId: "enp-a", uploadId: "upload-id" })

		expect(access).toEqual({
			uploadId: "upload-id",
			formId: "form-id",
			fileObjectId: "file-id",
			accessUrl: "https://files.example.test/template.pdf",
			expiresAt: "2026-07-28T01:10:00.000Z",
		})
		expect(filesService.getSignedDownloadUrlById).toHaveBeenCalledWith("file-id", 600)
		jest.useRealTimers()
	})

	it("rejects upload access for a non-owned form", async () => {
		enqueueSelectLimit([{ userId: "enp-b" }])
		enqueueJoinedWhere([])

		await expect(
			service.getUploadAccess({ userId: "enp-b", uploadId: "upload-a" })
		).rejects.toThrow(NotFoundException)
	})
})
