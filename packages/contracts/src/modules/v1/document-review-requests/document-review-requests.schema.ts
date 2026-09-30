import { z } from "zod"

import {
	AppointmentNotarizationTypeEnum,
	AppointmentPurposeEnum,
	AppointmentSchema,
	AppointmentSessionModeEnum,
	BookingQuoteLineItemSchema,
} from "../appointments/appointments.schema.js"
import { EdstCountSchema } from "../appointments/edst.schema.js"
import { SignerAdmissionModeEnum } from "../appointments/signer-admission-mode.js"
import { SigningModeEnum } from "../ien-attestation/ien-attestation.schema.js"
import { PaymentSettlementFieldsSchema } from "../payments/payments.schema.js"
import { SignerAppearanceModeEnum } from "../sessions/sessions.schema.js"
import { PaymentIntentStatusEnum } from "../shared/enums.js"
import {
	EXPECTED_SESSION_SIGNER_COUNT_DEFAULT,
	EXPECTED_SESSION_SIGNER_COUNT_MAX,
	EXPECTED_SESSION_SIGNER_COUNT_MIN,
	ExpectedSessionSignerCountSchema,
	SessionSignerRoleSchema,
	SessionSignerRolesSchema,
	SessionSignerSlotsSchema,
} from "../shared/schemas.js"
import {
	CONSULTATION_DURATION_OPTIONS_MINUTES,
	isConsultationDurationMinutes,
} from "./consultation-duration.js"
import {
	DOCUMENT_UPLOAD_LIMIT_BASE_MB,
	DocumentUploadLimitMbSchema,
	DocumentUploadLimitTargetMbSchema,
} from "./document-upload-limit.js"

export {
	CONSULTATION_DURATION_OPTIONS_MINUTES,
	CONSULTATION_DURATION_STEP_MINUTES,
	CONSULTATION_RATE_PHP_PER_STEP,
	DEFAULT_CONSULTATION_DURATION_MINUTES,
	consultationFeePhpForDuration,
	formatConsultationDurationLabel,
	isConsultationDurationMinutes,
} from "./consultation-duration.js"
export type { ConsultationDurationMinutes } from "./consultation-duration.js"

export {
	EXPECTED_SESSION_SIGNER_COUNT_DEFAULT,
	EXPECTED_SESSION_SIGNER_COUNT_MAX,
	EXPECTED_SESSION_SIGNER_COUNT_MIN,
	ExpectedSessionSignerCountSchema,
	SessionSignerRoleSchema,
	SessionSignerRolesSchema,
	SessionSignerSlotsSchema,
}
export type { SessionSignerRole, SessionSignerSlot } from "../shared/schemas.js"
export {
	DOCUMENT_UPLOAD_LIMIT_BASE_MB,
	DOCUMENT_UPLOAD_LIMIT_MAX_MB,
	DOCUMENT_UPLOAD_LIMIT_MID_MB,
	DOCUMENT_UPLOAD_LIMIT_STEP_PHP,
	DocumentUploadLimitMbSchema,
	DocumentUploadLimitTargetMbSchema,
	bytesForUploadLimitMb,
	normalizeDocumentUploadLimitMb,
	resolveUploadLimitUpgradePricePhp,
	uploadLimitUpgradeOptions,
} from "./document-upload-limit.js"
export type { DocumentUploadLimitMb, DocumentUploadLimitTargetMb } from "./document-upload-limit.js"

/** Open-pool competing-quote window (5 minutes). Server rolls it forward until the client accepts. */
export const DOCUMENT_REVIEW_MARKETPLACE_OFFER_WINDOW_MS = 300_000

/** Max concurrent exclusive open-pool approvals an ENP may hold at once. */
export const DOCUMENT_REVIEW_ENP_MAX_ACTIVE_EXCLUSIVE_UPLOADS = 3

export const DocumentReviewOfferStatusEnum = z.enum(["active", "accepted", "withdrawn"])

export const DocumentReviewOfferSchema = z.object({
	id: z.string(),
	reviewRequestId: z.string(),
	enpId: z.string(),
	enpName: z.string(),
	status: DocumentReviewOfferStatusEnum,
	quoteNotes: z.string().nullable(),
	quoteProposedSlots: z.array(z.string()).default([]),
	quoteDurationMinutes: z.number().int().positive().nullable(),
	quoteTotalPhp: z.number().int().nonnegative(),
	enpRecordingRequested: z.boolean().default(false),
	createdAt: z.string(),
	updatedAt: z.string(),
})

