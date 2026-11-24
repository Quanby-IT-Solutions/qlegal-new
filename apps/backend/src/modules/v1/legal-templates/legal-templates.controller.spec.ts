import { Test, type TestingModule } from "@nestjs/testing"

import { LegalTemplatesController } from "./legal-templates.controller"
import { LegalTemplatesService } from "./legal-templates.service"
import { PersonalTemplatesService } from "./personal-templates.service"

jest.mock("@/config/env.config", () => ({
	env: new Proxy(
		{ NODE_ENV: "test" },
		{ get: (target, key) => (key in target ? target[key as keyof typeof target] : undefined) }
	),
	publicAppUrl: () => "http://localhost:3000",
}))

jest.mock("@orpc/nest", () => ({
	Implement: () => () => undefined,
}))

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		constructor(
			public readonly code: string,
			options?: { message?: string }
		) {
			super(options?.message)
		}
	},
	implement: jest.fn(() => ({
		handler: jest.fn((fn: unknown) => fn),
	})),
}))

/** User ids that have an `enp_profiles` row, for the ENP fallback when the session role is stale. */
const enpProfileUserIds = new Set<string>()

jest.mock("@/modules/v1/auth-profile/lib/assert-enp-session-access", () => ({
	assertEnpSessionAccess: jest.fn(async (ctx: { userId: string; role: string }) => {
		if (ctx.role === "enp" || enpProfileUserIds.has(ctx.userId)) return ctx
		const { ORPCError } = jest.requireMock<typeof import("@orpc/server")>("@orpc/server")
		throw new ORPCError("FORBIDDEN", { message: "Only ENPs can use QuickSign" })
	}),
}))

jest.mock("@thallesp/nestjs-better-auth", () => ({
	Session: () => () => undefined,
}))

jest.mock("@repo/contracts", () => {
	const { z } = jest.requireActual<typeof import("zod")>("zod")
	return {
		LegalTemplateRenderRequestSchema: z.object({
			formId: z.uuid(),
			format: z.enum(["docx", "pdf"]),
			values: z.record(z.string(), z.unknown()),
		}),
	}
})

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

jest.mock("@/config/api-versions.config", () => ({
	v1: {
		legalTemplates: {
			listForms: {},
			createCustomForm: {},
			registerUpload: {},
			deleteUpload: {},
			getUploadAccess: {},
			validateUpload: {},
			listFields: {},
			upsertFields: {},
			getFormDraft: {},
			upsertFormDraft: {},
			getDraft: {},
			upsertDraft: {},
			listSavedDocuments: {},
			createSavedDocument: {},
			updateSavedDocument: {},
			deleteSavedDocument: {},
		},
	},
}))

