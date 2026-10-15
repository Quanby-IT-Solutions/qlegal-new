import { z } from "zod"

import {
	AppointmentNotarizationTypeEnum,
	AppointmentSessionModeEnum,
} from "../appointments/appointments.schema.js"
import { SigningModeEnum } from "../ien-attestation/ien-attestation.schema.js"
import { QuicksignStatusEnum } from "../shared/enums.js"
import { EXPECTED_SESSION_SIGNER_COUNT_MAX, TimestampFields } from "../shared/schemas.js"

export const DocumentSigningPartyDetailSchema = z.object({
	partyIndex: z.number().int().min(0),
	name: z.string().trim().min(1).max(255),
	signedAt: z.string().trim().nullable(),
	signedLocation: z.string().trim().nullable(),
})

export const DocumentSigningDetailsSchema = z
	.object({
		mode: SigningModeEnum,
		partyStructure: z.enum(["individual", "multiple"]),
		parties: z.array(DocumentSigningPartyDetailSchema).min(1).max(20),
	})
	.superRefine((value, ctx) => {
		if (value.partyStructure === "individual" && value.parties.length !== 1) {
			ctx.addIssue({
				code: "custom",
				path: ["parties"],
				message: "Individual signing requires one party",
			})
		}
		if (value.mode === "pre_signed") {
			value.parties.forEach((party, index) => {
				if (!party.signedAt) {
					ctx.addIssue({
						code: "custom",
						path: ["parties", index, "signedAt"],
						message: "Signing date is required",
					})
				}
				if (!party.signedLocation) {
					ctx.addIssue({
						code: "custom",
						path: ["parties", index, "signedLocation"],
						message: "Signing location is required",
					})
				}
			})
		}
	})

export type DocumentSigningPartyDetail = z.infer<typeof DocumentSigningPartyDetailSchema>
export type DocumentSigningDetails = z.infer<typeof DocumentSigningDetailsSchema>

/** Machine-readable codes returned on `ORPCError` via `data.quicksign.code` for UI recovery (Flow 8). */
export const QuicksignErrorCodeSchema = z.enum([
	"DC_PROJECT_CREATE_FAILED",
	"DC_PROJECT_EXPIRED",
	"DC_SIGNER_FAILED",
	"DC_POPUP_BLOCKED",
	"INVALID_STATE",
	"FILE_NOT_ACCESSIBLE",
	"SIGNER_NOT_REGISTERED",
])

export type QuicksignErrorCode = z.infer<typeof QuicksignErrorCodeSchema>

export const QuicksignSignerRoleEnum = z.enum(["principal", "witness", "notary"])

export const QuicksignSignerInputSchema = z.object({
	firstName: z.string().min(1).max(120),
	lastName: z.string().min(1).max(120),
	email: z.string().email(),
})

export const QuicksignProjectSchema = z.object({
	id: z.string(),
	title: z.string(),
	description: z.string().nullable(),
	ownerId: z.string(),
	ownerName: z.string(),
	status: QuicksignStatusEnum,
	signingMode: SigningModeEnum,
	/** Stored file (`qs_original`); client uses authenticated files API to download. */
	documentFileId: z.string(),
	/** Convenience display URL (may be synthetic when no presign is embedded). */
	documentUrl: z.string(),
	doconchainProjectUuid: z.string().nullable(),
	appointmentId: z.string().nullable(),
	plotCompletedAt: z.string().nullable(),
	principalSigningInviteSentAt: z.string().nullable().optional(),
	signatories: z.array(
		z.object({
			id: z.string(),
			name: z.string(),
			email: z.string().email(),
			role: QuicksignSignerRoleEnum,
			signedAt: z.string().nullable(),
			order: z.number().int(),
		})
	),
	documentTypes: z
		.array(
			z.object({
				id: z.string(),
				name: z.string(),
				pricePhpSnapshot: z.number().int(),
			})
		)
		.default([]),
	expiresAt: z.string().nullable(),
	completedAt: z.string().nullable(),
	/** Present on GET after DocOnChain + meeting signer sync. */
	signingComplete: z.boolean().optional(),
	/** Present when a notarial registry act exists for the linked appointment. */
	registrySynced: z.boolean().optional(),
	/** Registry act id when `registrySynced` — use for notarized PDF View/Download (same as Notarial Book). */
	registryActId: z.string().nullable().optional(),
	/** Present on GET after all signatures complete — sealed DocOnChain PDF is fetchable. */
	notarizedPdfReady: z.boolean().optional(),
	/** Password for opening the sealed notarized PDF (DocOnChain `document_password`). */
	documentPassword: z.string().nullable().optional(),
	...TimestampFields,
})

export const CreateQuicksignProjectSchema = z.object({
	title: z.string().min(1).max(255),
	description: z.string().max(5000).optional(),
	documentFileId: z.string().min(1),
	signer: QuicksignSignerInputSchema.optional(),
	/** Optional witnesses (IEN acts that require witness attestation). Registered before signing. */
	witnesses: z.array(QuicksignSignerInputSchema).max(2).optional(),
	enpDocumentTypeIds: z.array(z.string().min(1)).min(1).max(10).optional(),
	signingMode: SigningModeEnum.default("live").optional(),
	documentSigningDetails: DocumentSigningDetailsSchema.optional(),
	purposeOfNotarization: z.string().trim().min(1).max(255).optional(),
	documentType: z.string().trim().min(1).max(255).optional(),
	scheduledNotarizationAt: z.string().datetime().optional(),
	/** Password for the completed signed PDF (DocOnChain `document_password`). */
	documentPassword: z.string().min(1).max(128).optional(),
})