export type DocumentReviewOffer = z.infer<typeof DocumentReviewOfferSchema>

export const DocumentReviewRequestStatusEnum = z.enum([
	"open",
	"pending",
	"quote_sent",
	"approved",
	"rejected",
	"declined",
	"cancelled",
])

export const DocumentReviewApprovalPathEnum = z.enum(["meeting", "quicksign"])

export type DocumentReviewApprovalPath = z.infer<typeof DocumentReviewApprovalPathEnum>

export const DocumentReviewRequestFileSchema = z.object({
	fileObjectId: z.string(),
	displayName: z.string().nullable(),
	/** Principal-selected instrument name; files sharing this value form one Document Type group. */
	documentType: z.string().nullable(),
	mimeType: z.string(),
	sizeBytes: z.number().int().nonnegative(),
	sortOrder: z.number().int().nonnegative(),
	notarizationType: AppointmentNotarizationTypeEnum.nullable(),
	feePhp: z.number().int().nonnegative().nullable(),
	/** How many BIR eDST stamps the ENP attached for this instrument. */
	edstCount: EdstCountSchema.default(0),
	/** ENP sets when sending a quote: live = unsigned, pre_signed = signed. */
	signingMode: SigningModeEnum.default("live"),
	/** ENP sets per document when sending a quote. */
	expectedSessionSignerCount: ExpectedSessionSignerCountSchema.default(
		EXPECTED_SESSION_SIGNER_COUNT_DEFAULT
	),
	/** ENP sets the role for each expected session signer. */
	sessionSignerRoles: SessionSignerRolesSchema.default(["enp", "principal"]),
	/** Per-signer role + schedule set when sending the quote. */
	sessionSignerSlots: SessionSignerSlotsSchema.optional().default([]),
	enpDocumentTypeId: z.string().nullable(),
	quicksignProjectId: z.string().nullable(),
	createdAt: z.string(),
})

export const DocumentReviewQuicksignQueueSchema = z.object({
	reviewRequestId: z.string(),
	totalDocuments: z.number().int().nonnegative(),
	/** 1-based index of the document currently in QuickSign */
	currentIndex: z.number().int().positive(),
	completedCount: z.number().int().nonnegative(),
	hasMore: z.boolean(),
})