describe("LegalTemplatesController", () => {
	type MockHandler = (args: { input: unknown; context?: unknown }) => Promise<unknown>
	let controller: LegalTemplatesController
	const service = {
		listForms: jest.fn(),
		createCustomFormFromContract: jest.fn(),
		registerUploadFromContract: jest.fn(),
		deleteUpload: jest.fn(),
		getUploadAccess: jest.fn(),
		validateUpload: jest.fn(),
		listFields: jest.fn(),
		upsertFields: jest.fn(),
		getFormDraft: jest.fn(),
		upsertFormDraft: jest.fn(),
		prepareRenderedDocument: jest.fn(),
		getDraft: jest.fn(),
		upsertDraft: jest.fn(),
		listSavedDocuments: jest.fn(),
		createSavedDocument: jest.fn(),
		updateSavedDocument: jest.fn(),
		deleteSavedDocument: jest.fn(),
	}
	const personalTemplates = {
		list: jest.fn(),
		get: jest.fn(),
		create: jest.fn(),
		createBlank: jest.fn(),
		update: jest.fn(),
		delete: jest.fn(),
	}
	const session = { user: { id: "enp-user-id" } }

	beforeEach(async () => {
		jest.clearAllMocks()
		const module: TestingModule = await Test.createTestingModule({
			controllers: [LegalTemplatesController],
			providers: [
				{ provide: LegalTemplatesService, useValue: service },
				{ provide: PersonalTemplatesService, useValue: personalTemplates },
			],
		}).compile()
		controller = module.get(LegalTemplatesController)
	})

	it("delegates list forms with the authenticated user id", async () => {
		service.listForms.mockResolvedValue([])
		const handler = (await controller.listForms(session as never)) as unknown as MockHandler

		await expect(handler({ input: { source: "default" } })).resolves.toEqual([])
		expect(service.listForms).toHaveBeenCalledWith({
			userId: "enp-user-id",
			input: { source: "default" },
		})
	})

	it("delegates create custom form with contract input", async () => {
		const created = { id: "custom-form" }
		const input = {
			title: "Custom",
			fileObjectId: "file-id",
			fileName: "custom.pdf",
			contentType: "application/pdf",
			sizeBytes: 10,
		}
		service.createCustomFormFromContract.mockResolvedValue(created)
		const handler = (await controller.createCustomForm(session as never)) as unknown as MockHandler

		await expect(handler({ input })).resolves.toBe(created)
		expect(service.createCustomFormFromContract).toHaveBeenCalledWith({
			userId: "enp-user-id",
			input,
		})
	})

	it("delegates register upload with contract input", async () => {
		const registered = { id: "built-in-form" }
		const input = {
			templateId: "affidavit-of-loss",
			fileObjectId: "file-id",
			fileName: "override.pdf",
			contentType: "application/pdf",
			sizeBytes: 10,
		}
		service.registerUploadFromContract.mockResolvedValue(registered)
		const handler = (await controller.registerUpload(session as never)) as unknown as MockHandler

		await expect(handler({ input })).resolves.toBe(registered)
		expect(service.registerUploadFromContract).toHaveBeenCalledWith({
			userId: "enp-user-id",
			input,
		})
	})

	it("delegates delete by form id and access by upload id", async () => {
		service.deleteUpload.mockResolvedValue({ success: true, formId: "form-id" })
		service.getUploadAccess.mockResolvedValue({ uploadId: "upload-id", formId: "form-id" })

		const deleteHandler = (await controller.deleteUpload(
			session as never
		)) as unknown as MockHandler
		const accessHandler = (await controller.getUploadAccess(
			session as never
		)) as unknown as MockHandler

		await expect(deleteHandler({ input: { formId: "form-id" } })).resolves.toEqual({
			success: true,
			formId: "form-id",
		})
		await expect(accessHandler({ input: { uploadId: "upload-id" } })).resolves.toEqual({
			uploadId: "upload-id",
			formId: "form-id",
		})
		expect(service.deleteUpload).toHaveBeenCalledWith({
			userId: "enp-user-id",
			formId: "form-id",
		})
		expect(service.getUploadAccess).toHaveBeenCalledWith({
			userId: "enp-user-id",
			uploadId: "upload-id",
		})
	})

	it("delegates document field and draft endpoints with the authenticated context", async () => {
		service.validateUpload.mockResolvedValue({ uploadId: "upload-id" })
		service.listFields.mockResolvedValue([])
		service.upsertFields.mockResolvedValue([])
		service.getFormDraft.mockResolvedValue({ formId: "form-id", draftData: {}, updatedAt: null })
		service.upsertFormDraft.mockResolvedValue({
			formId: "form-id",
			draftData: { client_name: "Ada" },
			updatedAt: "2026-07-28T01:00:00.000Z",
		})

		const validateHandler = (await controller.validateUpload(
			session as never
		)) as unknown as MockHandler
		const listFieldsHandler = (await controller.listFields(
			session as never
		)) as unknown as MockHandler
		const upsertFieldsHandler = (await controller.upsertFields(
			session as never
		)) as unknown as MockHandler
		const getDraftHandler = (await controller.getFormDraft(
			session as never
		)) as unknown as MockHandler
		const upsertDraftHandler = (await controller.upsertFormDraft(
			session as never
		)) as unknown as MockHandler
		const qlegal = {
			userId: "enp-user-id",
			sessionId: "session-id",
			role: "enp",
			subOrgIds: ["sub-org-id"],
			complianceAuditAccess: false,
			activeContext: "personal" as const,
			activeSubOrgId: null,
			availableContexts: { personal: true, firm: null },
		}

		await validateHandler({ input: { uploadId: "upload-id" }, context: { qlegal } })
		await listFieldsHandler({ input: { formId: "form-id" }, context: { qlegal } })
		await upsertFieldsHandler({ input: { formId: "form-id", fields: [] }, context: { qlegal } })
		await getDraftHandler({ input: { formId: "form-id" }, context: { qlegal } })
		await upsertDraftHandler({
			input: { formId: "form-id", draftData: { client_name: "Ada" } },
			context: { qlegal },
		})

		expect(service.validateUpload).toHaveBeenCalledWith({ uploadId: "upload-id" }, qlegal)
		expect(service.listFields).toHaveBeenCalledWith({ formId: "form-id" }, qlegal)
		expect(service.upsertFields).toHaveBeenCalledWith({ formId: "form-id", fields: [] }, qlegal)
		expect(service.getFormDraft).toHaveBeenCalledWith({ formId: "form-id" }, qlegal)
		expect(service.upsertFormDraft).toHaveBeenCalledWith(
			{ formId: "form-id", draftData: { client_name: "Ada" } },
			qlegal
		)
	})

	function qlegalAs(role: string) {
		return {
			qlegal: {
				userId: "enp-user-id",
				sessionId: "session-id",
				role,
				subOrgIds: [],
				complianceAuditAccess: false,
				activeContext: "personal" as const,
				activeSubOrgId: null,
				availableContexts: { personal: true, firm: null },
			},
		}
	}

	it("lets ENPs list and save documents under their own user id", async () => {
		service.listSavedDocuments.mockResolvedValue([])
		service.createSavedDocument.mockResolvedValue({ id: "doc-1" })
		const listHandler = (await controller.listSavedDocuments(
			session as never
		)) as unknown as MockHandler
		const createHandler = (await controller.createSavedDocument(
			session as never
		)) as unknown as MockHandler
		const input = { templateId: "deed-of-absolute-sale", title: "Lot 12", data: {} }

		await listHandler({ input: undefined, context: qlegalAs("enp") })
		await createHandler({ input, context: qlegalAs("enp") })

		expect(service.listSavedDocuments).toHaveBeenCalledWith({ userId: "enp-user-id" })
		expect(service.createSavedDocument).toHaveBeenCalledWith({ userId: "enp-user-id", input })
	})

	it("lets an ENP save when the session role comes through as none", async () => {
		enpProfileUserIds.add("enp-user-id")
		service.listSavedDocuments.mockResolvedValue([])
		const listHandler = (await controller.listSavedDocuments(
			session as never
		)) as unknown as MockHandler

		try {
			await listHandler({ input: undefined, context: qlegalAs("none") })
		} finally {
			enpProfileUserIds.clear()
		}

		expect(service.listSavedDocuments).toHaveBeenCalledWith({ userId: "enp-user-id" })
	})

	it("refuses saved documents to anyone who is not an ENP", async () => {
		const handlers = (await Promise.all([
			controller.listSavedDocuments(session as never),
			controller.createSavedDocument(session as never),
			controller.updateSavedDocument(session as never),
			controller.deleteSavedDocument(session as never),
		])) as unknown as MockHandler[]

		for (const handler of handlers) {
			await expect(
				handler({ input: { id: "doc-1" }, context: qlegalAs("client") })
			).rejects.toThrow("Only ENPs can save documents")
		}
		expect(service.listSavedDocuments).not.toHaveBeenCalled()
		expect(service.createSavedDocument).not.toHaveBeenCalled()
		expect(service.updateSavedDocument).not.toHaveBeenCalled()
		expect(service.deleteSavedDocument).not.toHaveBeenCalled()
	})

	it("delegates personal templates under the ENP's own user id", async () => {
		const [list, get, create, update, remove] = (await Promise.all([
			controller.listPersonalTemplates(session as never),
			controller.getPersonalTemplate(session as never),
			controller.createPersonalTemplate(session as never),
			controller.updatePersonalTemplate(session as never),
			controller.deletePersonalTemplate(session as never),
		])) as unknown as [MockHandler, MockHandler, MockHandler, MockHandler, MockHandler]
		const createInput = { title: "Lease", fileObjectId: "file-1", fileName: "lease.docx" }
		const updateInput = { id: "tpl-1", contentHtml: "<p>x</p>" }

		await list({ input: undefined, context: qlegalAs("enp") })
		await get({ input: { id: "tpl-1" }, context: qlegalAs("enp") })
		await create({ input: createInput, context: qlegalAs("enp") })
		await update({ input: updateInput, context: qlegalAs("enp") })
		await remove({ input: { id: "tpl-1" }, context: qlegalAs("enp") })

		expect(personalTemplates.list).toHaveBeenCalledWith({ userId: "enp-user-id" })
		expect(personalTemplates.get).toHaveBeenCalledWith({ userId: "enp-user-id", id: "tpl-1" })
		expect(personalTemplates.create).toHaveBeenCalledWith({
			userId: "enp-user-id",
			input: createInput,
		})
		expect(personalTemplates.update).toHaveBeenCalledWith({
			userId: "enp-user-id",
			input: updateInput,
		})
		expect(personalTemplates.delete).toHaveBeenCalledWith({ userId: "enp-user-id", id: "tpl-1" })
	})

	it("creates a blank personal template under the ENP's own user id", async () => {
		const handler = (await controller.createBlankPersonalTemplate(
			session as never
		)) as unknown as MockHandler
		const input = { title: "Authorization letter" }

		await handler({ input, context: qlegalAs("enp") })

		expect(personalTemplates.createBlank).toHaveBeenCalledWith({ userId: "enp-user-id", input })
	})

	it("refuses personal templates to anyone who is not an ENP", async () => {
		const handler = (await controller.listPersonalTemplates(
			session as never
		)) as unknown as MockHandler

		await expect(handler({ input: undefined, context: qlegalAs("client") })).rejects.toThrow(
			"Only ENPs can save documents"
		)
		expect(personalTemplates.list).not.toHaveBeenCalled()
	})

	it("rejects a session/context user mismatch before calling the service", async () => {
		const handler = (await controller.validateUpload(session as never)) as unknown as MockHandler

		await expect(
			handler({
				input: { uploadId: "upload-id" },
				context: {
					qlegal: {
						userId: "another-user-id",
						sessionId: "session-id",
						role: "enp",
						subOrgIds: [],
						complianceAuditAccess: false,
						activeContext: "personal" as const,
						activeSubOrgId: null,
						availableContexts: { personal: true, firm: null },
					},
				},
			})
		).rejects.toThrow("Session context does not match authenticated user")
		expect(service.validateUpload).not.toHaveBeenCalled()
	})

	it("parses and sends a rendered document using the authenticated session context", async () => {
		const rendered = {
			buffer: Buffer.from("rendered-docx"),
			mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
			fileName: "Affidavit_of_Loss-2026-07-28.docx",
		}
		const response = { send: jest.fn(), setHeader: jest.fn() }
		service.prepareRenderedDocument.mockResolvedValue(rendered)

		await controller.renderForm(
			"550e8400-e29b-41d4-a716-446655440001",
			{ format: "docx", values: { client_name: "Ada" } },
			session as never,
			response as never
		)

		expect(service.prepareRenderedDocument).toHaveBeenCalledWith(
			{
				formId: "550e8400-e29b-41d4-a716-446655440001",
				format: "docx",
				values: { client_name: "Ada" },
			},
			{
				userId: "enp-user-id",
				sessionId: "unknown",
				role: "none",
				subOrgIds: [],
				complianceAuditAccess: false,
				activeContext: "personal" as const,
				activeSubOrgId: null,
				availableContexts: { personal: true, firm: null },
			}
		)
		expect(response.setHeader).toHaveBeenNthCalledWith(1, "Content-Type", rendered.mimeType)
		expect(response.setHeader).toHaveBeenNthCalledWith(
			2,
			"Content-Disposition",
			`attachment; filename="${rendered.fileName}"`
		)
		expect(response.send).toHaveBeenCalledWith(rendered.buffer)
	})

	it("uses the route form id when the request body includes a different form id", async () => {
		const response = { send: jest.fn(), setHeader: jest.fn() }
		service.prepareRenderedDocument.mockResolvedValue({
			buffer: Buffer.from("rendered-docx"),
			mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
			fileName: "Affidavit_of_Loss-2026-07-28.docx",
		})

		await controller.renderForm(
			"550e8400-e29b-41d4-a716-446655440001",
			{
				formId: "550e8400-e29b-41d4-a716-446655440002",
				format: "docx",
				values: { client_name: "Ada" },
			},
			session as never,
			response as never
		)

		expect(service.prepareRenderedDocument).toHaveBeenCalledWith(
			expect.objectContaining({ formId: "550e8400-e29b-41d4-a716-446655440001" }),
			expect.anything()
		)
	})

	it("rejects invalid render bodies before calling the service", async () => {
		await expect(
			controller.renderForm(
				"550e8400-e29b-41d4-a716-446655440001",
				{ format: "txt", values: {} } as never,
				session as never,
				{ send: jest.fn(), setHeader: jest.fn() } as never
			)
		).rejects.toThrow()
		expect(service.prepareRenderedDocument).not.toHaveBeenCalled()
	})
})
