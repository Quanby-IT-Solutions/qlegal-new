import { z } from "zod"

import { AppointmentSessionModeEnum } from "../appointments/appointments.schema.js"
import { SigningModeEnum } from "../ien-attestation/ien-attestation.schema.js"
import { ActTypeEnum, ScStatusEnum } from "../shared/enums.js"
import { TimestampFields } from "../shared/schemas.js"
import { EnbAccessRequestSchema } from "./enb-compliance.schema.js"

export const RegistryCompletionStatusEnum = z.enum(["completed", "incomplete", "void"])

export const RegistryEnbSignerRoleEnum = z.enum(["principal", "witness"])

export const RegistryScEnvironmentEnum = z.enum(["production", "staging", "legacy", "stub"])

export const RegistryEnbSignatureSchema = z.object({
	signerName: z.string(),
	signerRole: RegistryEnbSignerRoleEnum.default("principal"),
	signedAt: z.string(),
	signatureAcknowledgment: z.string().nullable(),
	signatureImageData: z.string().nullable(),
})

export const RegistryIenAttestationSchema = z.object({
	role: z.enum(["enp", "principal", "witness"]),
	signerName: z.string(),
	signerEmail: z.string().email(),
	confirmedAt: z.string(),
	acknowledgmentText: z.string(),
})

export const RegistryPartyIdentityEvidenceSchema = z.object({
	name: z.string(),
	role: RegistryEnbSignerRoleEnum,
	governmentIdType: z.string(),
	/**
	 * ID number HyperVerge captured for the same identity check (`ocr_json`). Omitted when none was
	 * captured or on responses written before this field existed. Never log it.
	 */
	governmentIdNumber: z.string().nullable().optional(),
})

/** Principal or witness home address. Never the notary's office address. */
export const RegistryActPartyAddressSchema = z.object({
	homeStreet: z.string(),
	barangay: z.string(),
	cityProvince: z.string(),
})

