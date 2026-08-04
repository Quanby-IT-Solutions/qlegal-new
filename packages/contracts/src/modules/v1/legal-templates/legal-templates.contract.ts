import { oc } from "@orpc/contract"

import {
	CreateCustomLegalTemplateFormInputSchema,
	DeleteLegalTemplateUploadInputSchema,
	DeleteLegalTemplateUploadResultSchema,
	GetDraftInputSchema,
	GetLegalTemplateUploadAccessInputSchema,
	LegalTemplateDraftSchema,
	LegalTemplateFormSchema,
	LegalTemplateUploadAccessSchema,
	ListLegalTemplateFormsInputSchema,
	RegisterLegalTemplateUploadInputSchema,
	UpsertDraftInputSchema,
} from "./legal-templates.schema.js"

export const legalTemplatesContract = {
	listForms: oc
		.route({
			method: "GET",
			path: "/legal-templates/forms",
			summary: "List legal template forms",
			tags: ["Legal Templates"],
		})
		.input(ListLegalTemplateFormsInputSchema)
		.output(LegalTemplateFormSchema.array()),

	createCustomForm: oc
		.route({
			method: "POST",
			path: "/legal-templates/forms/custom",
			summary: "Create a custom legal template form",
			tags: ["Legal Templates"],
		})
		.input(CreateCustomLegalTemplateFormInputSchema)
		.output(LegalTemplateFormSchema),

	registerUpload: oc
		.route({
			method: "POST",
			path: "/legal-templates/uploads",
			summary: "Register an ENP-uploaded legal template form",
			tags: ["Legal Templates"],
		})
		.input(RegisterLegalTemplateUploadInputSchema)
		.output(LegalTemplateFormSchema),

	deleteUpload: oc
		.route({
			method: "DELETE",
			path: "/legal-templates/uploads/{formId}",
			summary: "Delete an uploaded legal template form",
			tags: ["Legal Templates"],
		})
		.input(DeleteLegalTemplateUploadInputSchema)
		.output(DeleteLegalTemplateUploadResultSchema),

	getUploadAccess: oc
		.route({
			method: "GET",
			path: "/legal-templates/uploads/{uploadId}/access",
			summary: "Get private file access for an uploaded legal template form",
			tags: ["Legal Templates"],
		})
		.input(GetLegalTemplateUploadAccessInputSchema)
		.output(LegalTemplateUploadAccessSchema),

	getDraft: oc
		.route({
			method: "GET",
			path: "/legal-templates/drafts/{templateId}",
			summary: "Get saved draft for a legal template",
			tags: ["Legal Templates"],
		})
		.input(GetDraftInputSchema)
		.output(LegalTemplateDraftSchema.nullable()),

	upsertDraft: oc
		.route({
			method: "PUT",
			path: "/legal-templates/drafts/{templateId}",
			summary: "Save (upsert) draft data for a legal template",
			tags: ["Legal Templates"],
		})
		.input(UpsertDraftInputSchema)
		.output(LegalTemplateDraftSchema),
}