export const DocumentReviewRequestSchema = z.object({
	id: z.string(),
	clientId: z.string(),
	clientName: z.string(),
	/** Registered client email — used when QuickSign has no principal signatory (pre-signed IEN). */
	clientEmail: z.string().email().optional(),
	enpId: z.string().nullable(),
	enpName: z.string().nullable(),
	title: z.string(),
	note: z.string().nullable(),
	notarizationType: AppointmentNotarizationTypeEnum.nullable(),
	sessionMode: AppointmentSessionModeEnum,
	signingMode: SigningModeEnum,
	appointmentPurpose: AppointmentPurposeEnum.default("notarization"),
	/**
	 * Hybrid only: how the booking principal plans to appear (in person vs on video).
	 * Null for remote / in-person sessions.
	 */
	clientAppearanceMode: SignerAppearanceModeEnum.nullable().optional().default(null),
	clientRecordingRequested: z.boolean().default(false),
	enpRecordingRequested: z.boolean().default(false),
	status: DocumentReviewRequestStatusEnum,
	/** ISO timestamps the client suggested (may be empty) */
	proposedSlots: z.array(z.string()),
	rejectionReason: z.string().nullable(),
	declineReason: z.string().nullable(),
	quoteSentAt: z.string().nullable(),
	quoteNotes: z.string().nullable(),
	/** ENP availability times offered with the quote (empty for marketplace instant booking). */
	quoteProposedSlots: z.array(z.string()).default([]),
	/** Firm / sub-org notarization quotes require five ENP availability times. */
	requiresQuoteAvailabilitySlots: z.boolean().default(false),
	quoteScheduledAt: z.string().nullable(),
	quoteDurationMinutes: z.number().int().positive().nullable(),
	/** Consultation-only fee quoted on the review row; file-fee quotes use per-file fees instead. */
	quoteFeePhp: z.number().int().nonnegative().nullable(),
	quoteTotalPhp: z.number().int().nonnegative().nullable(),
	/** Staging appointment for Pay now / TLPE checkout while quote is open. */
	quoteAppointmentId: z.string().nullable().optional(),
	approvedAppointmentId: z.string().nullable(),
	/** Split-REN child meetings under the approved parent appointment (ENP + one signer each). */
	childAppointmentIds: z.array(z.string()).optional().default([]),
	approvedPath: DocumentReviewApprovalPathEnum.nullable(),
	activeQuicksignProjectId: z.string().nullable(),
	quicksignQueue: DocumentReviewQuicksignQueueSchema.nullable(),
	/** True when all documents in this request have finished notarization (QuickSign + ENB for IEN, or REN session ended). */
	notarizationComplete: z.boolean().default(false),
	/** Total signers expected in session (ENP + principal + co-signers). */
	expectedSessionSignerCount: ExpectedSessionSignerCountSchema.default(
		EXPECTED_SESSION_SIGNER_COUNT_DEFAULT
	),
	/** Role for each expected session signer across the quoted session. */
	sessionSignerRoles: SessionSignerRolesSchema.default(["enp", "principal"]),
	/** Per-signer role + schedule across the quoted session. */
	sessionSignerSlots: SessionSignerSlotsSchema.optional().default([]),
	/** Aggregate upload cap for this request (15 free; 25/50 after paid upgrade). */
	uploadLimitMb: DocumentUploadLimitMbSchema.default(DOCUMENT_UPLOAD_LIMIT_BASE_MB),
	/**
	 * Legacy marketplace window end (ISO). Null for directed ENP uploads and for the
	 * restored approve → send-quote exclusivity flow (open pool no longer uses a timer).
	 */
	offersOpenUntil: z.string().nullable().default(null),
	/** Legacy competing ENP quotes (unused by the approve → send-quote flow). */
	offers: z.array(DocumentReviewOfferSchema).default([]),
	/**
	 * True when the current ENP has already approved (claimed) this upload once.
	 * After a cancel/decline/reject release, that ENP cannot approve it again.
	 */
	alreadyApprovedByViewer: z.boolean().optional().default(false),
	/**
	 * True when the current ENP already holds the max concurrent exclusive uploads
	 * (pending, quoted, or approved notarization still in progress).
	 * Finishing or releasing one frees a slot to approve another open upload.
	 */
	viewerBusyWithExclusiveUpload: z.boolean().optional().default(false),
	/** Enterprise/firm may set `queued_1to1`; default is shared LiveKit room. */
	signerAdmissionMode: SignerAdmissionModeEnum.default("shared_room"),
	respondedAt: z.string().nullable(),
	files: z.array(DocumentReviewRequestFileSchema),
	/** ISO strings — avoid Zod transforms (break oRPC output encode). */
	createdAt: z.string(),
	updatedAt: z.string(),
})