export const RegistryActSchema = z.object({
	id: z.string(),
	enpId: z.string(),
	actNumber: z.string(),
	/** Canonical SC-format entry number (doc-page-month-year). */
	entryNumber: z.string().nullable(),
	completionStatus: RegistryCompletionStatusEnum,
	incompleteReason: z.string().nullable(),
	incompleteCircumstances: z.string().nullable(),
	/** Client reason when requesting the ENP to void this entry (pending until voided). */
	voidRequestReason: z.string().nullable(),
	voidRequestedAt: z.string().nullable(),
	voidRequestedByUserId: z.string().nullable(),
	/** Optional client-supplied supporting PDF (`file_objects.id`) for the void request. */
	voidRequestAttachmentFileId: z.string().nullable(),
	/** Reason recorded by the ENP when marking the entry void. */
	voidReason: z.string().nullable(),
	actType: ActTypeEnum,
	title: z.string(),
	parties: z.array(
		z.object({
			name: z.string(),
			role: z.string(),
			address: RegistryActPartyAddressSchema.nullable().optional(),
		})
	),
	executedAt: z.string(),
	documentUrl: z.string().nullable(),
	/** Set for acts synced when a meeting ends (`description` includes `qlegal-file:{id}`). */
	documentFileObjectId: z.string().nullable(),
	/** DocOnChain project UUID (`description` includes `qlegal-dc:{uuid}`). */
	doconchainProjectUuid: z.string().nullable(),
	/** DOC Verify code from DocOnChain vault (`description` may include `qlegal-dc-code:{code}`). */
	doconchainDocumentCode: z.string().nullable(),
	/**
	 * Password for the sealed document. DocOnChain: opens the PDF. qsign: opens our
	 * verification page (decrypted server-side for the ENP's own notarial book only).
	 */
	documentPassword: z.string().nullable(),
	/**
	 * qsign-sealed documents: the persisted verification code in display form
	 * (`QS-XXXXX-XXXXX`); the ENB View opens `/verify/document/{code}`. Null otherwise.
	 */
	qsignVerificationCode: z.string().nullable().optional(),
	/** T-015: set (> 0) when a Super Admin issued a corrected copy; the code above is the current one. */
	qsignRevisionNumber: z.number().int().optional(),
	scStatus: ScStatusEnum,
	scSubmittedAt: z.string().nullable(),
	scSyncedAt: z.string().nullable(),
	scRejectionReason: z.string().nullable(),
	scExternalRef: z.string().nullable(),
	/** SC API the act was synced to; null when never synced. */
	scEnvironment: RegistryScEnvironmentEnum.nullable().optional(),
	appointmentId: z.string().nullable(),
	/** Linked appointment status. Cancelled sessions stay in the book as cancelled. */
	appointmentStatus: z.string().nullable().default(null),
	/** Reason stored when the linked appointment was cancelled, including a client no-show. */
	appointmentCancelReason: z.string().nullable().default(null),
	/** Client booking purpose / notes from the linked appointment, when any. */
	appointmentPurpose: z.string().nullable(),
	/** Why the client asked for this document to be notarized. Null when the upload did not record one. */
	purposeOfNotarization: z.string().nullable().default(null),
	/** Linked appointment session mode (IEN vs REN on export). */
	sessionMode: AppointmentSessionModeEnum.nullable(),
	/** Pre-signed upload: principal signed on the file before the live session. */
	signingMode: SigningModeEnum.nullable(),
	bookNo: z.string().nullable(),
	pageNo: z.string().nullable(),
	feePhp: z.number().int().nullable(),
	/**
	 * DST pesos on the stored quote. Null when the quote has no eDST.
	 * Omitted on responses written before this field existed.
	 */
	edstAmountPhp: z.number().nullable().optional(),
	/** ENP note shown on every notarial book row. Null when none was entered. */
	feeRemarks: z.string().nullable().default(null),
	/** Lobby geolocation (reverse-geocoded) for linked appointment, when verified. */
	notarizationLocation: z.string().nullable(),
	/** `appointments.location` of the linked appointment (the place the client gave). */
	appointmentLocation: z.string().nullable().optional(),
	/**
	 * Places the client entered for each signer. Used when no session location was verified.
	 * Session verification still wins over these.
	 */
	partySigningLocations: z.array(z.string()).default([]),
	/**
	 * Date and place the parties signed a pre-signed document, as entered at upload.
	 * Empty for a document signed during the session.
	 */
	preSignedFacts: z
		.array(
			z.object({
				signedAt: z.string().nullable(),
				signedLocation: z.string().nullable(),
			})
		)
		.default([]),
	/** Principal e-signatures captured during the live session (Rule §4). */
	principalEnbSignatures: z.array(RegistryEnbSignatureSchema).default([]),
	/** IEN checkbox acknowledgments captured before DocOnChain signing. */
	ienNotarialAttestations: z.array(RegistryIenAttestationSchema).default([]),
	/** KYC government ID type per principal/witness (from HyperVerge verification). */
	partyIdentityEvidence: z.array(RegistryPartyIdentityEvidenceSchema).default([]),
	/** ENB inspect/copy and certified true copy requests linked to this entry. */
	enbAccessRequests: z.array(EnbAccessRequestSchema).default([]),
	/** Free/paid ENB PDF storage entitlement end (ISO). Default: executedAt + 90 days. */
	storageExpiresAt: z.string(),
	/** Derived from storageExpiresAt vs now. */
	storageStatus: z.enum(["active", "expiring", "expired"]),
	/** Whole days until storageExpiresAt (negative when expired). */
	storageDaysRemaining: z.number().int(),
	...TimestampFields,
})

/**
 * Optional target ENP for enterprise secretaries operating a covered notary's book.
 * ENPs omit this (session user is the book owner).
 */
export const ActingEnpUserIdSchema = z.string().min(1).optional()

