import { z } from "zod"

/**
 * T-008 §3.5 / plan §5: the professionals dossier. Explicit allow-list output schemas: never
 * TIN, bank or payment details, HyperVerge references, home address, MFA/KYC flags or auth data.
 */
export const PROFESSIONAL_ROLES = ["enp", "lawyer", "applicant"] as const
export const ProfessionalRoleSchema = z.enum(PROFESSIONAL_ROLES)
export type ProfessionalRole = z.infer<typeof ProfessionalRoleSchema>

export const ProfessionalCertificateStatusSchema = z.enum([
	"none",
	"pending",
	"approved",
	"rejected",
	"revoked",
])
export type ProfessionalCertificateStatus = z.infer<typeof ProfessionalCertificateStatusSchema>

export const ProfessionalScFilterSchema = z.enum(["active", "blocked", "unknown", "never"])
export const ProfessionalValiditySchema = z.enum(["ok", "expiring", "expired", "none"])
export type ProfessionalValidity = z.infer<typeof ProfessionalValiditySchema>

export const PROFESSIONAL_CREDENTIALS = ["Roll", "NPN", "PTR", "IBP", "MCLE", "ULAS"] as const
export const ProfessionalCredentialSchema = z.enum(PROFESSIONAL_CREDENTIALS)

export const ProfessionalNotarizationSchema = z.object({
	available: z.boolean(),
	reason: z
		.enum(["not_enp", "missing_roll", "missing_npn", "commission_expired", "sc_blocked"])
		.nullable(),
})

const AdminProfessionalsQueryBooleanSchema = z
	.union([z.boolean(), z.enum(["true", "false"])])
	.optional()
	.transform(value => value === true || value === "true")

export const AdminListProfessionalsInputSchema = z.object({
	search: z.string().trim().max(120).optional(),
	role: ProfessionalRoleSchema.optional(),
	certificateStatus: ProfessionalCertificateStatusSchema.optional(),
	scStatus: ProfessionalScFilterSchema.optional(),
	expiringSoon: AdminProfessionalsQueryBooleanSchema,
	missingCredential: AdminProfessionalsQueryBooleanSchema,
	/** Public pagination is one-based; the service converts it to a SQL offset. */
	page: z.coerce.number().int().min(1).max(10_000).default(1),
	pageSize: z.coerce.number().int().min(1).max(100).default(25),
})
export type AdminListProfessionalsInput = z.input<typeof AdminListProfessionalsInputSchema>

export const ProfessionalListItemSchema = z.object({
	userId: z.string(),
	displayName: z.string(),
	photoUrl: z.string().nullable(),
	email: z.string(),
	phoneE164: z.string().nullable(),
	role: ProfessionalRoleSchema,
	roleLabel: z.string(),
	certificateStatus: ProfessionalCertificateStatusSchema,
	notarization: ProfessionalNotarizationSchema,
	sc: z.object({ status: z.string().nullable(), syncedAt: z.string().nullable() }),
	commissionValidUntil: z.string().nullable(),
	validity: ProfessionalValiditySchema,
	/** Days until the commission ends (Asia/Manila); null when not on file or expired. */
	daysLeft: z.number().int().nullable(),
	credentials: z.object({
		present: z.number().int(),
		total: z.literal(6),
		missing: z.array(ProfessionalCredentialSchema),
	}),
	subOrgName: z.string().nullable(),
	submittedAt: z.string().nullable(),
	reviewedAt: z.string().nullable(),
})
export type ProfessionalListItem = z.infer<typeof ProfessionalListItemSchema>

export const AdminListProfessionalsResultSchema = z.object({
	items: z.array(ProfessionalListItemSchema),
	total: z.number().int(),
})
export type AdminListProfessionalsResult = z.infer<typeof AdminListProfessionalsResultSchema>

