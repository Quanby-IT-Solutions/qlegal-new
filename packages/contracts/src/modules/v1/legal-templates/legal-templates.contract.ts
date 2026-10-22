import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	CreateCustomLegalTemplateFormInputSchema,
	CreateLegalTemplateSavedDocumentInputSchema,
	DeleteLegalTemplateSavedDocumentResultSchema,
	DeleteLegalTemplateUploadInputSchema,
	DeleteLegalTemplateUploadResultSchema,
	GetDraftInputSchema,
	GetLegalTemplateUploadAccessInputSchema,
	LegalTemplateDraftByFormIdSchema,
	LegalTemplateDraftSchema,
	LegalTemplateFieldSchema,
	LegalTemplateFieldsUpsertRequestSchema,
	LegalTemplateFormDraftSchema,
	LegalTemplateFormPreviewSchema,
	LegalTemplateFormSchema,
	LegalTemplateSavedDocumentIdInputSchema,
	LegalTemplateSavedDocumentSchema,
	LegalTemplateUploadAccessSchema,
	LegalTemplateUpsertFormDraftSchema,
	LegalTemplateValidateUploadRequestSchema,
	LegalTemplateValidateUploadResponseSchema,
	ListLegalTemplateFormsInputSchema,
	RegisterLegalTemplateUploadInputSchema,
	UpdateLegalTemplateSavedDocumentInputSchema,
	UpsertDraftInputSchema,
} from "./legal-templates.schema.js"
import {
	CreateBlankPersonalTemplateInputSchema,
	CreatePersonalTemplateInputSchema,
	DeletePersonalTemplateResultSchema,
	PersonalTemplateIdInputSchema,
	PersonalTemplateSchema,
	PersonalTemplateSummarySchema,
	UpdatePersonalTemplateInputSchema,
} from "./personal-templates.schema.js"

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

	listFields: oc
		.route({
			method: "GET",
			path: "/legal-templates/forms/{formId}/fields",
			summary: "List legal template fields",
			tags: ["Legal Templates"],
		})
		.input(LegalTemplateDraftByFormIdSchema)
		.output(z.array(LegalTemplateFieldSchema)),

	upsertFields: oc
		.route({
			method: "PUT",
			path: "/legal-templates/forms/{formId}/fields",
			summary: "Update legal template fields",
			tags: ["Legal Templates"],
		})
		.input(LegalTemplateFieldsUpsertRequestSchema)
		.output(z.array(LegalTemplateFieldSchema)),

	validateUpload: oc
		.route({
			method: "POST",
			path: "/legal-templates/uploads/{uploadId}/validate",
			summary: "Validate a legal template upload",
			tags: ["Legal Templates"],
		})
		.input(LegalTemplateValidateUploadRequestSchema)
		.output(LegalTemplateValidateUploadResponseSchema),

	getFormDraft: oc
		.route({
			method: "GET",
			path: "/legal-templates/forms/{formId}/draft",
			summary: "Get custom legal form draft",
			tags: ["Legal Templates"],
		})
		.input(LegalTemplateDraftByFormIdSchema)
		.output(LegalTemplateFormDraftSchema),

	getFormPreview: oc
		.route({
			method: "GET",
			path: "/legal-templates/forms/{formId}/preview",
			summary: "Get custom legal form preview text",
			tags: ["Legal Templates"],
		})
		.input(LegalTemplateDraftByFormIdSchema)
		.output(LegalTemplateFormPreviewSchema),

	upsertFormDraft: oc
		.route({
			method: "PUT",
			path: "/legal-templates/forms/{formId}/draft",
			summary: "Save custom legal form draft",
			tags: ["Legal Templates"],
		})
		.input(LegalTemplateUpsertFormDraftSchema)
		.output(LegalTemplateFormDraftSchema),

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

	listSavedDocuments: oc
		.route({
			method: "GET",
			path: "/legal-templates/saved-documents",
			summary: "List the user's saved legal documents, most recently updated first",
			tags: ["Legal Templates"],
		})
		.output(LegalTemplateSavedDocumentSchema.array()),

	createSavedDocument: oc
		.route({
			method: "POST",
			path: "/legal-templates/saved-documents",
			summary: "Save a filled-in legal template under a title",
			tags: ["Legal Templates"],
		})
		.input(CreateLegalTemplateSavedDocumentInputSchema)
		.output(LegalTemplateSavedDocumentSchema),

	updateSavedDocument: oc
		.route({
			method: "PATCH",
			path: "/legal-templates/saved-documents/{id}",
			summary: "Rename a saved legal document or replace its contents",
			tags: ["Legal Templates"],
		})
		.input(UpdateLegalTemplateSavedDocumentInputSchema)
		.output(LegalTemplateSavedDocumentSchema),

	deleteSavedDocument: oc
		.route({
			method: "DELETE",
			path: "/legal-templates/saved-documents/{id}",
			summary: "Delete a saved legal document",
			tags: ["Legal Templates"],
		})
		.input(LegalTemplateSavedDocumentIdInputSchema)
		.output(DeleteLegalTemplateSavedDocumentResultSchema),

	listPersonalTemplates: oc
		.route({
			method: "GET",
			path: "/legal-templates/personal",
			summary: "List the ENP's personal templates, most recently updated first",
			tags: ["Legal Templates"],
		})
		.output(PersonalTemplateSummarySchema.array()),

	getPersonalTemplate: oc
		.route({
			method: "GET",
			path: "/legal-templates/personal/{id}",
			summary: "Get a personal template with its document",
			tags: ["Legal Templates"],
		})
		.input(PersonalTemplateIdInputSchema)
		.output(PersonalTemplateSchema),

	createPersonalTemplate: oc
		.route({
			method: "POST",
			path: "/legal-templates/personal",
			summary: "Create a personal template from an uploaded DOCX",
			tags: ["Legal Templates"],
		})
		.input(CreatePersonalTemplateInputSchema)
		.output(PersonalTemplateSchema),

	createBlankPersonalTemplate: oc
		.route({
			method: "POST",
			path: "/legal-templates/personal/blank",
			summary: "Create an empty personal template to write from scratch",
			tags: ["Legal Templates"],
		})
		.input(CreateBlankPersonalTemplateInputSchema)
		.output(PersonalTemplateSchema),

	updatePersonalTemplate: oc
		.route({
			method: "PATCH",
			path: "/legal-templates/personal/{id}",
			summary: "Rename a personal template or replace its document",
			tags: ["Legal Templates"],
		})
		.input(UpdatePersonalTemplateInputSchema)
		.output(PersonalTemplateSchema),

	deletePersonalTemplate: oc
		.route({
			method: "DELETE",
			path: "/legal-templates/personal/{id}",
			summary: "Delete a personal template",
			tags: ["Legal Templates"],
		})
		.input(PersonalTemplateIdInputSchema)
		.output(DeletePersonalTemplateResultSchema),
}