export const RegistryActingScopeSchema = z.object({
	actingEnpUserId: ActingEnpUserIdSchema,
})
export type RegistryActingScope = z.infer<typeof RegistryActingScopeSchema>

export const SessionDraftInputSchema = z.object({
	documentTitle: z.string().min(1).max(255),
	notarizationType: z.string().min(1).max(120),
	parties: z.string().min(1).max(2000),
	pageNo: z.string().min(1).max(32),
	bookNo: z.string().min(1).max(32),
	fee: z.string().min(1).max(32),
	description: z.string().max(2000).optional(),
})

export const FinalizeSessionDraftInputSchema = z.object({
	/** When set, links the act to an appointment owned by the same ENP (ignored if the id is unknown). */
	appointmentId: z.string().min(1).optional(),
	draft: SessionDraftInputSchema,
	actingEnpUserId: ActingEnpUserIdSchema,
})

export const CreateRegistryActSchema = z.object({
	actType: ActTypeEnum,
	title: z.string().min(1).max(255),
	parties: z.array(z.object({ name: z.string().max(255), role: z.string().max(120) })),
	executedAt: z.string(),
	documentUrl: z.string().url().optional(),
	actingEnpUserId: ActingEnpUserIdSchema,
})

export const RegistryActIdSchema = z.object({
	id: z.coerce.string(),
	actingEnpUserId: ActingEnpUserIdSchema,
})

export const VoidRegistryActSchema = RegistryActIdSchema.extend({
	/** Reason for voiding — typically the same text the client submitted on the void request. */
	reason: z.string().min(1, "Void reason is required").max(2000),
})

export const BulkScSyncInputSchema = z.object({
	actIds: z.array(z.string()).min(1),
	actingEnpUserId: ActingEnpUserIdSchema,
})

export const BulkScSyncResultSchema = z.object({
	submitted: z.number(),
	failed: z.number(),
	results: z.array(
		z.object({
			actId: z.string(),
			success: z.boolean(),
			error: z.string().nullable(),
		})
	),
})

export const MonthlyNotarialBookDestinationEnum = z.enum(["scp", "ena"])

/** One ENP whose notarial book a super admin can open and export. */
export const AdminEnpNotarialBookSummarySchema = z.object({
	enpUserId: z.string(),
	name: z.string(),
	email: z.string().nullable(),
	commissionNumber: z.string().nullable(),
	actCount: z.number().int(),
})
export type AdminEnpNotarialBookSummary = z.infer<typeof AdminEnpNotarialBookSummarySchema>

/** Profile fields the notarial register header prints for the selected ENP. */
export const AdminEnpLedgerProfileSchema = z.object({
	name: z.string(),
	namePrefix: z.string().nullable(),
	rollNumber: z.string().nullable(),
	commissionNumber: z.string().nullable(),
	rollDate: z.string().nullable(),
	commissionExpiry: z.string().nullable(),
	officeAddress: z.string().nullable(),
})
export type AdminEnpLedgerProfile = z.infer<typeof AdminEnpLedgerProfileSchema>

/** The same book the ENP sees, plus the header facts needed to export the ledger. */
export const AdminEnpNotarialBookSchema = z.object({
	enpUserId: z.string(),
	profile: AdminEnpLedgerProfileSchema,
	enfAccreditationNo: z.string().nullable(),
	ledgerSignatureImageData: z.string().nullable(),
	acts: z.array(RegistryActSchema),
})
export type AdminEnpNotarialBook = z.infer<typeof AdminEnpNotarialBookSchema>

/** Manila day when that month's ENB may be uploaded to SCP before the month ends. */
export const ScpEnbSubmitScheduleSchema = z.object({
	enabledOn: z
		.string()
		.regex(/^\d{4}-\d{2}-\d{2}$/)
		.nullable(),
	updatedAt: z.string().nullable(),
})
export type ScpEnbSubmitSchedule = z.infer<typeof ScpEnbSubmitScheduleSchema>