export const CreateDocumentReviewRequestSchema = z
	.object({
		/** When omitted, the upload is posted to the open pool for any certified ENP to claim. */
		enpId: z.string().min(1).optional(),
		title: z.string().min(1).max(255),
		note: z.string().max(2000).optional(),
		notarizationType: AppointmentNotarizationTypeEnum.optional(),
		sessionMode: AppointmentSessionModeEnum.default("remote"),
		/** IEN uploads: principal confirms signatures were affixed before the notary session. */
		signingMode: SigningModeEnum.default("live").optional(),
		/** Notarization (signing) vs consultation (same quote flow; REN meeting is view-only). */
		appointmentPurpose: AppointmentPurposeEnum.default("notarization"),
		/**
		 * Hybrid only: booking principal appearance preference (in person vs on video).
		 * Ignored for remote / in-person; server defaults hybrid to in_person when omitted.
		 */
		clientAppearanceMode: SignerAppearanceModeEnum.optional(),
		/** Client opt-in for REN room recording (ignored for in-person). */
		clientRecordingRequested: z.boolean().default(false).optional(),
		/** Optional ENP catalog IDs pre-selected by the client (legacy). ENP sets services at quote time. */
		documentTypeIds: z.array(z.string().min(1)).max(10).optional().default([]),
		/** Files already uploaded as `appointment_attachment` in `qlegal-documents` */
		documents: z
			.array(
				z.object({
					fileObjectId: z.string().min(1),
					displayName: z.string().min(1).max(255).optional(),
					/** Instrument / document type — set by the ENP when sending a quote. */
					documentType: z.string().min(1).max(255).optional(),
				})
			)
			.max(100)
			.default([]),
		/** Optional ISO timestamps the client suggests (0–3 allowed) */
		proposedSlots: z.array(z.string()).max(3).optional().default([]),
		expectedSessionSignerCount: ExpectedSessionSignerCountSchema.default(
			EXPECTED_SESSION_SIGNER_COUNT_DEFAULT
		).optional(),
		/**
		 * Succeeded `document_upload_limit` payment intent to apply as this request's
		 * aggregate upload cap (consumed on create).
		 */
		uploadLimitPaymentIntentId: z.string().min(1).optional(),
		/**
		 * Consultation only — client-chosen length in 30-minute steps (₱50 per step).
		 * Stored as `quoteDurationMinutes` (+ computed `quoteFeePhp`) on create.
		 */
		durationMinutes: z.number().int().positive().optional(),
		/** Enterprise intake may set queued 1:1; ignored/rejected for non-firm ENPs. */
		signerAdmissionMode: SignerAdmissionModeEnum.optional(),
	})
	.superRefine((value, ctx) => {
		const purpose = value.appointmentPurpose ?? "notarization"
		if (purpose === "notarization" && value.documents.length < 1) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["documents"],
				message: "Attach at least one document for notarization.",
			})
		}
		if (purpose === "consultation") {
			if (typeof value.durationMinutes !== "number") {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ["durationMinutes"],
					message: "Choose how long the consultation should be.",
				})
			} else if (!isConsultationDurationMinutes(value.durationMinutes)) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ["durationMinutes"],
					message: `Consultation length must be one of: ${CONSULTATION_DURATION_OPTIONS_MINUTES.join(", ")} minutes.`,
				})
			}
		} else if (typeof value.durationMinutes === "number") {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["durationMinutes"],
				message: "durationMinutes is only allowed for consultation requests.",
			})
		}
	})

export const DocumentReviewRequestIdSchema = z.object({
	id: z.coerce.string(),
})

export const ApproveDocumentReviewRequestSchema = z
	.object({
		id: z.coerce.string(),
		approvalPath: DocumentReviewApprovalPathEnum,
		/** Required for `meeting` (REN) */
		scheduledAt: z.string().optional(),
		durationMinutes: z.number().int().positive().default(60).optional(),
		notarizationType: AppointmentNotarizationTypeEnum,
		sessionMode: AppointmentSessionModeEnum.optional(),
		location: z.string().optional(),
		meetingUrl: z.string().url().optional(),
		notes: z.string().optional(),
	})
	.superRefine((val, ctx) => {
		if (val.approvalPath === "meeting") {
			if (!val.scheduledAt?.trim()) {
				ctx.addIssue({
					code: "custom",
					message: "scheduledAt is required for meeting approval",
					path: ["scheduledAt"],
				})
			}
		}
	})

export const RejectDocumentReviewRequestSchema = z.object({
	id: z.coerce.string(),
	rejectionReason: z.string().min(1).max(2000),
})

export const SendDocumentReviewQuoteSchema = DocumentReviewRequestIdSchema.extend({
	/**
	 * Firm / sub-org quotes: up to 5 ENP availability times. Empty keeps marketplace instant booking.
	 */
	quoteProposedSlots: z.array(z.string()).max(5).optional().default([]),
	durationMinutes: z.number().int().positive().optional(),
	notarizationType: AppointmentNotarizationTypeEnum.optional(),
	/** ENP sets live vs pre-signed when sending the quote (no longer chosen by the client at upload). */
	signingMode: SigningModeEnum.optional(),
	notes: z.string().max(2000).optional(),
	/** ENP opt-in for REN room recording (requires their tab/screen share). */
	enpRecordingRequested: z.boolean().default(false).optional(),
	/**
	 * Firm REN: shared room vs queued 1:1. Secretary / ENP may set this when sending the quote.
	 * Omitted keeps the review's existing mode.
	 */
	signerAdmissionMode: SignerAdmissionModeEnum.optional(),
	/** One line per uploaded document. Empty allowed for consultation with no attached files. */
	lineItems: z.array(BookingQuoteLineItemSchema).max(10).default([]),
	/** Required when consultation has no documents — stored on the review as quoteFeePhp.
	 *  Optional when the client already set a consultation fee at upload time (backend fallback). */
	consultationFeePhp: z.number().int().nonnegative().optional(),
})

