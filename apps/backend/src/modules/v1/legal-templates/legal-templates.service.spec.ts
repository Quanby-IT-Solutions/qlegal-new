import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common"
import { eq, isNull, or } from "drizzle-orm"

import {
	legalTemplateFields,
	legalTemplateForms,
	legalTemplateRenderJobs,
	legalTemplateUploads,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import type { FilesService } from "@/modules/v1/files/files.service"
import { firmSubOrgIdForDirectoryViewer } from "@/modules/v1/sub-orgs/lib/firm-scope"

import { type DocumentConversionService } from "./document-conversion.service"
import { LegalTemplatesService } from "./legal-templates.service"

jest.mock("@/config/env.config", () => ({
	env: new Proxy(
		{ NODE_ENV: "test" },
		{ get: (target, key) => (key in target ? target[key as keyof typeof target] : undefined) }
	),
	publicAppUrl: () => "http://localhost:3000",
}))

jest.mock("drizzle-orm", () => {
	const actual = jest.requireActual<typeof import("drizzle-orm")>("drizzle-orm")
	return {
		...actual,
		eq: jest.fn(actual.eq),
		isNull: jest.fn(actual.isNull),
		or: jest.fn(actual.or),
	}
})

jest.mock("@repo/contracts", () => ({
	canAccessRenSessionRecording: jest.fn().mockReturnValue(true),
	allowedDefaultTemplateIds: (isFirmAccount: boolean) =>
		isFirmAccount
			? [
					"affidavit-of-loss",
					"affidavit-of-discrepancy",
					"sworn-affidavit-name-discrepancy",
					"judicial-affidavit",
					"affidavit-of-desistance",
					"special-power-of-attorney",
					"deed-of-absolute-sale",
					"deed-of-donation",
					"contract-of-lease",
					"copy-certification",
				]
			: ["affidavit-of-loss", "affidavit-of-discrepancy", "special-power-of-attorney"],
}))

jest.mock("@/modules/v1/sub-orgs/lib/firm-scope", () => ({
	firmSubOrgIdForDirectoryViewer: jest.fn().mockResolvedValue(null),
}))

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
		legalTemplateFields: table,
		legalTemplateFormDrafts: table,
		legalTemplateForms: table,
		legalTemplateRenderJobs: table,
		legalTemplateUploads: table,
	}
})

jest.mock("./docx-template-utils", () => ({
	extractDocxPlaceholderKeys: jest.fn(),
	extractDocxPreviewText: jest.fn(),
	isDocxFile: jest.fn((mimeType: string, fileName?: string | null) => {
		if (
			mimeType.trim().toLowerCase() ===
			"application/vnd.openxmlformats-officedocument.wordprocessingml.document"
		) {
			return true
		}
		return (fileName?.trim().toLowerCase() ?? "").endsWith(".docx")
	}),
	isDocxMimeType: jest.fn(),
	renderDocxTemplate: jest.fn(),
}))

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
		templateFormat: "unknown",
		detectedPlaceholderKeys: [],
		validationStatus: "pending",
		lastValidatedAt: null,
		createdAt: NOW,
		updatedAt: NOW,
		deletedAt: null,
		...overrides,
	}
}