export const QuicksignIdSchema = z.object({
	id: z.coerce.string(),
})

export const SetQuicksignSigningModeSchema = z.object({
	id: z.coerce.string(),
	signingMode: SigningModeEnum,
})

export const QuicksignAddSignerSchema = z.object({
	id: z.coerce.string(),
	firstName: z.string().min(1).max(120),
	lastName: z.string().min(1).max(120),
	email: z.string().email(),
	role: QuicksignSignerRoleEnum.default("witness"),
	order: z.number().int().min(1).optional(),
})

export const QuicksignSetQuoteSignersSchema = z.object({
	id: z.coerce.string(),
	/** Extra client slots beyond the review principal (quote `principalCount - 1`). */
	additionalPrincipals: z
		.array(QuicksignSignerInputSchema)
		.max(EXPECTED_SESSION_SIGNER_COUNT_MAX)
		.default([]),
	/** Extra ENP slots beyond the session notary (quote `enpCount - 1`). */
	additionalEnps: z
		.array(QuicksignSignerInputSchema)
		.max(EXPECTED_SESSION_SIGNER_COUNT_MAX)
		.default([]),
	witnesses: z.array(QuicksignSignerInputSchema).max(EXPECTED_SESSION_SIGNER_COUNT_MAX),
})

/** @deprecated Prefer `QuicksignSetQuoteSignersSchema` — same shape with optional party arrays. */
export const QuicksignSetWitnessesSchema = QuicksignSetQuoteSignersSchema

export const QuicksignFinalizeSchema = z.object({
	id: z.coerce.string(),
	/** When omitted, the primary QuickSign signer email must match a registered client account. */
	clientUserId: z.string().min(1).optional(),
	/** ISO datetime; defaults to now when omitted. */
	scheduledAt: z.string().optional(),
	durationMinutes: z
		.number()
		.int()
		.positive()
		.max(24 * 60)
		.default(60),
	title: z.string().min(1).max(255).optional(),
	notarizationType: AppointmentNotarizationTypeEnum.default("acknowledgment"),
	sessionMode: AppointmentSessionModeEnum.default("hybrid"),
	notes: z.string().max(1000).optional(),
	/** ENP opt-in for REN room recording when finalizing a remote/hybrid meeting. */
	enpRecordingRequested: z.boolean().default(false).optional(),
	/** For live in-person IEN, create/link the appointment before sending the first signing link. */
	prepareOnly: z.boolean().optional().default(false),
})

export const QuicksignSignerStatusSchema = z.object({
	email: z.string().email(),
	name: z.string(),
	hasSigned: z.boolean(),
	signedAt: z.string().nullable(),
	/** Present for IEN in-person sessions after finalize. */
	signDocumentUrl: z.string().url().optional(),
})

export const QuicksignPrincipalSignerStatusSchema = QuicksignSignerStatusSchema

export const QuicksignPlotLinkResponseSchema = z.object({
	plotLink: z.string().url(),
	projectUuid: z.string(),
})

export const QuicksignPlotCompleteResponseSchema = z.object({
	ok: z.literal(true),
	plotCompletedAt: z.string(),
})

export const QuicksignApplyPresignedSealResponseSchema = z.object({
	project: QuicksignProjectSchema,
	/** DocOnChain viewer session for the ENP to apply notarial seal and certificate. */
	viewerUrl: z.string().url(),
})

export const QuicksignFinalizeResponseSchema = z.object({
	appointmentId: z.string(),
	quicksignProjectId: z.string(),
	doconchainProjectUuid: z.string().nullable(),
	/** Lobby URL for the signer (and ENP) to join the hybrid session. */
	clientJoinUrl: z.string().url(),
	enpJoinUrl: z.string().url(),
	/** Principal/client signing URL (invite email). Same as `clientSignDocumentUrl`. */
	signDocumentUrl: z.string().url(),
	clientSignDocumentUrl: z.string().url(),
	/** ENP/notary signing URL — must not be shared with the principal. */
	enpSignDocumentUrl: z.string().url(),
	principalSignerStatus: QuicksignPrincipalSignerStatusSchema,
	witnessSignerStatuses: z.array(QuicksignSignerStatusSchema).default([]),
	documentFileId: z.string(),
	signingLinksSent: z.boolean().optional(),
	signingComplete: z.boolean(),
	registrySynced: z.boolean(),
})

export type QuicksignProject = z.infer<typeof QuicksignProjectSchema>
export type CreateQuicksignProject = z.infer<typeof CreateQuicksignProjectSchema>
export type SetQuicksignSigningMode = z.infer<typeof SetQuicksignSigningModeSchema>
export type QuicksignAddSigner = z.infer<typeof QuicksignAddSignerSchema>
export type QuicksignFinalize = z.infer<typeof QuicksignFinalizeSchema>
export type QuicksignFinalizeResponse = z.infer<typeof QuicksignFinalizeResponseSchema>