export const SetScpEnbSubmitScheduleSchema = z.object({
	enabledOn: z
		.string()
		.regex(/^\d{4}-\d{2}-\d{2}$/)
		.nullable(),
})
export type SetScpEnbSubmitSchedule = z.infer<typeof SetScpEnbSubmitScheduleSchema>

const BookYearKeySchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)

/** Super-admin filter for who already emailed / uploaded a monthly book. */
export const ListAdminMonthlyBookSubmissionsSchema = z.object({
	/** Calendar book key: YYYY-MM (book number = month). */
	bookYearKey: BookYearKeySchema,
})
export type ListAdminMonthlyBookSubmissions = z.infer<typeof ListAdminMonthlyBookSubmissionsSchema>

export const AdminMonthlyBookSubmissionSchema = z.object({
	enpUserId: z.string(),
	name: z.string(),
	email: z.string().nullable(),
	commissionNumber: z.string().nullable(),
	/** City / province (or office address fallback) for Region / Location filters. */
	location: z.string().nullable().default(null),
	bookYearKey: BookYearKeySchema,
	bookLabel: z.string(),
	entryCount: z.number().int().nonnegative(),
	/** Distinct notarial act types present in this month's book (for Act type filter). */
	actTypes: z.array(z.string()).default([]),
	/** ISO timestamp when the book PDF was emailed to ENF accreditation. */
	emailedAt: z.string().nullable(),
	scpStatus: z.enum(["submitted", "failed", "skipped"]).nullable(),
	scpSubmittedAt: z.string().nullable(),
	scpMessage: z.string().nullable(),
})
export type AdminMonthlyBookSubmission = z.infer<typeof AdminMonthlyBookSubmissionSchema>

/** Deployment-level facts printed on the notarial register export. */
export const RegistryExportContextSchema = z.object({
	/** ENF accreditation number — the Supreme Court Notary Facility Number (NFN). */
	enfAccreditationNo: z.string().nullable(),
})
export type RegistryExportContext = z.infer<typeof RegistryExportContextSchema>

export const EnpDigitalSignatureSourceSchema = z.enum(["ledger", "profile"])

export const EnpLedgerSignatureSchema = z.object({
	/** The signature stored on the ENP profile for the notarial register. */
	imageData: z.string().nullable(),
	updatedAt: z.string().nullable(),
	/** Owner's profile saved signature, as an image or SVG data URL when typed. */
	profileImageData: z.string().nullable().default(null),
	/** Ledger image when present, otherwise the profile saved signature. */
	resolvedImageData: z.string().nullable().default(null),
	resolvedSource: EnpDigitalSignatureSourceSchema.nullable().default(null),
})
export type EnpLedgerSignature = z.infer<typeof EnpLedgerSignatureSchema>

/** `imageData: null` clears the saved signature. */
export const SaveEnpLedgerSignatureSchema = z.object({
	imageData: z
		.string()
		.min(32)
		.max(600_000)
		.refine(v => v.startsWith("data:image/png;base64,"), "Signature must be a PNG data URL")
		.nullable(),
	actingEnpUserId: ActingEnpUserIdSchema,
})

/** ENF accreditation inbox. The monthly book email always goes here. */
export const ENF_ACCREDITATION_EMAIL = "ens.enfaccreditation@judiciary.gov.ph"

export const EmailMonthlyNotarialBookSchema = z.object({
	/** Calendar book key: YYYY-MM (book month = MM). */
	bookYearKey: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
	subject: z.string().trim().min(1).max(200),
	body: z.string().trim().min(1).max(8000),
	actingEnpUserId: ActingEnpUserIdSchema,
})

export const EmailMonthlyNotarialBookResultSchema = z.object({
	status: z.enum(["sent"]),
	message: z.string(),
	sentTo: z.string().email(),
	bookLabel: z.string(),
	entryCount: z.number().int().nonnegative(),
	submittedAt: z.string(),
	/** Outcome of the Supreme Court `POST /enb/upload` triggered with the same submit. */
	supremeCourtStatus: z.enum(["submitted", "failed", "skipped"]),
	supremeCourtMessage: z.string(),
})

