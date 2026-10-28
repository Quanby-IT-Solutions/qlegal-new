import { z } from "zod"

import { AppointmentNotarizationTypeEnum } from "../appointments/appointments.schema.js"
import {
	NewBookingSignerAdmissionModeSchema,
	SignerAdmissionModeEnum,
} from "../appointments/signer-admission-mode.js"

export const IntakeFieldTypeSchema = z.enum([
	"text",
	"textarea",
	"date",
	"number",
	"select",
	"phone",
])

export const IntakeFieldPrefillSchema = z.enum([
	"sub_org_name",
	"employee_label",
	"today",
	"client_name",
	"client_email",
])

export const IntakeFieldDefinitionSchema = z.object({
	key: z.string().min(1).max(120),
	label: z.string().min(1).max(200),
	type: IntakeFieldTypeSchema,
	required: z.boolean(),
	placeholder: z.string().max(200).optional(),
	options: z.array(z.string().min(1).max(120)).optional(),
	prefillFrom: IntakeFieldPrefillSchema.optional(),
	section: z.string().max(120).optional(),
	sortOrder: z.number().int().min(0),
})

export const EnterpriseIntakeWorkflowSchema = z.object({
	id: z.string(),
	subOrgId: z.string(),
	legalTemplateFormId: z.string(),
	legalTemplateTitle: z.string(),
	defaultEnpUserId: z.string().nullable(),
	defaultEnpName: z.string().nullable(),
	enpAssignmentStrategy: z.enum(["designated", "round_robin", "open_pool"]),
	fields: z.array(IntakeFieldDefinitionSchema),
	documentTitle: z.string(),
	notarizationType: AppointmentNotarizationTypeEnum,
	enpDocumentTypeIds: z.array(z.string()),
	downstreamKind: z.enum(["document_review", "appointment"]),
	/**
	 * Admit signers one-at-a-time (`queued_1to1`) or in a shared room.
	 * Queued mode is only meaningful for remote and hybrid video sessions.
	 */
	signerAdmissionMode: SignerAdmissionModeEnum.default("shared_room"),
	isActive: z.boolean(),
})

export const UpsertEnterpriseIntakeWorkflowSchema = z.object({
	legalTemplateFormId: z.string().uuid(),
	defaultEnpUserId: z.string().nullable(),
	enpAssignmentStrategy: z.enum(["designated", "round_robin", "open_pool"]).default("designated"),
	fields: z.array(IntakeFieldDefinitionSchema).min(1),
	documentTitle: z.string().min(1).max(255),
	notarizationType: AppointmentNotarizationTypeEnum,
	enpDocumentTypeIds: z.array(z.string()).default([]),
	downstreamKind: z.enum(["document_review", "appointment"]).default("document_review"),
	signerAdmissionMode: NewBookingSignerAdmissionModeSchema.default("shared_room"),
	isActive: z.boolean().default(true),
})

export const EnterpriseIntakeTokenSchema = z.object({
	id: z.string(),
	employeeLabel: z.string(),
	inviteUrl: z.string().url(),
	overrideEnpUserId: z.string().nullable(),
	overrideEnpName: z.string().nullable(),
	revokedAt: z.string().nullable(),
	lastUsedAt: z.string().nullable(),
	useCount: z.number().int(),
	createdAt: z.string(),
})

export const ListEnterpriseIntakeTokensInputSchema = z.object({
	includeRevoked: z.coerce.boolean().optional().default(false),
})

export const ListEnterpriseIntakeTokensResultSchema = z.object({
	items: z.array(EnterpriseIntakeTokenSchema),
})

export const CreateEnterpriseIntakeTokenSchema = z.object({
	employeeLabel: z.string().min(1).max(120),
	overrideEnpUserId: z.string().optional(),
})

export const EnterpriseIntakeTokenIdSchema = z.object({
	id: z.string().min(1),
})

export const RevokeEnterpriseIntakeTokenResultSchema = z.object({
	ok: z.literal(true),
})

export const EnterpriseIntakeEnpOptionSchema = z.object({
	userId: z.string(),
	name: z.string(),
	email: z.string().email(),
})

export const ListEnterpriseIntakeEnpsResultSchema = z.object({
	items: z.array(EnterpriseIntakeEnpOptionSchema),
})

