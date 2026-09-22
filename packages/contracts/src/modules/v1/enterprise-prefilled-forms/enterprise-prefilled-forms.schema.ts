import { z } from "zod"

import {
	EnterpriseApplicationCompanyStepSchema,
	EnterpriseApplicationComplianceStepSchema,
	EnterpriseApplicationDocumentTypeSchema,
	EnterpriseApplicationRepresentativesStepSchema,
	EnterpriseApplicationScopeStepSchema,
	EnterpriseApplicationTrainingStepSchema,
} from "../enterprise-applications/enterprise-applications.schema.js"

const dateLikeSchema = z
	.union([z.date(), z.string()])
	.transform(value => (typeof value === "string" ? new Date(value) : value))

/**
 * Mirrors the backend prepared-form registry. It intentionally includes the
 * permanently locked signatory name so persisted prepared values are typed.
 */
export const EnterprisePreparedFieldKeySchema = z.enum([
	"registeredCorporateName",
	"tradeDbaName",
	"secDtiRegistrationNumber",
	"tin",
	"taxRegistrationType",
	"registeredHeadOfficeAddress",
	"primaryCorporateWebsite",
	"whitelistedEmailDomains",
	"signatoryFullName",
	"signatoryCorporateTitle",
	"signatoryEmail",
	"signatoryPhone",
	"signatoryIdTypeAndNumber",
	"adminFullName",
	"adminCorporateTitle",
	"adminEmail",
	"adminPhone",
	"primaryObjective",
	"estimatedMonthlyVolume",
	"deploymentMethods",
	"inHouseLegalTeamStatus",
	"trainingScheduleOption",
	"standardSlotTuesday",
	"standardSlotThursday",
	"standardSlotSaturday",
	"customSchedule1",
	"customSchedule2",
	"customSchedule3",
	"approximateAttendees",
])

/** Sales cannot opt the verified authorized-signatory identity into editing. */
export const EnterprisePreparedEditableFieldKeySchema = EnterprisePreparedFieldKeySchema.exclude([
	"signatoryFullName",
])

export const EnterprisePreparedEditableFieldKeysSchema = z
	.array(EnterprisePreparedEditableFieldKeySchema)
	.max(EnterprisePreparedEditableFieldKeySchema.options.length)
	.refine(keys => new Set(keys).size === keys.length, "Editable fields must be unique")

/**
 * Draft business values use the existing application field schemas but remain
 * partial until the final customer conversion validates the complete form.
 */
export const PreparedEnterpriseFormValuesSchema = z
	.object({
		...EnterpriseApplicationCompanyStepSchema.shape,
		...EnterpriseApplicationRepresentativesStepSchema.shape,
		...EnterpriseApplicationScopeStepSchema.shape,
		...EnterpriseApplicationTrainingStepSchema.shape,
	})
	.partial()
	.strict()

export const PreparedEnterpriseFormStatusSchema = z.enum(["draft", "sent", "submitted"])
export const PreparedEnterpriseLinkStatusSchema = z.enum([
	"active",
	"revoked",
	"expired",
	"submitted",
])

export const PreparedEnterpriseDocumentAvailabilitySchema = z.object({
	documentType: EnterpriseApplicationComplianceStepSchema.shape.documentStagingIds.keyof(),
	present: z.boolean(),
	fileName: z.string().min(1).max(255).nullable(),
	mimeType: z.string().min(1).max(120).nullable(),
	sizeBytes: z.number().int().nonnegative().nullable(),
})

export const PreparedEnterpriseFormLinkSchema = z.object({
	id: z.string().min(1),
	status: PreparedEnterpriseLinkStatusSchema,
	expiresAt: dateLikeSchema,
	revokedAt: dateLikeSchema.nullable(),
	lastOpenedAt: dateLikeSchema.nullable(),
	submittedAt: dateLikeSchema.nullable(),
	createdAt: dateLikeSchema,
	updatedAt: dateLikeSchema,
	/** Safe tokenless path for management reads; never contains a raw token. */
	customerPath: z.string().min(1).max(500),
})

