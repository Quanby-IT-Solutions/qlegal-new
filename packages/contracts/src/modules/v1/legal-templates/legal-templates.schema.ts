import { z } from "zod"

import { BoundedJsonRecordSchema } from "../shared/schemas.js"

export const TemplateIdSchema = z.enum([
	"affidavit-of-loss",
	"affidavit-of-discrepancy",
	"sworn-affidavit-name-discrepancy",
	"judicial-affidavit",
	"affidavit-of-undertaking",
	"affidavit-of-undertaking-with-minor",
	"affidavit-of-undertaking-psa-birth-marriage-certificate",
	"omnibus-sworn-statement",
	"copy-certification",
	"copy-request-verification",
	"verification-and-certification-against-forum-shopping",
	"petition-for-voluntary-confinement-treatment",
	"gsis-board-of-trustees-petition",
	"sworn-statement-assets-liabilities-net-worth",
	"affidavit-of-desistance",
	"deed-of-absolute-sale",
	"deed-of-absolute-sale-land",
	"deed-of-absolute-sale-motor-vehicle",
	"special-power-of-attorney",
	"deed-of-donation",
	"contract-of-lease",
	"real-estate-mortgage",
	"contract-of-services",
])

export const BuiltInTemplateIdSchema = TemplateIdSchema

export type TemplateId = z.infer<typeof TemplateIdSchema>
export type BuiltInTemplateId = z.infer<typeof BuiltInTemplateIdSchema>

/** Built-in templates shown to basic / non-firm clients and ENPs: deeds + Copy Request. */
export const BASIC_DEFAULT_TEMPLATE_IDS = [
	"deed-of-absolute-sale",
	"deed-of-absolute-sale-land",
	"deed-of-absolute-sale-motor-vehicle",
	"copy-request-verification",
] as const satisfies readonly TemplateId[]

/**
 * Built-in templates shown to firm / sub-org clients and ENPs. The other built-in editors are
 * kept in the codebase but hidden for now; add an id here to show one again.
 */
export const FIRM_DEFAULT_TEMPLATE_IDS = [
	"deed-of-absolute-sale",
	"deed-of-absolute-sale-land",
	"deed-of-absolute-sale-motor-vehicle",
	"copy-request-verification",
] as const satisfies readonly TemplateId[]

export const BASIC_DEFAULT_TEMPLATE_LIMIT = BASIC_DEFAULT_TEMPLATE_IDS.length
export const FIRM_DEFAULT_TEMPLATE_LIMIT = FIRM_DEFAULT_TEMPLATE_IDS.length

export function defaultTemplateLimit(isFirmAccount: boolean): number {
	return isFirmAccount ? FIRM_DEFAULT_TEMPLATE_LIMIT : BASIC_DEFAULT_TEMPLATE_LIMIT
}

export function allowedDefaultTemplateIds(isFirmAccount: boolean): readonly TemplateId[] {
	return isFirmAccount ? FIRM_DEFAULT_TEMPLATE_IDS : BASIC_DEFAULT_TEMPLATE_IDS
}

export function isAllowedDefaultTemplateId(
	templateId: TemplateId,
	isFirmAccount: boolean
): boolean {
	return (allowedDefaultTemplateIds(isFirmAccount) as readonly string[]).includes(templateId)
}

export const LegalTemplateFormSourceSchema = z.enum(["default", "enp_upload", "custom"])

export type LegalTemplateFormSource = z.infer<typeof LegalTemplateFormSourceSchema>

export const DateLikeSchema = z.string().datetime()

export type DateLike = z.infer<typeof DateLikeSchema>

export const LegalTemplateFieldTypeSchema = z.enum([
	"text",
	"textarea",
	"date",
	"number",
	"checkbox",
	"select",
])

export const LegalTemplateFieldInputModeSchema = z.enum(["default", "middle_name", "phone_number"])

export const LEGAL_TEMPLATE_FIELD_LIMIT = 200

export type LegalTemplateFieldType = z.infer<typeof LegalTemplateFieldTypeSchema>
export type LegalTemplateFieldInputMode = z.infer<typeof LegalTemplateFieldInputModeSchema>