function createEnpContext(userId: string): QlegalSessionContext {
	return {
		userId,
		sessionId: "session-id",
		role: "enp",
		subOrgIds: ["sub-org-id"],
		complianceAuditAccess: false,
		activeContext: "personal" as const,
		activeSubOrgId: null,
		availableContexts: { personal: true, firm: null },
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
		readStoredFileBuffer: jest.fn(),
	} as unknown as jest.Mocked<
		Pick<FilesService, "getSignedDownloadUrlById" | "readStoredFileBuffer">
	>
	const documentConversionService = {
		convertDocxToPdf: jest.fn(),
	} as unknown as jest.Mocked<Pick<DocumentConversionService, "convertDocxToPdf">>

	let service: LegalTemplatesService

	beforeEach(() => {
		jest.clearAllMocks()
		jest.mocked(firmSubOrgIdForDirectoryViewer).mockResolvedValue(null)
		mockDb.transaction.mockImplementation(async (callback: (tx: typeof mockDb) => unknown) =>
			callback(mockDb)
		)
		service = new LegalTemplatesService(
			filesService as unknown as FilesService,
			documentConversionService as unknown as DocumentConversionService
		)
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

	function enqueueJoinedLimit(rows: unknown[]) {
		mockDb.select.mockReturnValueOnce({
			from: jest.fn().mockReturnValue({
				innerJoin: jest.fn().mockReturnValue({
					innerJoin: jest.fn().mockReturnValue({
						where: jest.fn().mockReturnValue({
							limit: jest.fn().mockResolvedValue(rows),
						}),
					}),
				}),
			}),
		})
	}

	function enqueueInsert(row: unknown) {
		const values = jest.fn().mockReturnValue({
			onConflictDoNothing: jest.fn().mockResolvedValue(undefined),
			onConflictDoUpdate: jest.fn().mockReturnValue({
				returning: jest.fn().mockResolvedValue([row]),
			}),
			returning: jest.fn().mockResolvedValue([row]),
		})
		mockDb.insert.mockReturnValueOnce({
			values,
		})
		return { values }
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

	it("limits default templates to 3 for basic accounts and 10 for firm accounts", async () => {
		enqueueSelectWhere([])
		enqueueSelectLimit([])

		const basicForms = await service.listForms({ userId: "client-basic" })
		expect(basicForms.filter(form => form.source === "default")).toHaveLength(3)
		expect(basicForms.map(form => form.templateId)).toEqual(
			expect.arrayContaining([
				"affidavit-of-loss",
				"affidavit-of-discrepancy",
				"special-power-of-attorney",
			])
		)
		expect(basicForms.find(form => form.templateId === "contract-of-services")).toBeUndefined()

		jest.mocked(firmSubOrgIdForDirectoryViewer).mockResolvedValue("firm-sub-org")
		enqueueSelectWhere([])
		enqueueSelectLimit([{ userId: "enp-firm" }])
		enqueueJoinedWhere([])

		const firmForms = await service.listForms({ userId: "enp-firm" })
		expect(firmForms.filter(form => form.source === "default")).toHaveLength(10)
		expect(firmForms.find(form => form.templateId === "contract-of-lease")).toMatchObject({
			source: "default",
		})
		expect(firmForms.find(form => form.templateId === "contract-of-services")).toBeUndefined()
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

	it("keeps the prior built-in upload active while a fillable replacement is pending validation", async () => {
		const form = makeForm()
		const upload = makeUpload({ id: "pending-upload", isActive: false })
		const file = makeFile({
			mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
		})
		const { isDocxMimeType } = jest.requireMock("./docx-template-utils") as {
			isDocxMimeType: jest.Mock
		}
		enqueueSelectLimit([{ userId: "enp-a" }])
		enqueueSelectLimit([file])
		enqueueSelectLimit([form])
		enqueueUpdate(form)
		enqueueUpdate()
		const insert = enqueueInsert(upload)
		isDocxMimeType.mockReturnValue(true)

		const result = await service.registerUpload({
			userId: "enp-a",
			builtInTemplateId: "affidavit-of-loss",
			fileObjectId: "file-id",
			originalFileName: "fillable-affidavit.docx",
			activateAfterValidation: true,
		})

		expect(result.upload).toMatchObject({ id: "pending-upload", validationStatus: "pending" })
		expect(mockDb.update).toHaveBeenCalledTimes(1)
		expect(insert.values).toHaveBeenCalledWith(
			expect.objectContaining({ isActive: false, validationStatus: "pending" })
		)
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
		expect(filesService.getSignedDownloadUrlById).toHaveBeenCalledWith("file-id", 600, {
			viewerUserId: "enp-a",
		})
		jest.useRealTimers()
	})

	it("returns extracted DOCX preview text for an owned active template form", async () => {
		const { extractDocxPreviewText } = jest.requireMock("./docx-template-utils") as {
			extractDocxPreviewText: jest.Mock
		}
		enqueueSelectLimit([{ userId: "enp-a" }])
		enqueueSelectLimit([makeForm()])
		enqueueSelectLimit([
			makeUpload({
				templateFormat: "docx",
				validationStatus: "valid",
			}),
		])
		filesService.readStoredFileBuffer.mockResolvedValue(Buffer.from("docx"))
		extractDocxPreviewText.mockReturnValue("AFFIDAVIT OF DISCREPANCY\nI, {{client_name}}")

		await expect(
			service.getFormPreview({ formId: "form-id" }, createEnpContext("enp-a"))
		).resolves.toEqual({
			formId: "form-id",
			templateText: "AFFIDAVIT OF DISCREPANCY\nI, {{client_name}}",
		})
		expect(filesService.readStoredFileBuffer).toHaveBeenCalledWith("file-id")
	})

	it("rejects upload access for a non-owned form", async () => {
		enqueueSelectLimit([{ userId: "enp-b" }])
		enqueueJoinedWhere([])

		await expect(
			service.getUploadAccess({ userId: "enp-b", uploadId: "upload-a" })
		).rejects.toThrow(NotFoundException)
	})

	it("creates default field config from detected DOCX placeholders", async () => {
		const { extractDocxPlaceholderKeys, isDocxMimeType } = jest.requireMock(
			"./docx-template-utils"
		) as {
			extractDocxPlaceholderKeys: jest.Mock
			isDocxMimeType: jest.Mock
		}
		const upload = makeUpload({
			id: "upload-1",
			enpUserId: "enp-1",
			detectedPlaceholderKeys: [],
			lastValidatedAt: null,
		})
		enqueueSelectLimit([{ userId: "enp-1" }])
		enqueueJoinedLimit([
			{
				formId: "form-1",
				upload,
				mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
			},
		])
		enqueueSelectWhere([])
		enqueueUpdate()
		const firstInsert = enqueueInsert({ id: "field-1" })
		const secondInsert = enqueueInsert({ id: "field-2" })
		isDocxMimeType.mockReturnValue(true)
		extractDocxPlaceholderKeys.mockReturnValue(["client_name", "document_date"])
		filesService.readStoredFileBuffer.mockResolvedValue(Buffer.from("docx"))

		const result = await service.validateUpload({ uploadId: "upload-1" }, createEnpContext("enp-1"))

		expect(result.detectedPlaceholderKeys).toEqual(["client_name", "document_date"])
		expect(mockDb.transaction).toHaveBeenCalledTimes(1)
		expect(eq).toHaveBeenCalledWith(legalTemplateForms.enpUserId, "enp-1")
		expect(eq).toHaveBeenCalledWith(legalTemplateUploads.enpUserId, "enp-1")
		expect(eq).toHaveBeenCalledWith(legalTemplateUploads.isActive, true)
		expect(isNull).toHaveBeenCalledWith(legalTemplateUploads.deletedAt)
		expect(mockDb.update.mock.results[0]?.value.set).toHaveBeenCalledWith(
			expect.objectContaining({
				templateFormat: "docx",
				validationStatus: "valid",
				detectedPlaceholderKeys: ["client_name", "document_date"],
			})
		)
		expect(mockDb.insert.mock.calls[0]?.[0]).toBe(legalTemplateFields)
		expect(firstInsert.values).toHaveBeenCalledWith(
			expect.objectContaining({
				formId: "form-1",
				enpUserId: "enp-1",
				key: "client_name",
				label: "Client name",
				type: "text",
				sortOrder: 0,
			})
		)
		expect(secondInsert.values).toHaveBeenCalledWith(
			expect.objectContaining({
				key: "document_date",
				label: "Document date",
				type: "text",
				sortOrder: 1,
			})
		)
	})

	it("repairs missing default fields when a DOCX upload is revalidated", async () => {
		const { extractDocxPlaceholderKeys, isDocxMimeType } = jest.requireMock(
			"./docx-template-utils"
		) as {
			extractDocxPlaceholderKeys: jest.Mock
			isDocxMimeType: jest.Mock
		}
		enqueueSelectLimit([{ userId: "enp-1" }])
		enqueueJoinedLimit([
			{
				formId: "form-1",
				upload: makeUpload({
					id: "upload-1",
					enpUserId: "enp-1",
					lastValidatedAt: NOW,
				}),
				mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
			},
		])
		enqueueSelectWhere([])
		enqueueUpdate()
		enqueueInsert({ id: "field-1" })
		isDocxMimeType.mockReturnValue(true)
		extractDocxPlaceholderKeys.mockReturnValue(["client_name"])
		filesService.readStoredFileBuffer.mockResolvedValue(Buffer.from("docx"))

		await service.validateUpload({ uploadId: "upload-1" }, createEnpContext("enp-1"))

		expect(mockDb.insert.mock.calls[0]?.[0]).toBe(legalTemplateFields)
	})

	it("rejects non-DOCX uploads using persisted file metadata", async () => {
		enqueueSelectLimit([{ userId: "enp-1" }])
		enqueueJoinedLimit([
			{
				formId: "form-1",
				upload: makeUpload({ id: "upload-1", enpUserId: "enp-1" }),
				mime: "application/pdf",
			},
		])
		enqueueUpdate()
		const { isDocxMimeType } = jest.requireMock("./docx-template-utils") as {
			isDocxMimeType: jest.Mock
		}
		isDocxMimeType.mockReturnValue(false)

		await expect(
			service.validateUpload({ uploadId: "upload-1" }, createEnpContext("enp-1"))
		).resolves.toMatchObject({
			templateFormat: "unknown",
			validationStatus: "invalid",
			detectedPlaceholderKeys: [],
		})
		expect(filesService.readStoredFileBuffer).not.toHaveBeenCalled()
		expect(mockDb.update.mock.results[0]?.value.set).toHaveBeenCalledWith(
			expect.objectContaining({ validationStatus: "invalid", detectedPlaceholderKeys: [] })
		)
	})

	it("keeps the prior built-in upload active when a pending replacement has no placeholders", async () => {
		const { extractDocxPlaceholderKeys, isDocxMimeType } = jest.requireMock(
			"./docx-template-utils"
		) as {
			extractDocxPlaceholderKeys: jest.Mock
			isDocxMimeType: jest.Mock
		}
		enqueueSelectLimit([{ userId: "enp-1" }])
		enqueueJoinedLimit([
			{
				formId: "form-1",
				upload: makeUpload({
					id: "pending-upload",
					formId: "form-1",
					enpUserId: "enp-1",
					isActive: false,
					validationStatus: "pending",
				}),
				mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
			},
		])
		enqueueUpdate()
		isDocxMimeType.mockReturnValue(true)
		extractDocxPlaceholderKeys.mockReturnValue([])
		filesService.readStoredFileBuffer.mockResolvedValue(Buffer.from("docx"))

		await expect(
			service.validateUpload({ uploadId: "pending-upload" }, createEnpContext("enp-1"))
		).resolves.toMatchObject({ validationStatus: "invalid", detectedPlaceholderKeys: [] })

		expect(or).toHaveBeenCalled()
		expect(mockDb.update).toHaveBeenCalledTimes(1)
		expect(mockDb.update.mock.results[0]?.value.set).toHaveBeenCalledWith(
			expect.not.objectContaining({ isActive: true })
		)
	})

	it("activates a validated pending replacement only after retiring the prior upload", async () => {
		const { extractDocxPlaceholderKeys, isDocxMimeType } = jest.requireMock(
			"./docx-template-utils"
		) as {
			extractDocxPlaceholderKeys: jest.Mock
			isDocxMimeType: jest.Mock
		}
		enqueueSelectLimit([{ userId: "enp-1" }])
		enqueueJoinedLimit([
			{
				formId: "form-1",
				upload: makeUpload({
					id: "pending-upload",
					formId: "form-1",
					enpUserId: "enp-1",
					isActive: false,
					validationStatus: "pending",
				}),
				mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
			},
		])
		enqueueUpdate()
		enqueueUpdate()
		enqueueUpdate()
		enqueueSelectWhere([])
		enqueueInsert({ id: "field-1" })
		isDocxMimeType.mockReturnValue(true)
		extractDocxPlaceholderKeys.mockReturnValue(["client_name"])
		filesService.readStoredFileBuffer.mockResolvedValue(Buffer.from("docx"))

		await expect(
			service.validateUpload({ uploadId: "pending-upload" }, createEnpContext("enp-1"))
		).resolves.toMatchObject({
			validationStatus: "valid",
			detectedPlaceholderKeys: ["client_name"],
		})

		expect(mockDb.update).toHaveBeenCalledTimes(3)
		expect(mockDb.update.mock.results[1]?.value.set).toHaveBeenCalledWith(
			expect.objectContaining({ isActive: false, deletedAt: expect.any(Date) })
		)
		expect(mockDb.update.mock.results[2]?.value.set).toHaveBeenCalledWith(
			expect.objectContaining({ isActive: true, deletedAt: null })
		)
	})

	it("reconciles replacement fields by preserving matches, adding new keys, and retiring removed keys", async () => {
		const { extractDocxPlaceholderKeys, isDocxMimeType } = jest.requireMock(
			"./docx-template-utils"
		) as {
			extractDocxPlaceholderKeys: jest.Mock
			isDocxMimeType: jest.Mock
		}
		enqueueSelectLimit([{ userId: "enp-1" }])
		enqueueJoinedLimit([
			{
				formId: "form-1",
				upload: makeUpload({
					id: "pending-upload",
					formId: "form-1",
					enpUserId: "enp-1",
					isActive: false,
					validationStatus: "pending",
				}),
				mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
			},
		])
		enqueueUpdate()
		enqueueUpdate()
		enqueueUpdate()
		enqueueSelectWhere([{ key: "client_name" }, { key: "removed_required_field" }])
		enqueueUpdate()
		const insert = enqueueInsert({ id: "field-2" })
		isDocxMimeType.mockReturnValue(true)
		extractDocxPlaceholderKeys.mockReturnValue(["client_name", "document_date"])
		filesService.readStoredFileBuffer.mockResolvedValue(Buffer.from("docx"))

		await service.validateUpload({ uploadId: "pending-upload" }, createEnpContext("enp-1"))

		expect(mockDb.insert).toHaveBeenCalledTimes(1)
		expect(insert.values).toHaveBeenCalledWith(
			expect.objectContaining({ key: "document_date", label: "Document date", sortOrder: 1 })
		)
		expect(mockDb.update.mock.results[3]?.value.set).toHaveBeenCalledWith(
			expect.objectContaining({ deletedAt: expect.any(Date) })
		)
	})

	it("rejects validation results above the supported field limit", async () => {
		const { extractDocxPlaceholderKeys, isDocxMimeType } = jest.requireMock(
			"./docx-template-utils"
		) as {
			extractDocxPlaceholderKeys: jest.Mock
			isDocxMimeType: jest.Mock
		}
		enqueueSelectLimit([{ userId: "enp-1" }])
		enqueueJoinedLimit([
			{
				formId: "form-1",
				upload: makeUpload({ id: "upload-1", enpUserId: "enp-1" }),
				mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
			},
		])
		enqueueUpdate()
		isDocxMimeType.mockReturnValue(true)
		extractDocxPlaceholderKeys.mockReturnValue(
			Array.from({ length: 201 }, (_, index) => `field_${index}`)
		)
		filesService.readStoredFileBuffer.mockResolvedValue(Buffer.from("docx"))

		await expect(
			service.validateUpload({ uploadId: "upload-1" }, createEnpContext("enp-1"))
		).resolves.toMatchObject({
			validationStatus: "invalid",
			detectedPlaceholderKeys: [],
			errors: [expect.stringContaining("200")],
		})
		expect(mockDb.transaction).not.toHaveBeenCalled()
	})

	it("rejects inactive or non-owned uploads before reading stored bytes", async () => {
		enqueueSelectLimit([{ userId: "enp-1" }])
		enqueueJoinedLimit([])

		await expect(
			service.validateUpload({ uploadId: "upload-1" }, createEnpContext("enp-1"))
		).rejects.toThrow(NotFoundException)

		expect(eq).toHaveBeenCalledWith(legalTemplateForms.enpUserId, "enp-1")
		expect(eq).toHaveBeenCalledWith(legalTemplateUploads.enpUserId, "enp-1")
		expect(eq).toHaveBeenCalledWith(legalTemplateUploads.isActive, true)
		expect(filesService.readStoredFileBuffer).not.toHaveBeenCalled()
		expect(mockDb.update).not.toHaveBeenCalled()
	})

	it("rejects field keys not present in the active DOCX upload", async () => {
		enqueueSelectLimit([{ userId: "enp-1" }])
		enqueueSelectLimit([makeForm({ id: "form-1", enpUserId: "enp-1" })])
		enqueueSelectLimit([
			makeUpload({
				formId: "form-1",
				enpUserId: "enp-1",
				templateFormat: "docx",
				detectedPlaceholderKeys: ["client_name"],
				validationStatus: "valid",
			}),
		])

		await expect(
			service.upsertFields(
				{
					formId: "form-1",
					fields: [
						{
							key: "unknown_key",
							label: "Unknown",
							type: "text",
							required: false,
							options: [],
							defaultValue: null,
							helpText: null,
							sortOrder: 0,
						},
					],
				},
				createEnpContext("enp-1")
			)
		).rejects.toThrow("Field keys must exist in the active DOCX template")
	})

	it("rejects select fields without options", async () => {
		enqueueSelectLimit([{ userId: "enp-1" }])
		enqueueSelectLimit([makeForm({ id: "form-1", enpUserId: "enp-1" })])
		enqueueSelectLimit([
			makeUpload({
				formId: "form-1",
				enpUserId: "enp-1",
				templateFormat: "docx",
				detectedPlaceholderKeys: ["status"],
			}),
		])

		await expect(
			service.upsertFields(
				{
					formId: "form-1",
					fields: [
						{
							key: "status",
							label: "Status",
							type: "select",
							required: false,
							options: [],
							defaultValue: null,
							helpText: null,
							sortOrder: 0,
						},
					],
				},
				createEnpContext("enp-1")
			)
		).rejects.toThrow("Select fields require at least one option")
		expect(mockDb.insert).not.toHaveBeenCalled()
	})

	it("strips options from non-select fields", async () => {
		enqueueSelectLimit([{ userId: "enp-1" }])
		enqueueSelectLimit([makeForm({ id: "form-1", enpUserId: "enp-1" })])
		enqueueSelectLimit([
			makeUpload({
				formId: "form-1",
				enpUserId: "enp-1",
				templateFormat: "docx",
				detectedPlaceholderKeys: ["client_name"],
			}),
		])
		const insert = enqueueInsert({
			id: "field-1",
			formId: "form-1",
			key: "client_name",
			label: "Client name",
			type: "text",
			required: false,
			options: [],
			defaultValue: null,
			helpText: null,
			sortOrder: 0,
			createdAt: NOW,
			updatedAt: NOW,
		})

		await service.upsertFields(
			{
				formId: "form-1",
				fields: [
					{
						key: "client_name",
						label: "Client name",
						type: "text",
						required: false,
						options: ["must", "not", "persist"],
						defaultValue: null,
						helpText: null,
						sortOrder: 0,
					},
				],
			},
			createEnpContext("enp-1")
		)

		expect(insert.values).toHaveBeenCalledWith(expect.objectContaining({ options: [] }))
	})

	it("saves a private custom form draft for the authenticated user", async () => {
		enqueueSelectLimit([{ userId: "enp-1" }])
		enqueueSelectLimit([makeForm({ id: "form-1", enpUserId: "enp-1" })])
		enqueueSelectWhere([{ key: "client_name" }])
		enqueueInsert({
			id: "draft-1",
			formId: "form-1",
			userId: "enp-1",
			draftData: { client_name: "Ada" },
			updatedAt: NOW,
			createdAt: NOW,
		})

		const result = await service.upsertFormDraft(
			{ formId: "form-1", draftData: { client_name: "Ada" } },
			createEnpContext("enp-1")
		)

		expect(result.draftData).toEqual({ client_name: "Ada" })
	})

	it("rejects draft keys that are not configured fields", async () => {
		enqueueSelectLimit([{ userId: "enp-1" }])
		enqueueSelectLimit([makeForm({ id: "form-1", enpUserId: "enp-1" })])
		enqueueSelectWhere([{ key: "client_name" }])

		await expect(
			service.upsertFormDraft(
				{ formId: "form-1", draftData: { unknown_key: "Ada" } },
				createEnpContext("enp-1")
			)
		).rejects.toThrow("Draft data keys must be configured fields")
		expect(mockDb.insert).not.toHaveBeenCalled()
	})

	it("prepares an owner-scoped DOCX render with configured values and an audit job", async () => {
		jest.useFakeTimers().setSystemTime(NOW)
		const { renderDocxTemplate } = jest.requireMock("./docx-template-utils") as {
			renderDocxTemplate: jest.Mock
		}
		enqueueSelectLimit([{ userId: "enp-1" }])
		enqueueSelectLimit([makeForm({ id: "form-1", enpUserId: "enp-1", name: "Affidavit / Test" })])
		enqueueSelectLimit([
			makeUpload({
				id: "upload-1",
				formId: "form-1",
				enpUserId: "enp-1",
				fileObjectId: "file-1",
				templateFormat: "docx",
				validationStatus: "valid",
			}),
		])
		enqueueSelectWhere([
			{ key: "client_name", required: true },
			{ key: "document_date", required: false },
		])
		const insert = enqueueInsert({ id: "job-1" })
		filesService.readStoredFileBuffer.mockResolvedValue(Buffer.from("template"))
		renderDocxTemplate.mockReturnValue(Buffer.from("rendered-docx"))

		const result = await service.prepareRenderedDocument(
			{
				formId: "form-1",
				format: "docx",
				values: { client_name: "Ada", unknown: "discarded" },
			},
			createEnpContext("enp-1")
		)

		expect(result).toEqual({
			buffer: Buffer.from("rendered-docx"),
			mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
			fileName: "Affidavit_Test-2026-07-28.docx",
		})
		expect(renderDocxTemplate).toHaveBeenCalledWith({
			template: Buffer.from("template"),
			values: { client_name: "Ada" },
		})
		expect(mockDb.insert.mock.calls[0]?.[0]).toBe(legalTemplateRenderJobs)
		expect(insert.values).toHaveBeenCalledWith({
			formId: "form-1",
			uploadId: "upload-1",
			userId: "enp-1",
			exportFormat: "docx",
		})
		expect(eq).toHaveBeenCalledWith(legalTemplateForms.enpUserId, "enp-1")
		expect(eq).toHaveBeenCalledWith(legalTemplateUploads.enpUserId, "enp-1")
		jest.useRealTimers()
	})

	it("rejects missing required render values before reading the template", async () => {
		enqueueSelectLimit([{ userId: "enp-1" }])
		enqueueSelectLimit([makeForm({ id: "form-1", enpUserId: "enp-1" })])
		enqueueSelectLimit([
			makeUpload({
				formId: "form-1",
				enpUserId: "enp-1",
				templateFormat: "docx",
				validationStatus: "valid",
			}),
		])
		enqueueSelectWhere([{ key: "client_name", required: true }])

		await expect(
			service.prepareRenderedDocument(
				{ formId: "form-1", format: "docx", values: {} },
				createEnpContext("enp-1")
			)
		).rejects.toThrow(new BadRequestException("Missing required value: client_name"))
		expect(filesService.readStoredFileBuffer).not.toHaveBeenCalled()
	})

	it("converts a validated rendered DOCX to PDF", async () => {
		jest.useFakeTimers().setSystemTime(NOW)
		const { renderDocxTemplate } = jest.requireMock("./docx-template-utils") as {
			renderDocxTemplate: jest.Mock
		}
		enqueueSelectLimit([{ userId: "enp-1" }])
		enqueueSelectLimit([makeForm({ id: "form-1", enpUserId: "enp-1" })])
		enqueueSelectLimit([
			makeUpload({
				id: "upload-1",
				formId: "form-1",
				enpUserId: "enp-1",
				templateFormat: "docx",
				validationStatus: "valid",
			}),
		])
		enqueueSelectWhere([])
		enqueueInsert({ id: "job-1" })
		filesService.readStoredFileBuffer.mockResolvedValue(Buffer.from("template"))
		renderDocxTemplate.mockReturnValue(Buffer.from("rendered-docx"))
		documentConversionService.convertDocxToPdf.mockResolvedValue({
			buffer: Buffer.from("rendered-pdf"),
			mimeType: "application/pdf",
		})

		const result = await service.prepareRenderedDocument(
			{ formId: "form-1", format: "pdf", values: {} },
			createEnpContext("enp-1")
		)

		expect(documentConversionService.convertDocxToPdf).toHaveBeenCalledWith(
			Buffer.from("rendered-docx")
		)
		expect(result).toEqual({
			buffer: Buffer.from("rendered-pdf"),
			mimeType: "application/pdf",
			fileName: "Affidavit_of_Loss-2026-07-28.pdf",
		})
		jest.useRealTimers()
	})

	it.each([
		[
			"validation",
			() => service.validateUpload({ uploadId: "upload-1" }, createEnpContext("enp-1")),
		],
		["field listing", () => service.listFields({ formId: "form-1" }, createEnpContext("enp-1"))],
		[
			"field updates",
			() => service.upsertFields({ formId: "form-1", fields: [] }, createEnpContext("enp-1")),
		],
		["draft reads", () => service.getFormDraft({ formId: "form-1" }, createEnpContext("enp-1"))],
		[
			"draft updates",
			() => service.upsertFormDraft({ formId: "form-1", draftData: {} }, createEnpContext("enp-1")),
		],
		[
			"document rendering",
			() =>
				service.prepareRenderedDocument(
					{ formId: "form-1", format: "docx", values: {} },
					createEnpContext("enp-1")
				),
		],
	])("rejects revoked ENP profiles before %s", async (_operation, run) => {
		enqueueSelectLimit([])

		await expect(run()).rejects.toThrow(ForbiddenException)
		expect(mockDb.select).toHaveBeenCalledTimes(1)
	})
})