/** Management-only view for authenticated sales and super-admin oversight. */
export const PreparedEnterpriseFormManagementSchema = z.object({
	id: z.string().min(1),
	salesLeadId: z.number().int().positive().nullable(),
	conversationId: z.string().min(1).nullable(),
	customerUserId: z.string().min(1).nullable(),
	values: PreparedEnterpriseFormValuesSchema,
	editableFieldKeys: EnterprisePreparedEditableFieldKeysSchema,
	status: PreparedEnterpriseFormStatusSchema,
	submittedApplicationId: z.string().min(1).nullable(),
	createdByUserId: z.string().min(1),
	updatedByUserId: z.string().min(1),
	submittedAt: dateLikeSchema.nullable(),
	createdAt: dateLikeSchema,
	updatedAt: dateLikeSchema,
	links: z.array(PreparedEnterpriseFormLinkSchema),
})

export const ListPreparedEnterpriseFormsInputSchema = z.object({
	limit: z.coerce.number().int().min(1).max(50).optional().default(10),
	offset: z.coerce.number().int().min(0).optional().default(0),
})

export const ListPreparedEnterpriseFormsResultSchema = z.object({
	items: z.array(PreparedEnterpriseFormManagementSchema),
	total: z.number().int().nonnegative(),
})

export const SalesLeadPreparedEnterpriseFormInputSchema = z.object({
	salesLeadId: z.coerce.number().int().positive(),
})

export const ConversationPreparedEnterpriseFormInputSchema = z.object({
	conversationId: z.string().min(1).max(120),
})

export const PreparedEnterpriseFormIdSchema = z.object({
	id: z.string().min(1).max(120),
})

export const CreatePreparedEnterpriseFormSchema = z.object({
	salesLeadId: z.coerce.number().int().positive(),
	values: PreparedEnterpriseFormValuesSchema.default({}),
	editableFieldKeys: EnterprisePreparedEditableFieldKeysSchema.default([]),
})

export const CreateConversationPreparedEnterpriseFormSchema = z.object({
	conversationId: z.string().min(1).max(120),
	values: PreparedEnterpriseFormValuesSchema.default({}),
	editableFieldKeys: EnterprisePreparedEditableFieldKeysSchema.default([]),
})

export const CreateStandalonePreparedEnterpriseFormSchema = z.object({
	values: PreparedEnterpriseFormValuesSchema.default({}),
	editableFieldKeys: EnterprisePreparedEditableFieldKeysSchema.default([]),
})

export const UpdatePreparedEnterpriseFormSchema = PreparedEnterpriseFormIdSchema.extend({
	values: PreparedEnterpriseFormValuesSchema.optional(),
	editableFieldKeys: EnterprisePreparedEditableFieldKeysSchema.optional(),
}).refine(
	data => data.values !== undefined || data.editableFieldKeys !== undefined,
	"Provide values or editable field keys"
)

export const CreatePreparedEnterpriseLinkSchema = PreparedEnterpriseFormIdSchema

export const RevokePreparedEnterpriseLinkSchema = PreparedEnterpriseFormIdSchema.extend({
	linkId: z.string().min(1).max(120),
})

/** Returned exactly once when sales creates or replaces a link. */
export const CreatePreparedEnterpriseLinkResultSchema = z.object({
	url: z.string().url().max(2_000),
	link: PreparedEnterpriseFormLinkSchema,
})

export const RevokePreparedEnterpriseLinkResultSchema = z.object({
	ok: z.literal(true),
	link: PreparedEnterpriseFormLinkSchema,
})

export const PublicPreparedEnterpriseTokenSchema = z.string().min(8).max(200)

export const PublicPreparedEnterpriseTokenInputSchema = z.object({
	token: PublicPreparedEnterpriseTokenSchema,
})