export const PROFESSIONAL_DOCUMENT_SLOTS = [
	"commission_certificate",
	"ibp_card",
	"mcle_card",
	"ptr_receipt",
	"course_certificate",
	"commission_records",
	"application_documents",
] as const
export const ProfessionalDocumentSlotSchema = z.enum(PROFESSIONAL_DOCUMENT_SLOTS)
export type ProfessionalDocumentSlot = z.infer<typeof ProfessionalDocumentSlotSchema>

const DatedNo = z.object({ no: z.string(), date: z.string().nullable() })

export const ProfessionalDossierSchema = z.object({
	identity: z.object({
		userId: z.string(),
		firstName: z.string(),
		middleName: z.string(),
		lastName: z.string(),
		suffix: z.string().nullable(),
		sealDisplayName: z.string().nullable(),
		photoUrl: z.string().nullable(),
		email: z.string(),
		phoneE164: z.string().nullable(),
		subOrgName: z.string().nullable(),
		role: ProfessionalRoleSchema,
		roleLabel: z.string(),
		certificateStatus: ProfessionalCertificateStatusSchema,
		notarization: ProfessionalNotarizationSchema,
		sc: z.object({
			status: z.string().nullable(),
			syncedAt: z.string().nullable(),
			adminOverride: z.boolean(),
		}),
	}),
	credentials: z.object({
		roll: DatedNo.nullable(),
		npn: z
			.object({
				no: z.string(),
				validUntil: z.string().nullable(),
				validity: ProfessionalValiditySchema,
			})
			.nullable(),
		ptr: z
			.object({ no: z.string(), location: z.string().nullable(), date: z.string().nullable() })
			.nullable(),
		ibp: z
			.object({ no: z.string(), date: z.string().nullable(), chapter: z.string().nullable() })
			.nullable(),
		mcle: z
			.object({
				status: z.string().nullable(),
				no: z.string().nullable(),
				period: z.string().nullable(),
				date: z.string().nullable(),
			})
			.nullable(),
		ulas: z
			.object({
				compliance: z.string().nullable(),
				note: z.string().nullable(),
				date: z.string().nullable(),
			})
			.nullable(),
		courseCompletedAt: z.string().nullable(),
		servicesProvided: z.array(z.string()),
	}),
	history: z.array(
		z.object({
			action: z.enum(["submitted", "approved", "rejected", "revoked", "reapproved"]),
			at: z.string(),
			actor: z.discriminatedUnion("kind", [
				z.object({ kind: z.literal("staff"), name: z.string(), roleLabel: z.string() }),
				z.object({ kind: z.literal("professional") }),
				z.object({ kind: z.literal("unknown") }),
			]),
			reason: z.string().nullable(),
		})
	),
	/** False when the oldest known event isn't the submission ("Earlier history wasn't recorded."). */
	historyComplete: z.boolean(),
	documents: z.array(
		z.object({
			slot: ProfessionalDocumentSlotSchema,
			files: z.array(
				z.object({
					index: z.number().int(),
					fileName: z.string(),
					mime: z.string(),
					uploadedAt: z.string(),
					available: z.boolean(),
				})
			),
		})
	),
})
export type ProfessionalDossier = z.infer<typeof ProfessionalDossierSchema>

export const AdminGetProfessionalInputSchema = z.object({ userId: z.string().min(1).max(200) })

export const AdminProfessionalDocumentAccessInputSchema = z.object({
	userId: z.string().min(1).max(200),
	slot: ProfessionalDocumentSlotSchema,
	index: z.number().int().min(0).max(50).default(0),
	disposition: z.enum(["inline", "attachment"]).default("inline"),
})
export type AdminProfessionalDocumentAccessInput = z.input<
	typeof AdminProfessionalDocumentAccessInputSchema
>

export const AdminProfessionalDocumentAccessResultSchema = z.object({
	url: z.string(),
	expiresAt: z.string(),
})
export type AdminProfessionalDocumentAccessResult = z.infer<
	typeof AdminProfessionalDocumentAccessResultSchema
>