export const AcceptDocumentReviewQuoteSchema = DocumentReviewRequestIdSchema.extend({
	/** Required when accepting one of several open-pool marketplace offers. */
	offerId: z.string().min(1).optional(),
	/** Required when the quote offered ENP availability times. */
	selectedSlot: z.string().optional(),
	paymentMethod: z.enum(["cash", "online"]).optional(),
})

/** Client picks one marketplace offer → assigns ENP and materializes quote_sent for pay/accept. */
export const SelectDocumentReviewOfferSchema = DocumentReviewRequestIdSchema.extend({
	offerId: z.string().min(1),
})

export const DeclineDocumentReviewQuoteSchema = DocumentReviewRequestIdSchema.extend({
	declineReason: z.string().min(1).max(2000),
})

export const EnsureDocumentReviewQuoteAppointmentSchema = DocumentReviewRequestIdSchema.extend({
	/** Required when the quote offered ENP availability times. */
	selectedSlot: z.string().optional(),
})

export const EnsureDocumentReviewQuoteAppointmentResponseSchema = z.object({
	appointmentId: z.string(),
	reviewRequest: DocumentReviewRequestSchema,
})

export const ApproveDocumentReviewQuicksignBootstrapSchema = z.object({
	quicksignProjectId: z.string(),
	documentFileId: z.string(),
	documentTitle: z.string(),
	queue: DocumentReviewQuicksignQueueSchema,
	clientEmail: z.string().email(),
	clientFirstName: z.string(),
	clientLastName: z.string(),
	notarizationType: AppointmentNotarizationTypeEnum,
	signingMode: SigningModeEnum.optional(),
})

export const AcceptDocumentReviewQuoteResponseSchema = z.object({
	reviewRequest: DocumentReviewRequestSchema,
	appointment: AppointmentSchema.nullable(),
	quicksign: ApproveDocumentReviewQuicksignBootstrapSchema.nullable().optional(),
})

export const ApproveDocumentReviewRequestResponseSchema = z.object({
	reviewRequest: DocumentReviewRequestSchema,
	appointment: AppointmentSchema.nullable(),
	quicksign: ApproveDocumentReviewQuicksignBootstrapSchema.nullable(),
})

export const AdvanceDocumentReviewQuicksignResponseSchema = z.object({
	quicksign: ApproveDocumentReviewQuicksignBootstrapSchema.nullable(),
	reviewRequest: DocumentReviewRequestSchema,
})

export const PrepareDocumentReviewQuicksignSigningSchema = z.object({
	id: z.string(),
	scope: z.enum(["current", "all"]),
	projectId: z.string().optional(),
})

export const PrepareDocumentReviewQuicksignSigningResponseSchema = z.object({
	bootstrappedCount: z.number().int().nonnegative(),
	initiatedCount: z.number().int().nonnegative(),
	totalDocuments: z.number().int().nonnegative(),
	allReady: z.boolean(),
})

export type DocumentReviewRequest = z.infer<typeof DocumentReviewRequestSchema>
export type DocumentReviewRequestFile = z.infer<typeof DocumentReviewRequestFileSchema>
export type DocumentReviewQuicksignQueue = z.infer<typeof DocumentReviewQuicksignQueueSchema>
export type CreateDocumentReviewRequest = z.infer<typeof CreateDocumentReviewRequestSchema>
export type ApproveDocumentReviewRequest = z.infer<typeof ApproveDocumentReviewRequestSchema>
export type RejectDocumentReviewRequest = z.infer<typeof RejectDocumentReviewRequestSchema>
export type SendDocumentReviewQuote = z.infer<typeof SendDocumentReviewQuoteSchema>
export type AcceptDocumentReviewQuote = z.infer<typeof AcceptDocumentReviewQuoteSchema>
export type SelectDocumentReviewOffer = z.infer<typeof SelectDocumentReviewOfferSchema>
export type DeclineDocumentReviewQuote = z.infer<typeof DeclineDocumentReviewQuoteSchema>
export type AcceptDocumentReviewQuoteResponse = z.infer<
	typeof AcceptDocumentReviewQuoteResponseSchema