export const LegalTemplateExportFormatSchema = z.enum(["docx", "pdf"])

export type LegalTemplateExportFormat = z.infer<typeof LegalTemplateExportFormatSchema>

export const LEGAL_TEMPLATE_TITLE_MAX_LENGTH = 160
export const LEGAL_TEMPLATE_DESCRIPTION_MAX_LENGTH = 2000
export const LEGAL_TEMPLATE_FILE_NAME_MAX_LENGTH = 255
export const LEGAL_TEMPLATE_CONTENT_TYPE_MAX_LENGTH = 120

export const LegalTemplateFormatSchema = z.enum(["docx", "pdf", "unknown"])

export type LegalTemplateFormat = z.infer<typeof LegalTemplateFormatSchema>

export const LegalTemplateValidationStatusSchema = z.enum(["pending", "valid", "invalid"])

export type LegalTemplateValidationStatus = z.infer<typeof LegalTemplateValidationStatusSchema>

export const LegalTemplatePlaceholderKeySchema = z
	.string()
	.min(1)
	.max(80)
	.regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, "Use letters, numbers, and underscores; start with a letter")

export type LegalTemplatePlaceholderKey = z.infer<typeof LegalTemplatePlaceholderKeySchema>

export const LegalTemplateFormUploadSchema = z.object({
	id: z.string().min(1),
	templateFormat: LegalTemplateFormatSchema,
	validationStatus: LegalTemplateValidationStatusSchema,
	detectedPlaceholderKeys: z.array(LegalTemplatePlaceholderKeySchema),
})

export type LegalTemplateFormUpload = z.infer<typeof LegalTemplateFormUploadSchema>

export const LegalTemplateFormSchema = z.object({
	id: z.string().min(1),
	templateId: BuiltInTemplateIdSchema.optional(),
	source: LegalTemplateFormSourceSchema,
	title: z.string().min(1).max(LEGAL_TEMPLATE_TITLE_MAX_LENGTH),
	description: z.string().max(LEGAL_TEMPLATE_DESCRIPTION_MAX_LENGTH).nullable().optional(),
	fileObjectId: z.string().min(1).optional(),
	fileName: z.string().min(1).max(LEGAL_TEMPLATE_FILE_NAME_MAX_LENGTH),
	contentType: z.string().min(1).max(LEGAL_TEMPLATE_CONTENT_TYPE_MAX_LENGTH),
	sizeBytes: z.number().int().nonnegative(),
	upload: LegalTemplateFormUploadSchema.optional(),
	uploadedByUserId: z.string().nullable(),
	createdAt: DateLikeSchema,
	updatedAt: DateLikeSchema,
})

export type LegalTemplateForm = z.infer<typeof LegalTemplateFormSchema>

export const ListLegalTemplateFormsInputSchema = z.object({
	templateId: BuiltInTemplateIdSchema.optional(),
	source: LegalTemplateFormSourceSchema.optional(),
})

export type ListLegalTemplateFormsInput = z.infer<typeof ListLegalTemplateFormsInputSchema>

export const CreateCustomLegalTemplateFormInputSchema = z.object({
	title: z.string().min(1).max(LEGAL_TEMPLATE_TITLE_MAX_LENGTH),
	description: z.string().max(LEGAL_TEMPLATE_DESCRIPTION_MAX_LENGTH).nullable().optional(),
	fileObjectId: z.string().min(1),
	fileName: z.string().min(1).max(LEGAL_TEMPLATE_FILE_NAME_MAX_LENGTH),
	contentType: z.string().min(1).max(LEGAL_TEMPLATE_CONTENT_TYPE_MAX_LENGTH),
	sizeBytes: z.number().int().nonnegative(),
})

export type CreateCustomLegalTemplateFormInput = z.infer<
	typeof CreateCustomLegalTemplateFormInputSchema
>

