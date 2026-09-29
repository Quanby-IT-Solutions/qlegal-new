import { z } from "zod"

export const IenAttestationRoleEnum = z.enum(["enp", "principal", "witness"])
export const SigningModeEnum = z.enum(["live", "pre_signed"])
export const NotarialAttestationActTypeEnum = z.enum([
	"acknowledgment",
	"jurat",
	"oath_affirmation",
	"copy_certification",
	"signature_witnessing",
])
export const NotarialAttestationSessionModeEnum = z.enum(["remote", "in_person", "hybrid"])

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
	/**
	 * The capacity the **calling user** would acknowledge in, or null when they owe no
	 * attestation on this document. `recordIenAttestation` validates the `role` it is sent
	 * against exactly this value and answers FORBIDDEN on a mismatch, so a client that
	 * guesses `principal` sends a witness into a refusal it cannot act on.
	 */
	viewerRole: IenAttestationRoleEnum.nullable().optional(),
	/**
	 * The sentence that will actually be filed if the caller acknowledges now — resolved
	 * by the same path the recorder uses (an ENP's custom template first, the system
	 * default otherwise), or the snapshot already recorded when they have acknowledged.
	 *
	 * **The point is that display and record cannot diverge.** The text is resolved
	 * server-side at the moment of recording, so a client rendering its own copy of the
	 * default files whatever the ENP configured while showing the signer something else.
	 * Null when no text is configured for the role, which `recordIenAttestation` refuses.
	 */
	viewerAcknowledgmentText: z.string().nullable().optional(),
	/** Whether the calling user has already acknowledged in [viewerRole]. */
	viewerAcknowledged: z.boolean().optional(),
	/** Pre-signed: principals and witnesses who must attest before the ENP can sign. */
	partyAttestations: z.array(IenPartyAttestationStatusSchema).optional(),
	partyAttestationsComplete: z.boolean().optional(),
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
export type AttestationTemplate = z.infer<typeof AttestationTemplateSchema>
export type ListAttestationTemplatesResponse = z.infer<
	typeof ListAttestationTemplatesResponseSchema
>
export type UpsertAttestationTemplate = z.infer<typeof UpsertAttestationTemplateSchema>
export type TemplateReadinessInput = z.infer<typeof TemplateReadinessInputSchema>
export type TemplateReadinessResponse = z.infer<typeof TemplateReadinessResponseSchema>