>
export type ApproveDocumentReviewRequestResponse = z.infer<
	typeof ApproveDocumentReviewRequestResponseSchema
>
export type ApproveDocumentReviewQuicksignBootstrap = z.infer<
	typeof ApproveDocumentReviewQuicksignBootstrapSchema
>
export type AdvanceDocumentReviewQuicksignResponse = z.infer<
	typeof AdvanceDocumentReviewQuicksignResponseSchema
>
export type PrepareDocumentReviewQuicksignSigning = z.infer<
	typeof PrepareDocumentReviewQuicksignSigningSchema
>
export type PrepareDocumentReviewQuicksignSigningResponse = z.infer<
	typeof PrepareDocumentReviewQuicksignSigningResponseSchema
>

export const CreateUploadLimitPaymentInputSchema = z.object({
	targetLimitMb: DocumentUploadLimitTargetMbSchema,
	paymentOptionCode: z.string().min(1).optional(),
})

export const PayUploadLimitWithWalletInputSchema = z.object({
	targetLimitMb: DocumentUploadLimitTargetMbSchema,
})

export const GetUploadLimitPaymentStatusInputSchema = z
	.object({
		paymentOptionCode: z.string().min(1).optional(),
		tlpeTransactionId: z.string().min(1).optional(),
		syncFromRemote: z.boolean().optional(),
	})
	.optional()
	.default({})

export const UploadLimitUpgradeOptionSchema = z.object({
	targetLimitMb: DocumentUploadLimitTargetMbSchema,
	amountPhp: z.number().int().positive(),
})

export const UploadLimitPaymentStatusSchema = z.object({
	currentLimitMb: DocumentUploadLimitMbSchema,
	targetLimitMb: DocumentUploadLimitTargetMbSchema.nullable(),
	amountPhp: z.number().int().nonnegative(),
	paid: z.boolean(),
	paymentIntentId: z.string().nullable(),
	status: PaymentIntentStatusEnum.nullable(),
	qrCode: z.string().nullable(),
	checkoutUrl: z.string().nullable(),
	paymentProvider: z.enum(["tlpe", "wallet"]).optional(),
	tlpeTestMode: z.boolean().optional(),
	selectedPaymentBrand: z.string().nullable().optional(),
	upgradeOptions: z.array(UploadLimitUpgradeOptionSchema),
	availableBalancePhp: z.number().int().nonnegative().optional(),
	...PaymentSettlementFieldsSchema.shape,
})

export const CreateUploadLimitPaymentResultSchema = UploadLimitPaymentStatusSchema.extend({
	paymentIntentId: z.string(),
	status: PaymentIntentStatusEnum,
})

export type CreateUploadLimitPaymentInput = z.infer<typeof CreateUploadLimitPaymentInputSchema>
export type PayUploadLimitWithWalletInput = z.infer<typeof PayUploadLimitWithWalletInputSchema>
export type UploadLimitPaymentStatus = z.infer<typeof UploadLimitPaymentStatusSchema>
export type CreateUploadLimitPaymentResult = z.infer<typeof CreateUploadLimitPaymentResultSchema>

/** Short-lived signed download for a client KYC ID scan (ENP review dialog). */
export const DocumentReviewClientKycImageSchema = z.object({
	fileObjectId: z.string(),
	contentType: z.string(),
	url: z.string().min(1),
	expiresInSeconds: z.number().int().positive(),
})

export const DocumentReviewClientKycIdSchema = z.object({
	clientName: z.string(),
	governmentIdType: z.string().nullable(),
	front: DocumentReviewClientKycImageSchema.nullable(),
	back: DocumentReviewClientKycImageSchema.nullable(),
})

export type DocumentReviewClientKycImage = z.infer<typeof DocumentReviewClientKycImageSchema>
export type DocumentReviewClientKycId = z.infer<typeof DocumentReviewClientKycIdSchema>