/**
 * Sanitized anonymous response: it exposes only the customer form policy and
 * safe document-presence information—never a token hash, actors, lead data,
 * document content, or staging identifiers.
 */
export const PublicPreparedEnterpriseFormResolveSchema = z
	.object({
		status: z.literal("active"),
		values: PreparedEnterpriseFormValuesSchema,
		editableFieldKeys: EnterprisePreparedEditableFieldKeysSchema,
		documents: z.array(PreparedEnterpriseDocumentAvailabilitySchema),
	})
	.strict()

export const PublicPreparedEnterpriseFormValuesSchema = PreparedEnterpriseFormValuesSchema.omit({
	signatoryFullName: true,
})
	.extend({
		signatureDataUrl: EnterpriseApplicationComplianceStepSchema.shape.signatureDataUrl,
		acceptedTerms: z.literal(true),
	})
	.strict()

/** The service authoritatively rejects altered locked or non-editable values. */
export const PublicPreparedEnterpriseFormSubmitSchema = z.object({
	token: PublicPreparedEnterpriseTokenSchema,
	formValues: PublicPreparedEnterpriseFormValuesSchema,
})

/**
 * The opaque token is the only form identity accepted from an anonymous
 * uploader. The service resolves it and binds the PDF to the prepared form.
 */
export const PublicPreparedEnterpriseDocumentUploadSchema = z
	.object({
		token: PublicPreparedEnterpriseTokenSchema,
		documentType: EnterpriseApplicationDocumentTypeSchema,
		fileName: z.string().min(1).max(255),
		mimeType: z.literal("application/pdf"),
		sizeBytes: z
			.number()
			.int()
			.min(1)
			.max(8 * 1024 * 1024),
		fileBase64: z.string().min(1).max(11_184_812),
	})
	.strict()

/** Metadata-only anonymous upload result; never returns document content or IDs. */
export const PublicPreparedEnterpriseDocumentUploadResultSchema = z
	.object({
		documentType: EnterpriseApplicationDocumentTypeSchema,
		fileName: z.string().min(1).max(255),
		mimeType: z.literal("application/pdf"),
		sizeBytes: z
			.number()
			.int()
			.min(1)
			.max(8 * 1024 * 1024),
	})
	.strict()

/** Final submission has no pending sales approval state. */
export const PublicPreparedEnterpriseFormSubmitResultSchema = z.object({
	status: z.literal("submitted"),
})

export type EnterprisePreparedFieldKey = z.infer<typeof EnterprisePreparedFieldKeySchema>
export type EnterprisePreparedEditableFieldKey = z.infer<
	typeof EnterprisePreparedEditableFieldKeySchema
>
export type PreparedEnterpriseFormValues = z.infer<typeof PreparedEnterpriseFormValuesSchema>
export type PreparedEnterpriseFormManagement = z.infer<
	typeof PreparedEnterpriseFormManagementSchema
>
export type ListPreparedEnterpriseFormsInput = z.infer<
	typeof ListPreparedEnterpriseFormsInputSchema
>
export type ListPreparedEnterpriseFormsResult = z.infer<
	typeof ListPreparedEnterpriseFormsResultSchema
>
export type PublicPreparedEnterpriseFormResolve = z.infer<
	typeof PublicPreparedEnterpriseFormResolveSchema
>
export type PublicPreparedEnterpriseFormSubmit = z.infer<
	typeof PublicPreparedEnterpriseFormSubmitSchema
>
export type PublicPreparedEnterpriseDocumentUpload = z.infer<
	typeof PublicPreparedEnterpriseDocumentUploadSchema
>
export type PublicPreparedEnterpriseDocumentUploadResult = z.infer<
	typeof PublicPreparedEnterpriseDocumentUploadResultSchema
>
export type PublicPreparedEnterpriseFormSubmitResult = z.infer<
	typeof PublicPreparedEnterpriseFormSubmitResultSchema
>