export const RegisterLegalTemplateUploadInputSchema = z.object({
	templateId: BuiltInTemplateIdSchema,
	title: z.string().min(1).max(LEGAL_TEMPLATE_TITLE_MAX_LENGTH).optional(),
	description: z.string().max(LEGAL_TEMPLATE_DESCRIPTION_MAX_LENGTH).nullable().optional(),
	fileObjectId: z.string().min(1),
	fileName: z.string().min(1).max(LEGAL_TEMPLATE_FILE_NAME_MAX_LENGTH),
	contentType: z.string().min(1).max(LEGAL_TEMPLATE_CONTENT_TYPE_MAX_LENGTH),
	sizeBytes: z.number().int().nonnegative(),
	activateAfterValidation: z.boolean().optional(),
})

export type RegisterLegalTemplateUploadInput = z.infer<
	typeof RegisterLegalTemplateUploadInputSchema
>

export const DeleteLegalTemplateUploadInputSchema = z.object({
	formId: z.string().min(1),
})

export type DeleteLegalTemplateUploadInput = z.infer<typeof DeleteLegalTemplateUploadInputSchema>

export const DeleteLegalTemplateUploadResultSchema = z.object({
	success: z.boolean(),
	formId: z.string().min(1),
})

export type DeleteLegalTemplateUploadResult = z.infer<typeof DeleteLegalTemplateUploadResultSchema>

export const GetLegalTemplateUploadAccessInputSchema = z.object({
	uploadId: z.string().min(1),
})

export type GetLegalTemplateUploadAccessInput = z.infer<
	typeof GetLegalTemplateUploadAccessInputSchema
>

export const LegalTemplateUploadAccessSchema = z.object({
	uploadId: z.string().min(1),
	formId: z.string().min(1),
	fileObjectId: z.string().min(1),
	accessUrl: z.url(),
	expiresAt: z.string().datetime(),
})

export type LegalTemplateUploadAccess = z.infer<typeof LegalTemplateUploadAccessSchema>

export const LegalTemplateFieldSchema = z.object({
	id: z.uuid(),
	formId: z.uuid(),
	key: LegalTemplatePlaceholderKeySchema,
	label: z.string().min(1).max(120),
	type: LegalTemplateFieldTypeSchema,
	required: z.boolean(),
	options: z.array(z.string().min(1).max(120)).max(50),
	defaultValue: z.string().nullable(),
	helpText: z.string().max(240).nullable(),
	inputMode: LegalTemplateFieldInputModeSchema.nullable(),
	sortOrder: z.number().int().min(0),
	createdAt: DateLikeSchema,
	updatedAt: DateLikeSchema,
})

export type LegalTemplateField = z.infer<typeof LegalTemplateFieldSchema>

export const LegalTemplateFieldUpsertSchema = LegalTemplateFieldSchema.pick({
	key: true,
	label: true,
	type: true,
	required: true,
	options: true,
	defaultValue: true,
	helpText: true,
	sortOrder: true,
}).extend({
	inputMode: LegalTemplateFieldInputModeSchema.nullable().optional(),
})

export type LegalTemplateFieldUpsert = z.infer<typeof LegalTemplateFieldUpsertSchema>

export const LegalTemplateFieldsUpsertRequestSchema = z.object({
	formId: z.uuid(),
	fields: z.array(LegalTemplateFieldUpsertSchema).max(LEGAL_TEMPLATE_FIELD_LIMIT),
})

export type LegalTemplateFieldsUpsertRequest = z.infer<
	typeof LegalTemplateFieldsUpsertRequestSchema
>

export const LegalTemplateDraftByFormIdSchema = z.object({ formId: z.uuid() })

export type LegalTemplateDraftByFormId = z.infer<typeof LegalTemplateDraftByFormIdSchema>

export const LegalTemplateFormDraftSchema = z.object({
	formId: z.uuid(),
	draftData: BoundedJsonRecordSchema,
	updatedAt: DateLikeSchema.nullable(),
})

export type LegalTemplateFormDraft = z.infer<typeof LegalTemplateFormDraftSchema>

export const LegalTemplateFormPreviewSchema = z.object({
	formId: z.uuid(),
	templateText: z.string(),
})