export const ListEnterpriseIntakeEnpTemplatesInputSchema = z.object({
	enpUserId: z.string().min(1),
})

export const EnterpriseIntakeEnpTemplateOptionSchema = z.object({
	id: z.string().uuid(),
	title: z.string(),
	fieldKeys: z.array(z.string()),
})

export const ListEnterpriseIntakeEnpTemplatesResultSchema = z.object({
	items: z.array(EnterpriseIntakeEnpTemplateOptionSchema),
})

export const RegisterEnterpriseIntakeTemplateSchema = z.object({
	enpUserId: z.string().min(1),
	title: z.string().min(1).max(255),
	description: z.string().max(2000).nullable().optional(),
	fileObjectId: z.string().min(1),
	fileName: z.string().min(1).max(255),
	contentType: z.string().min(1).max(120),
	sizeBytes: z.number().int().nonnegative(),
})

export const EnterpriseIntakeSubmissionSchema = z.object({
	id: z.string(),
	employeeLabel: z.string(),
	clientName: z.string(),
	clientEmail: z.string().email(),
	assignedEnpName: z.string().nullable(),
	status: z.enum(["submitted", "document_ready", "assigned", "completed", "failed"]),
	documentReviewRequestId: z.string().nullable(),
	createdAt: z.string(),
})

export const ListEnterpriseIntakeSubmissionsInputSchema = z.object({
	limit: z.coerce.number().int().min(1).max(100).optional().default(50),
	offset: z.coerce.number().int().min(0).optional().default(0),
})

export const ListEnterpriseIntakeSubmissionsResultSchema = z.object({
	items: z.array(EnterpriseIntakeSubmissionSchema),
	total: z.number().int(),
})

export const EnterpriseIntakeTokenParamSchema = z.object({
	token: z.string().min(8).max(200),
})

export const EnterpriseIntakeResolveSchema = z.object({
	token: z.string(),
	orgName: z.string(),
	photoUrl: z.string().nullable(),
	primaryColor: z.string().nullable(),
	employeeLabel: z.string(),
	documentTitle: z.string(),
	fields: z.array(IntakeFieldDefinitionSchema),
	requiresAuth: z.literal(true),
})

export const EnterpriseIntakeSubmitSchema = z.object({
	token: z.string().min(8).max(200),
	formValues: z.record(z.string(), z.unknown()),
})

export const EnterpriseIntakeSubmitResultSchema = z.object({
	submissionId: z.string(),
	orgName: z.string(),
	assignedEnpName: z.string(),
	documentReviewRequestId: z.string(),
	status: z.literal("assigned"),
	nextUrl: z.string(),
})

export type IntakeFieldDefinition = z.infer<typeof IntakeFieldDefinitionSchema>
export type EnterpriseIntakeWorkflow = z.infer<typeof EnterpriseIntakeWorkflowSchema>
export type UpsertEnterpriseIntakeWorkflow = z.infer<typeof UpsertEnterpriseIntakeWorkflowSchema>
export type EnterpriseIntakeToken = z.infer<typeof EnterpriseIntakeTokenSchema>
export type CreateEnterpriseIntakeToken = z.infer<typeof CreateEnterpriseIntakeTokenSchema>
export type EnterpriseIntakeEnpOption = z.infer<typeof EnterpriseIntakeEnpOptionSchema>
export type EnterpriseIntakeEnpTemplateOption = z.infer<
	typeof EnterpriseIntakeEnpTemplateOptionSchema
>
export type EnterpriseIntakeSubmission = z.infer<typeof EnterpriseIntakeSubmissionSchema>
export type EnterpriseIntakeResolve = z.infer<typeof EnterpriseIntakeResolveSchema>
export type EnterpriseIntakeSubmit = z.infer<typeof EnterpriseIntakeSubmitSchema>
export type EnterpriseIntakeSubmitResult = z.infer<typeof EnterpriseIntakeSubmitResultSchema>
export type ListEnterpriseIntakeSubmissionsInput = z.infer<
	typeof ListEnterpriseIntakeSubmissionsInputSchema
>
export type RegisterEnterpriseIntakeTemplate = z.infer<
	typeof RegisterEnterpriseIntakeTemplateSchema
>