export const SubmitMonthlyNotarialBookSchema = z.object({
	/** Calendar book key: YYYY-MM (book month = MM). */
	bookYearKey: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
	destination: MonthlyNotarialBookDestinationEnum.default("scp"),
	actingEnpUserId: ActingEnpUserIdSchema,
})

export const SubmitMonthlyNotarialBookResultSchema = z.object({
	status: z.enum(["placeholder", "submitted", "failed"]),
	message: z.string(),
	bookLabel: z.string(),
	entryCount: z.number().int().nonnegative(),
	pendingSyncCount: z.number().int().nonnegative(),
	destination: MonthlyNotarialBookDestinationEnum,
	submittedAt: z.string(),
})

export type RegistryAct = z.infer<typeof RegistryActSchema>
export type CreateRegistryAct = z.infer<typeof CreateRegistryActSchema>
export type VoidRegistryAct = z.infer<typeof VoidRegistryActSchema>
export type BulkScSyncResult = z.infer<typeof BulkScSyncResultSchema>
export type EmailMonthlyNotarialBook = z.infer<typeof EmailMonthlyNotarialBookSchema>
export type EmailMonthlyNotarialBookResult = z.infer<typeof EmailMonthlyNotarialBookResultSchema>
export type SubmitMonthlyNotarialBook = z.infer<typeof SubmitMonthlyNotarialBookSchema>
export type SubmitMonthlyNotarialBookResult = z.infer<typeof SubmitMonthlyNotarialBookResultSchema>
export type FinalizeSessionDraftInput = z.infer<typeof FinalizeSessionDraftInputSchema>

export const RefreshRegistryNotarizedDocumentResultSchema = z.object({
	available: z.boolean(),
	documentUrl: z.string().nullable(),
	documentCode: z.string().nullable(),
})

export type RefreshRegistryNotarizedDocumentResult = z.infer<
	typeof RefreshRegistryNotarizedDocumentResultSchema
>

/** Aggregated notarial book metrics for the ENP dashboard (no full act list). */
export const EnpMonthlyActCountSchema = z.object({
	monthKey: z.string(),
	label: z.string(),
	count: z.number().int().nonnegative(),
})

export const EnpScSyncBreakdownSchema = z.object({
	synced: z.number().int().nonnegative(),
	pending: z.number().int().nonnegative(),
})

export const EnpRegistryStatsSchema = z.object({
	totalActs: z.number().int().nonnegative(),
	actsThisMonth: z.number().int().nonnegative(),
	pendingScSync: z.number().int().nonnegative(),
	currentBookLabel: z.string(),
	/** Completed acts per calendar month (last 6 months, oldest first). */
	actsByMonth: z.array(EnpMonthlyActCountSchema),
	scSyncBreakdown: EnpScSyncBreakdownSchema,
})

export type EnpMonthlyActCount = z.infer<typeof EnpMonthlyActCountSchema>
export type EnpScSyncBreakdown = z.infer<typeof EnpScSyncBreakdownSchema>
export type EnpRegistryStats = z.infer<typeof EnpRegistryStatsSchema>

export {
	CreateEnbAccessRequestSchema,
	DecideEnbAccessRequestSchema,
	EnbAccessRequestSchema,
	ProtestProceedingsSchema,
	RecordIncompleteActSchema,
	SendCtcQuoteSchema,
	UpsertProtestProceedingsSchema,
} from "./enb-compliance.schema.js"
export type {
	CreateEnbAccessRequest,
	DecideEnbAccessRequest,
	EnbAccessRequest,
	ProtestProceedings,
	RecordIncompleteAct,
	SendCtcQuote,
	UpsertProtestProceedings,
} from "./enb-compliance.schema.js"