export type LegalTemplateFormPreview = z.infer<typeof LegalTemplateFormPreviewSchema>

export const LegalTemplateUpsertFormDraftSchema = z.object({
	formId: z.uuid(),
	draftData: BoundedJsonRecordSchema,
})

export type LegalTemplateUpsertFormDraft = z.infer<typeof LegalTemplateUpsertFormDraftSchema>

export const LegalTemplateRenderRequestSchema = z.object({
	formId: z.uuid(),
	format: LegalTemplateExportFormatSchema,
	values: BoundedJsonRecordSchema,
})

export type LegalTemplateRenderRequest = z.infer<typeof LegalTemplateRenderRequestSchema>

export const LegalTemplateValidateUploadRequestSchema = z.object({ uploadId: z.uuid() })

export type LegalTemplateValidateUploadRequest = z.infer<
	typeof LegalTemplateValidateUploadRequestSchema
>

export const LegalTemplateValidateUploadResponseSchema = z
	.object({
		uploadId: z.uuid(),
		templateFormat: LegalTemplateFormatSchema,
		validationStatus: LegalTemplateValidationStatusSchema,
		detectedPlaceholderKeys: z.array(LegalTemplatePlaceholderKeySchema),
		errors: z.array(z.string()),
	})
	.superRefine((response, ctx) => {
		if (
			response.templateFormat !== "docx" &&
			(response.validationStatus === "valid" || response.detectedPlaceholderKeys.length > 0)
		) {
			ctx.addIssue({
				code: "custom",
				message: "Only DOCX templates can be validated as fillable templates",
				path: ["templateFormat"],
			})
		}
	})

export type LegalTemplateValidateUploadResponse = z.infer<
	typeof LegalTemplateValidateUploadResponseSchema
>

export const LegalTemplateDraftSchema = z.object({
	id: z.string(),
	userId: z.string(),
	templateId: TemplateIdSchema,
	data: BoundedJsonRecordSchema,
	updatedAt: z.string().datetime(),
	createdAt: z.string().datetime(),
})

export type LegalTemplateDraft = z.infer<typeof LegalTemplateDraftSchema>

export const GetDraftInputSchema = z.object({
	templateId: TemplateIdSchema,
})

export const UpsertDraftInputSchema = z.object({
	templateId: TemplateIdSchema,
	data: BoundedJsonRecordSchema,
})

export const LEGAL_TEMPLATE_SAVED_DOCUMENT_TITLE_MAX = 160

/** How many filled-in templates one user can keep in My Saved Documents. */
export const LEGAL_TEMPLATE_SAVED_DOCUMENT_LIMIT = 5

const SavedDocumentTitleSchema = z
	.string()
	.trim()
	.min(1)
	.max(LEGAL_TEMPLATE_SAVED_DOCUMENT_TITLE_MAX)

/** A filled-in built-in template saved under the user's own title. */
export const LegalTemplateSavedDocumentSchema = z.object({
	id: z.string(),
	templateId: TemplateIdSchema,
	title: z.string(),
	data: BoundedJsonRecordSchema,
	createdAt: z.string().datetime(),
	updatedAt: z.string().datetime(),
})

export type LegalTemplateSavedDocument = z.infer<typeof LegalTemplateSavedDocumentSchema>

export const CreateLegalTemplateSavedDocumentInputSchema = z.object({
	templateId: TemplateIdSchema,
	title: SavedDocumentTitleSchema,
	data: BoundedJsonRecordSchema,
})

export const UpdateLegalTemplateSavedDocumentInputSchema = z
	.object({
		id: z.string().min(1),
		title: SavedDocumentTitleSchema.optional(),
		data: BoundedJsonRecordSchema.optional(),
	})
	.refine(input => input.title !== undefined || input.data !== undefined, {
		message: "Nothing to update",
	})

export const LegalTemplateSavedDocumentIdInputSchema = z.object({ id: z.string().min(1) })

export const DeleteLegalTemplateSavedDocumentResultSchema = z.object({ id: z.string() })
