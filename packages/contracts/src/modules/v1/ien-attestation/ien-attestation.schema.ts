import { z } from "zod"

export const IenAttestationRoleEnum = z.enum(["enp", "principal", "witness"])
export const SigningModeEnum = z.enum(["live", "pre_signed"])
export const NotarialAttestationActTypeEnum = z.enum([
	"acknowledgment",
	"jurat",
	"oath_affirmation",
	"copy_certification",
	"signature_witnessing",
	"inspection_request",
	"reproduction_request",
])
export const NotarialAttestationSessionModeEnum = z.enum(["remote", "in_person", "hybrid"])
export const AttestationSignerCountEnum = z.enum(["individual", "multiple"])
export const AttestationPrincipalCapacityEnum = z.enum(["individual", "representative"])

export const RecordQuicksignIenAttestationSchema = z.object({
	id: z.coerce.string(),
	role: z.literal("enp"),
	acknowledged: z.literal(true),
	notarizationType: NotarialAttestationActTypeEnum.optional(),
})

export const RecordAppointmentIenAttestationSchema = z.object({
	id: z.coerce.string(),
	documentFileId: z.string().min(1),
	role: z.enum(["principal", "witness", "enp"]),
	acknowledged: z.literal(true),
	acknowledgmentText: z.string().trim().min(1).max(10_000).optional(),
	signerCount: AttestationSignerCountEnum.default("individual"),
	principalCapacity: AttestationPrincipalCapacityEnum.default("individual"),
})

export const PreviewAppointmentIenAttestationSchema = z.object({
	id: z.coerce.string(),
	documentFileId: z.string().min(1),
	role: IenAttestationRoleEnum,
	signingMode: SigningModeEnum.default("live"),
	signerCount: AttestationSignerCountEnum.default("individual"),
	principalCapacity: AttestationPrincipalCapacityEnum.default("individual"),
})

export const PreviewAppointmentIenAttestationResponseSchema = z.object({
	content: z.string(),
})

export const ListQuicksignIenAttestationsSchema = z.object({
	id: z.coerce.string(),
})

export const ListAppointmentIenAttestationsSchema = z.object({
	id: z.coerce.string(),
	documentFileId: z.string().min(1),
})

export const ResolveIenSignUrlSchema = z.object({
	id: z.coerce.string(),
	documentFileId: z.string().min(1),
	role: IenAttestationRoleEnum.default("principal"),
})

export const IenAttestationEntrySchema = z.object({
	role: IenAttestationRoleEnum,
	userId: z.string(),
	signerName: z.string(),
	signerEmail: z.string().email(),
	confirmedAt: z.string(),
	acknowledgmentText: z.string(),
})

export const IenPartyAttestationStatusSchema = z.object({
	userId: z.string(),
	role: z.enum(["principal", "witness"]),
	name: z.string(),
	attested: z.boolean(),
})

export const ListIenAttestationsResponseSchema = z.object({
	attestations: z.array(IenAttestationEntrySchema),
	requiredRoles: z.array(IenAttestationRoleEnum),
	attestationRequired: z.boolean(),
	signingMode: SigningModeEnum,
	/** Pre-signed: principals and witnesses who must attest before the ENP can sign. */
	partyAttestations: z.array(IenPartyAttestationStatusSchema).optional(),
	partyAttestationsComplete: z.boolean().optional(),
	/**
	 * Set for the session's assigned ENP: true once they recorded the notarial certification on
	 * any document of this IEN session (one certification per session covers every document).
	 */
	viewerEnpSessionAttested: z.boolean().optional(),
})

export const ResolveIenSignUrlResponseSchema = z.object({
	signDocumentUrl: z.string().url().nullable(),
	attestationRequired: z.boolean(),
	attestationComplete: z.boolean(),
})

export const AttestationTemplateKeySchema = z.object({
	notarizationType: NotarialAttestationActTypeEnum,
	sessionMode: NotarialAttestationSessionModeEnum,
	signingMode: SigningModeEnum,
	role: IenAttestationRoleEnum,
	signerCount: AttestationSignerCountEnum.default("individual"),
	principalCapacity: AttestationPrincipalCapacityEnum.default("individual"),
})

export const ListAttestationTemplatesSchema = z.object({}).optional()

export const AttestationTemplateSchema = AttestationTemplateKeySchema.extend({
	id: z.string().nullable(),
	content: z.string(),
	systemDefaultContent: z.string().nullable(),
	customized: z.boolean(),
	createdAt: z.string().nullable(),
	updatedAt: z.string().nullable(),
})

export const ListAttestationTemplatesResponseSchema = z.object({
	templates: z.array(AttestationTemplateSchema),
})

export const UpsertAttestationTemplateSchema = AttestationTemplateKeySchema.extend({
	content: z.string().trim().min(1).max(10_000),
})

export const ResetAttestationTemplateSchema = AttestationTemplateKeySchema

export const TemplateReadinessSelectedActSchema = AttestationTemplateKeySchema

export const TemplateReadinessInputSchema = z.object({
	appointmentId: z.string().min(1).optional(),
	documentFileId: z.string().min(1).optional(),
	selected: z.array(TemplateReadinessSelectedActSchema).optional(),
})

export const TemplateReadinessMissingSchema = AttestationTemplateKeySchema.extend({
	label: z.string(),
})

export const TemplateReadinessResponseSchema = z.object({
	ready: z.boolean(),
	missing: z.array(TemplateReadinessMissingSchema),
})

export type IenAttestationRole = z.infer<typeof IenAttestationRoleEnum>
export type IenAttestationEntry = z.infer<typeof IenAttestationEntrySchema>
export type IenPartyAttestationStatus = z.infer<typeof IenPartyAttestationStatusSchema>
export type ListIenAttestationsResponse = z.infer<typeof ListIenAttestationsResponseSchema>
export type ResolveIenSignUrlResponse = z.infer<typeof ResolveIenSignUrlResponseSchema>
export type SigningMode = z.infer<typeof SigningModeEnum>
export type AttestationTemplateKey = z.infer<typeof AttestationTemplateKeySchema>
export type AttestationSignerCount = z.infer<typeof AttestationSignerCountEnum>
export type AttestationPrincipalCapacity = z.infer<typeof AttestationPrincipalCapacityEnum>
export type AttestationTemplate = z.infer<typeof AttestationTemplateSchema>
export type PreviewAppointmentIenAttestation = z.infer<
	typeof PreviewAppointmentIenAttestationSchema
>
export type PreviewAppointmentIenAttestationResponse = z.infer<
	typeof PreviewAppointmentIenAttestationResponseSchema
>
export type ListAttestationTemplatesResponse = z.infer<
	typeof ListAttestationTemplatesResponseSchema
>
export type UpsertAttestationTemplate = z.infer<typeof UpsertAttestationTemplateSchema>
export type TemplateReadinessInput = z.infer<typeof TemplateReadinessInputSchema>
export type TemplateReadinessResponse = z.infer<typeof TemplateReadinessResponseSchema>
