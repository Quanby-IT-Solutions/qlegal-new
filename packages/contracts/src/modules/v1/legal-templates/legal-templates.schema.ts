import { z } from "zod"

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
	"verification-and-certification-against-forum-shopping",
	"petition-for-voluntary-confinement-treatment",
	"gsis-board-of-trustees-petition",
	"sworn-statement-assets-liabilities-net-worth",
	"affidavit-of-desistance",
	"deed-of-absolute-sale",
	"special-power-of-attorney",
	"deed-of-donation",
	"contract-of-lease",
	"real-estate-mortgage",
	"contract-of-services",
])

export const BuiltInTemplateIdSchema = TemplateIdSchema

export type TemplateId = z.infer<typeof TemplateIdSchema>
export type BuiltInTemplateId = z.infer<typeof BuiltInTemplateIdSchema>

export const LegalTemplateFormSourceSchema = z.enum(["default", "enp_upload", "custom"])

export type LegalTemplateFormSource = z.infer<typeof LegalTemplateFormSourceSchema>

export const LegalTemplateFormUploadSchema = z.object({
	id: z.string().min(1),
})

export type LegalTemplateFormUpload = z.infer<typeof LegalTemplateFormUploadSchema>

export const LegalTemplateFormSchema = z.object({
	id: z.string().min(1),
	templateId: BuiltInTemplateIdSchema.optional(),
	source: LegalTemplateFormSourceSchema,
	title: z.string().min(1),
	description: z.string().nullable().optional(),
	fileObjectId: z.string().min(1).optional(),
	fileName: z.string().min(1),
	contentType: z.string().min(1),
	sizeBytes: z.number().int().nonnegative(),
	upload: LegalTemplateFormUploadSchema.optional(),
	uploadedByUserId: z.string().nullable(),
	createdAt: z.string().datetime(),
	updatedAt: z.string().datetime(),
})

export type LegalTemplateForm = z.infer<typeof LegalTemplateFormSchema>

export const ListLegalTemplateFormsInputSchema = z.object({
	templateId: BuiltInTemplateIdSchema.optional(),
	source: LegalTemplateFormSourceSchema.optional(),
})

export type ListLegalTemplateFormsInput = z.infer<typeof ListLegalTemplateFormsInputSchema>

export const CreateCustomLegalTemplateFormInputSchema = z.object({
	title: z.string().min(1),
	description: z.string().nullable().optional(),
	fileObjectId: z.string().min(1),
	fileName: z.string().min(1),
	contentType: z.string().min(1),
	sizeBytes: z.number().int().nonnegative(),
})

export type CreateCustomLegalTemplateFormInput = z.infer<
	typeof CreateCustomLegalTemplateFormInputSchema
>

export const RegisterLegalTemplateUploadInputSchema = z.object({
	templateId: BuiltInTemplateIdSchema,
	title: z.string().min(1).optional(),
	description: z.string().nullable().optional(),
	fileObjectId: z.string().min(1),
	fileName: z.string().min(1),
	contentType: z.string().min(1),
	sizeBytes: z.number().int().nonnegative(),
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

export const LegalTemplateDraftSchema = z.object({
	id: z.string(),
	userId: z.string(),
	templateId: TemplateIdSchema,
	data: z.record(z.string(), z.unknown()),
	updatedAt: z.string().datetime(),
	createdAt: z.string().datetime(),
})

export type LegalTemplateDraft = z.infer<typeof LegalTemplateDraftSchema>

export const GetDraftInputSchema = z.object({
	templateId: TemplateIdSchema,
})

export const UpsertDraftInputSchema = z.object({
	templateId: TemplateIdSchema,
	data: z.record(z.string(), z.unknown()),
})
