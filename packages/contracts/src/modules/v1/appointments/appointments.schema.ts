import { z } from "zod"

import { MAX_DOCUMENT_REVIEW_DOCUMENTS } from "../document-review-requests/document-upload-limit.js"
import { SigningModeEnum } from "../ien-attestation/ien-attestation.schema.js"
import {
	PaymentRefundRequestStatusEnum,
	PaymentSettlementFieldsSchema,
} from "../payments/payments.schema.js"
import { AppointmentStatusEnum, PaymentIntentStatusEnum } from "../shared/enums.js"
import {
	refineBillingArrangementPlatformFee,
	refineExternalPaidFeeForQuote,
	refineWaivedNotarialFee,
} from "../shared/external-paid-fee.js"
import {
	ClientSelectableQuotePaymentChannelEnum,
	ExternalPaymentDetailsSchema,
	ExternalQuotePaymentSummarySchema,
	QuotePaymentChannelEnum,
	refineQuotePaymentChannel,
} from "../shared/external-payment.schema.js"
import { QuoteSigningPartiesSchema } from "../shared/quote-signing-parties.js"
import {
	BoundedJsonRecordSchema,
	EXPECTED_SESSION_SIGNER_COUNT_DEFAULT,
	ExpectedSessionSignerCountSchema,
	inferSessionSigningModeFromRoles,
	PaginatedResponseMeta,
	PaginationInputSchema,
	RequiredSessionSignerSlotsSchema,
	rolesFromSessionSignerSlots,
	SessionSignerRolesSchema,
	SessionSignerSlotsSchema,
	TimestampFields,
	validateSessionSignerRolesForSigningMode,
	validateSessionSignerSlots,
	validateSessionSignerSlotsForReschedule,
} from "../shared/schemas.js"
import {
	EDST_ATC_CODE_MAX_LENGTH,
	EDST_REQUIRED_FOR_ACT_MESSAGE,
	EdstCountSchema,
	EdstStampsSchema,
	notarialActRequiresEdst,
} from "./edst.schema.js"
import { SignerAdmissionModeEnum } from "./signer-admission-mode.js"

export const AppointmentNotarizationTypeEnum = z.enum([
	"acknowledgment",
	"jurat",
	"oath_affirmation",
	"copy_certification",
	"signature_witnessing",
	"inspection_request",
	"reproduction_request",
])

export const AppointmentSessionModeEnum = z.enum(["remote", "in_person", "hybrid"])
export const APPOINTMENT_TITLE_MAX_LENGTH = 255
export const APPOINTMENT_DESCRIPTION_MAX_LENGTH = 5000
export const APPOINTMENT_LOCATION_MAX_LENGTH = 255
export const APPOINTMENT_NOTES_MAX_LENGTH = 5000
export const APPOINTMENT_DIRECTORY_CITY_MAX_LENGTH = 120

/** How long a newly sent quote stays payable. An ENP can replace it with another deadline. */
export const QUOTE_PAYMENT_WINDOW_MINUTES = 24 * 60

export const QUOTE_PAYMENT_WINDOW_MS = QUOTE_PAYMENT_WINDOW_MINUTES * 60_000

export function quotePaymentExpiresAt(from: Date): Date {
	return new Date(from.getTime() + QUOTE_PAYMENT_WINDOW_MS)
}

export const QUOTE_PAYMENT_DEADLINE_MIN_MINUTES = 15
export const QUOTE_PAYMENT_DEADLINE_MAX_MINUTES = 7 * 24 * 60
/** Shorter and longer choices around the 24-hour window. Custom lengths stay 15 minutes to 7 days. */
export const QUOTE_PAYMENT_DEADLINE_PRESETS_MINUTES = [60, QUOTE_PAYMENT_WINDOW_MINUTES] as const

export function formatQuotePaymentWindow(durationMinutes: number): string {
	if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) return "the time you choose"
	if (durationMinutes % (24 * 60) === 0) {
		const days = durationMinutes / (24 * 60)
		return days === 1 ? "1 day" : `${days} days`
	}
	if (durationMinutes % 60 === 0) {
		const hours = durationMinutes / 60
		return hours === 1 ? "1 hour" : `${hours} hours`
	}
	return durationMinutes === 1 ? "1 minute" : `${durationMinutes} minutes`
}

/** hh:mm:ss. Hours stay in the hours field, so 24 hours reads 24:00:00 rather than 1440:00. */
export function formatQuotePaymentCountdown(totalSeconds: number): string {
	const seconds = Math.max(0, Math.floor(totalSeconds))
	const hours = Math.floor(seconds / 3600)
	const minutes = Math.floor((seconds % 3600) / 60)
	const remainder = seconds % 60
	return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`
}

/** True when the client still has to pay on this quote. Waived and retainer quotes do not. */
export function quoteRequiresClientPayment(input: {
	quotePaymentChannel?: string | null
	quoteExternalPaidFeePhp?: number | null
	quoteTotalPhp?: number | null
}): boolean {
	if (input.quotePaymentChannel === "waived") return false
	if (input.quotePaymentChannel === "billing_arrangement") return false
	if (typeof input.quoteExternalPaidFeePhp === "number" && input.quoteExternalPaidFeePhp > 0) {
		return false
	}
	if (
		(input.quotePaymentChannel === "altpaynet" || input.quotePaymentChannel === "paymongo") &&
		input.quoteTotalPhp === 0
	) {
		return false
	}
	return true
}

/** Booking purpose: notarization enables DocOnChain; consultation REN is view-only. */
export const AppointmentPurposeEnum = z.enum(["notarization", "consultation"])

/** How a sent quote was settled. `billed` is a billing arrangement: nothing is due on the platform. */
/** How the client settled the accepted booking quote. `waived` = accepted ₱0 / pro bono. */
export const BookingPaymentMethodEnum = z.enum(["cash", "online", "billed", "waived"])

/** Online payment released when an ENP cancels — reusable on a future quote. */
export const AppointmentReleasedPaymentCreditSchema = z.object({
	amountPhp: z.number().int().nonnegative(),
	status: z.enum(["on_hold", "applied"]).default("on_hold"),
	/** Set when status is applied — the appointment that consumed this credit. */
	appliedToAppointmentId: z.string().optional(),
	appliedToAppointmentTitle: z.string().optional(),
	appliedAt: z.string().optional(),
	...PaymentSettlementFieldsSchema.shape,
})

/** Saved payment credit applied to a new booking (from a prior ENP cancellation). */
export const AppointmentAppliedSavedPaymentCreditSchema = z.object({
	amountPhp: z.number().int().nonnegative(),
	releasedFromAppointmentId: z.string().nullable().optional(),
	releasedFromAppointmentTitle: z.string().nullable().optional(),
	appliedAt: z.string().nullable().optional(),
	...PaymentSettlementFieldsSchema.shape,
})

export const AppointmentReassignmentProposalStatusEnum = z.enum([
	"pending",
	"accepted",
	"denied",
	"withdrawn",
	"expired",
])

export const AppointmentReassignmentProposalSchema = z.object({
	id: z.string(),
	appointmentId: z.string(),
	originalEnpUserId: z.string(),
	originalEnpName: z.string(),
	proposedEnpUserId: z.string(),
	proposedEnpName: z.string(),
	status: AppointmentReassignmentProposalStatusEnum,
	secretaryNote: z.string().nullable(),
	clientDecisionReason: z.string().nullable(),
	acceptedReplacementAppointmentId: z.string().nullable(),
	decidedAt: z.string().nullable(),
	expiresAt: z.string().nullable(),
	createdAt: z.string(),
	updatedAt: z.string(),
})

export const AppointmentSchema = z.object({
	id: z.string(),
	clientId: z.string(),
	clientName: z.string(),
	/** Mobile from the document upload, or the client profile when the upload did not store one. */
	clientPhone: z.string().nullable().optional(),
	enpId: z.string(),
	enpName: z.string(),
	/** ENP-authored payment and cancellation policy. Null when they have not written one. */
	paymentCancellationPolicy: z.string().nullable().optional(),
	title: z.string(),
	description: z.string().nullable(),
	status: AppointmentStatusEnum,
	scheduledAt: z.string(),
	durationMinutes: z.number().int().positive(),
	location: z.string().nullable(),
	/** @deprecated Prefer sessionMode; kept for older mocks */
	isVirtual: z.boolean(),
	meetingUrl: z.string().nullable(),
	notes: z.string().nullable(),
	notarizationType: AppointmentNotarizationTypeEnum,
	sessionMode: AppointmentSessionModeEnum,
	appointmentPurpose: AppointmentPurposeEnum.default("notarization"),
	/**
	 * Hybrid only: booking principal appearance preference (in person vs on video).
	 * Null for remote / in-person sessions.
	 */
	clientAppearanceMode: z.enum(["in_person", "remote"]).nullable().optional().default(null),
	/** Hybrid only: the ENP's own IEN/REN choice (video still required if any signer is REN). */
	enpAppearanceMode: z.enum(["in_person", "remote"]).nullable().optional().default(null),
	/** Client opted into room recording; requires their tab/screen share in REN. */
	clientRecordingRequested: z.boolean().default(false),
	/** ENP opted into room recording; requires their tab/screen share in REN. */
	enpRecordingRequested: z.boolean().default(false),
	kind: z.enum(["standard", "quicksign", "commission_hearing"]).default("standard"),
	declineReason: z.string().nullable().optional(),
	cancelledBy: z.enum(["client", "enp"]).nullable().optional(),
	/** Stable cancel-reason code for analytics; free-text remains in declineReason. */
	cancelReasonCode: z.string().nullable().optional(),
	/** Set when ENP sends a per-document booking quote. */
	quoteSentAt: z.string().nullable().optional(),
	/** Absolute payment deadline. Null until the ENP starts one. */
	quoteExpiresAt: z.string().nullable().optional(),
	/** True when the ENP was VAT-registered at quote send; client total includes 12% VAT. */
	quoteVatApplied: z.boolean().optional(),
	quoteNotes: z.string().nullable().optional(),
	/** Secretary the client contacts after uploading proof of payment. */
	quoteSecretaryName: z.string().nullable().optional(),
	quoteSecretaryPhone: z.string().nullable().optional(),
	/**
	 * Fee the client already paid outside QLegal when the platform quote is ₱0.
	 * The client is not charged this amount on the platform.
	 */
	quoteExternalPaidFeePhp: z.number().int().positive().nullable().optional(),
	/** Company billing account for a billing-arrangement quote. */
	quoteBillingCompanyId: z.string().nullable().optional(),
	/** How a sent quote is collected. Null until a quote is sent. */
	quotePaymentChannel: QuotePaymentChannelEnum.nullable().optional(),
	/** Sum of quoted document fees (PHP), when a quote was sent. */
	quoteTotalPhp: z.number().int().nonnegative().nullable().optional(),
	/** Set when the client accepts the booking quote (cash, online, or billing arrangement). */
	bookingPaymentMethod: BookingPaymentMethodEnum.nullable().optional(),
	/** Set when the appointment is confirmed (quote accepted or ENP approval). */
	confirmedAt: z.string().nullable().optional(),
	/** Last time the ENP moved the signer schedule of this booking; null if never. */
	rescheduledAt: z.string().nullable().optional(),
	/** Assigned ENP saved View Details (eDST receipts); gates starting a session with an IEN leg. */
	detailsReviewedAt: z.string().nullable().optional(),
	/** Hybrid: the booking client's IEN signing link was delivered (email + QChat). */
	hybridClientLinkSentAt: z.string().nullable().optional(),
	documentsCount: z.number().int().nonnegative(),
	canStart: z.boolean(),
	canRejoin: z.boolean(),
	/** Section 4: principal e-sign phase on the ENB before session may end. */
	enbSigningStatus: z.enum(["not_started", "active", "completed"]).default("not_started"),
	enbSigningStartedAt: z.string().nullable().optional(),
	enbSigningCompletedAt: z.string().nullable().optional(),
	/** Latest refund request for this appointment (client cancel + online payment). */
	refundRequestStatus: PaymentRefundRequestStatusEnum.nullable().optional(),
	/** Saved online payment after ENP cancellation (not refunded; apply on a future quote). */
	releasedPaymentCredit: AppointmentReleasedPaymentCreditSchema.nullable().optional(),
	/** Present when this appointment was paid using saved credit from a cancelled booking. */
	appliedSavedPaymentCredit: AppointmentAppliedSavedPaymentCreditSchema.nullable().optional(),
	/** Pending or recently decided ENP replacement request tied to this cancelled appointment. */
	activeReassignmentProposal: AppointmentReassignmentProposalSchema.nullable().optional(),
	/**
	 * Latest live meeting end across the appointment's session rooms, moved forward by REN
	 * extensions. Null when no room has recorded one; clients fall back to the booked end.
	 */
	meetingEndsAt: z.string().datetime().nullable().optional(),
	/** Total signers expected in session (ENP + principal + co-signers). */
	expectedSessionSignerCount: ExpectedSessionSignerCountSchema.default(
		EXPECTED_SESSION_SIGNER_COUNT_DEFAULT
	),
	sessionSignerRoles: SessionSignerRolesSchema.default(["enp", "principal"]),
	/** Per-signer role + schedule; empty when not yet quoted with schedules. */
	sessionSignerSlots: SessionSignerSlotsSchema.optional().default([]),
	/**
	 * Parallel to sessionSignerSlots: true when that signer has already signed
	 * (schedule is locked for reschedule). Empty when no signature rows exist.
	 */
	sessionSignerSlotSigned: z.array(z.boolean()).optional().default([]),
	/**
	 * How non-ENP signers join LiveKit. `queued_1to1` admits them one at a time
	 * on remote and hybrid video sessions. Default keeps a shared room.
	 */
	signerAdmissionMode: SignerAdmissionModeEnum.default("shared_room"),
	/** When set, this REN meeting is a child of a split multi-signer booking. */
	parentAppointmentId: z.string().nullable().optional(),
	/** Child REN meetings when this appointment is the split-schedule parent shell. */
	childAppointmentIds: z.array(z.string()).optional().default([]),
	/**
	 * True when the authenticated viewer is on this appointment only as an invited
	 * guest principal/witness (not the booking client or assigned ENP).
	 */
	viewerIsGuestInvitee: z.boolean().optional().default(false),
	/** Invite role when viewerIsGuestInvitee; null when unknown or not an invitee. */
	viewerInviteRole: z.enum(["principal", "witness"]).nullable().optional().default(null),
	/** Hybrid invite appearance when viewerIsGuestInvitee. */
	viewerAppearanceMode: z.enum(["in_person", "remote"]).nullable().optional().default(null),
	...TimestampFields,
})

export const CreateAppointmentSchema = z.object({
	/** Target ENP (user id with certified ENP profile) */
	enpId: z.string().min(1),
	title: z.string().min(1).max(APPOINTMENT_TITLE_MAX_LENGTH),
	description: z.string().max(APPOINTMENT_DESCRIPTION_MAX_LENGTH).optional(),
	scheduledAt: z.string(),
	durationMinutes: z.number().int().positive().default(60),
	location: z.string().max(APPOINTMENT_LOCATION_MAX_LENGTH).optional(),
	meetingUrl: z.string().url().optional(),
	notes: z.string().max(APPOINTMENT_NOTES_MAX_LENGTH).optional(),
	notarizationType: AppointmentNotarizationTypeEnum,
	sessionMode: AppointmentSessionModeEnum,
	appointmentPurpose: AppointmentPurposeEnum.default("notarization").optional(),
	/**
	 * Hybrid only: booking principal appearance preference.
	 * Ignored for remote / in-person; server defaults hybrid to in_person when omitted.
	 */
	clientAppearanceMode: z.enum(["in_person", "remote"]).optional(),
	/** Client opt-in for REN room recording (ignored for in-person). */
	clientRecordingRequested: z.boolean().default(false).optional(),
	/** ENP-configured document type IDs selected by the client (1+ required). */
	documentTypeIds: z.array(z.string().min(1)).min(1).max(10),
	/** PDFs uploaded at booking (via `/files/for-notary`). At least one required. */
	bookingDocuments: z
		.array(
			z.object({
				fileObjectId: z.string().min(1),
				displayName: z.string().min(1).max(255).optional(),
			})
		)
		.min(1)
		.max(20),
	/** Plaintext invite token when booking via an ENP share link */
	bookingInviteToken: z.string().min(8).max(128).optional(),
	expectedSessionSignerCount: ExpectedSessionSignerCountSchema.default(
		EXPECTED_SESSION_SIGNER_COUNT_DEFAULT
	).optional(),
	sessionSignerRoles: SessionSignerRolesSchema.optional(),
})

export const AppointmentIdSchema = z.object({
	id: z.coerce.string(),
})

export const GetMeetingPaymentStatusInputSchema = AppointmentIdSchema.extend({
	/** TLPE brand label for MDR preview before checkout is created. */
	paymentOptionCode: z.string().min(1).optional(),
})

const BooleanQueryParamSchema = z.preprocess(value => {
	if (value === "true") return true
	if (value === "false") return false
	return value
}, z.boolean())

export const ListAppointmentsInputSchema = PaginationInputSchema.extend({
	status: AppointmentStatusEnum.optional(),
	/**
	 * ENP Sessions tab should show REN/video/hybrid appointments only. In-person QuickSign
	 * IEN appointments are resumed from the dedicated In-Person Session tab.
	 */
	excludeInPersonQuicksign: BooleanQueryParamSchema.optional(),
	/** Client quote countdowns need to see unpaid document-review appointment shells. */
	includeDocumentReviewQuoteStaging: BooleanQueryParamSchema.optional(),
	/** List appointments where the caller is the principal, even when the caller is an ENP. */
	asPrincipal: BooleanQueryParamSchema.optional(),
	/**
	 * `newest` lists the latest schedule first (the mobile Sessions tab). Omitted, the list
	 * keeps its earliest-schedule-first order, so existing callers are unchanged.
	 */
	order: z.enum(["oldest", "newest"]).optional(),
})

/** Per-status totals for inbox tabs (independent of the current page filter). */
export const AppointmentStatusCountsSchema = z.object({
	all: z.number().int().nonnegative(),
	pending: z.number().int().nonnegative(),
	quote_sent: z.number().int().nonnegative(),
	confirmed: z.number().int().nonnegative(),
	in_session: z.number().int().nonnegative(),
	ended: z.number().int().nonnegative(),
	declined: z.number().int().nonnegative(),
	cancelled: z.number().int().nonnegative(),
})

/** Cancel-origin segment of the client's unified token balance (for appointments UI). */
export const ClientSavedPaymentCreditSchema = AppointmentReleasedPaymentCreditSchema.extend({
	/** Cancel-origin tokens still remaining in the unified wallet. */
	amountTokens: z.number().int().nonnegative(),
	/** Same as amountTokens (total cancel-origin segment). */
	totalAmountTokens: z.number().int().nonnegative(),
	/** PHP value of cancel-origin tokens at ₱50/token. */
	amountPhp: z.number().int().nonnegative(),
	/** Same as amountPhp. */
	totalAmountPhp: z.number().int().nonnegative(),
	/** Full unified wallet balance (includes purchased + cancel-origin). */
	availableTokens: z.number().int().nonnegative().optional(),
})

/** Deferred ₱50 cancel / no-show fees still owed by the client (billed on next paid quote). */
export const ClientPendingCancellationFeeSchema = z.object({
	amountPhp: z.number().int().positive(),
	count: z.number().int().positive(),
})

/** ENP dashboard: notarized instruments grouped by document type (dropdown / booked type). */
export const EnpDocumentTypeOverviewItemSchema = z.object({
	key: z.string(),
	label: z.string(),
	value: z.number().int().nonnegative(),
})

export const EnpDocumentTypeOverviewSchema = z.object({
	items: z.array(EnpDocumentTypeOverviewItemSchema),
	total: z.number().int().nonnegative(),
})

export const AppointmentListResponseSchema = z.object({
	items: z.array(AppointmentSchema),
	meta: PaginatedResponseMeta,
	statusCounts: AppointmentStatusCountsSchema,
	/** Present for client sessions when the user has reusable payment credit. */
	savedPaymentCredit: ClientSavedPaymentCreditSchema.nullable().optional(),
	/** Present for client sessions when deferred cancel/no-show fees are still unpaid. */
	pendingCancellationFee: ClientPendingCancellationFeeSchema.nullable().optional(),
	/** ENP dashboard: notarized instruments grouped by principal document type. */
	documentTypeOverview: EnpDocumentTypeOverviewSchema.optional(),
})

export const MeetingDocumentTypePresetEnum = z.enum([
	"SIGNATURE_WITNESSING",
	"JURAT",
	"AFFIRMATION",
])

export const AppointmentBookedDocumentTypeSchema = z.object({
	/** ENP document type id selected at booking */
	id: z.string(),
	name: z.string(),
	pricePhpSnapshot: z.number().int().positive(),
})

export const AppointmentAttachmentSchema = z.object({
	/** Synthetic id for stable React keys */
	id: z.string(),
	fileObjectId: z.string(),
	mimeType: z.string(),
	linkedAt: z.string(),
	/** From storage key when available */
	documentName: z.string().optional(),
	/** Instrument title from Document type dropdown (e.g. Affidavit of Loss) */
	documentType: z.string().optional(),
	/** Notarial act for this instrument */
	notarizationType: AppointmentNotarizationTypeEnum.optional(),
	/** Booked ENP service type this instrument belongs to */
	enpDocumentTypeId: z.string().optional(),
	sizeBytes: z.number().int().nonnegative().optional(),
	/** Latest meeting signing project for this file (ENP-owned), when present */
	quicksignProjectId: z.string().nullable().optional(),
	doconchainProjectUuid: z.string().nullable().optional(),
	/** Signing vendor on that project ("qsign" runs the in-app ceremony; null = legacy pop-up). */
	signingProvider: z.string().nullable().optional(),
	/** User id of who uploaded the file (ENP or principal). */
	uploadedByUserId: z.string().optional(),
	/** True when the upload originated from the principal/client during a session. */
	uploadedByPrincipal: z.boolean().optional(),
	/** Notarial fee in PHP when set by the ENP. 0 is a waiver or an outside arrangement. */
	feePhp: z.number().int().nonnegative().optional(),
	/** Notarial-book note. Required when this document's fee is ₱0. */
	feeRemarks: z.string().nullable().optional(),
	/** How many BIR eDST stamps the ENP attached for this instrument. */
	edstCount: EdstCountSchema.optional(),
	/** Whole pesos the ENP entered for the attached stamps. */
	edstAmountPhp: z.number().nonnegative().optional(),
	/** BIR ATC code the ENP entered for the attached stamps. */
	edstAtcCode: z.string().nullable().optional(),
	/** Signers for this instrument (includes notary), set when the ENP sent the quote. */
	expectedSessionSignerCount: ExpectedSessionSignerCountSchema.optional(),
	sessionSignerRoles: SessionSignerRolesSchema.optional(),
	/** Per-signer schedule for this instrument. Queued admission signs in this order. */
	sessionSignerSlots: SessionSignerSlotsSchema.optional(),
	/** Live vs pre-signed when a QuickSign project or review link applies. */
	signingMode: SigningModeEnum.optional(),
})

/** Default free access window from when the recording was linked. */
export const RECORDING_DEFAULT_ACCESS_DAYS = 90
/** Paid extension grants this many additional days from confirm (or remaining access). */
export const RECORDING_EXTENSION_ACCESS_DAYS = 365
/**
 * Bank-transfer price (PHP) to extend an appointment's recordings by a year. One payment covers
 * every recording of the appointment (all segments and reschedule runs).
 */
export const RECORDING_EXTENSION_PRICE_PHP = 50
/** UI hint: treat recordings with this many days left as expiring soon. */
export const RECORDING_EXPIRING_WITHIN_DAYS = 14

export const RecordingAccessExtensionProofStatusEnum = z.enum([
	"awaiting_proof",
	"submitted",
	"rejected",
	"confirmed",
])

/** Admin view adds "refunded": a flagged request an admin has refunded by hand (terminal). */
export const AdminRecordingAccessExtensionProofStatusEnum = z.enum([
	...RecordingAccessExtensionProofStatusEnum.options,
	"refunded",
])

export const MeetingRecordingSchema = z.object({
	id: z.string(),
	appointmentId: z.string(),
	appointmentTitle: z.string(),
	fileObjectId: z.string(),
	mimeType: z.string(),
	linkedAt: z.string(),
	fileName: z.string(),
	sizeBytes: z.number().int().nonnegative().optional(),
	/** ISO timestamp when access ends (server-computed: access_until or linkedAt + 90 days). */
	accessUntil: z.string(),
	/** Open extension request status for this recording, if any. */
	extensionProofStatus: RecordingAccessExtensionProofStatusEnum.nullable().optional(),
	/**
	 * Which run of the appointment's meeting this was recorded in (1 = first meeting). A reschedule
	 * starts the next run, so its recordings are never mixed into the earlier run's segments.
	 */
	sessionRun: z.number().int().positive().optional(),
})

export const RecordingAccessExtensionSummarySchema = z.object({
	proofStatus: RecordingAccessExtensionProofStatusEnum,
	referenceNo: z.string().nullable(),
	proofSubmittedAt: z.string().nullable(),
	rejectionReason: z.string().nullable(),
	hasProof: z.boolean(),
})

export const CreateRecordingAccessExtensionInputSchema = z.object({
	appointmentId: z.string().min(1),
	/**
	 * Optional: the recording the request was started from. The extension and its price are per
	 * appointment and cover all of its recordings, whichever one is named here.
	 */
	fileObjectId: z.string().min(1).optional(),
})

export const RecordingAccessExtensionSchema = z.object({
	paymentIntentId: z.string(),
	appointmentId: z.string(),
	fileObjectId: z.string(),
	appointmentTitle: z.string(),
	fileName: z.string(),
	amountPhp: z.number().int().positive(),
	status: PaymentIntentStatusEnum,
	externalPayment: RecordingAccessExtensionSummarySchema,
	accessUntil: z.string().nullable(),
	createdAt: z.string(),
	confirmedAt: z.string().nullable(),
})

export const CreateRecordingAccessExtensionResultSchema = RecordingAccessExtensionSchema

export const RecordingAccessExtensionIntentIdSchema = z.object({
	paymentIntentId: z.string().min(1),
})

export const SubmitRecordingAccessExtensionProofInputSchema =
	RecordingAccessExtensionIntentIdSchema.extend({
		proofFileObjectId: z.string().min(1),
		referenceNo: z.string().trim().min(1).max(100),
	})

export const RejectRecordingAccessExtensionInputSchema =
	RecordingAccessExtensionIntentIdSchema.extend({
		reason: z.string().trim().min(1).max(500),
	})

export const RecordingAccessExtensionProofUrlSchema = z.object({
	url: z.string(),
	mimeType: z.string().nullable(),
})

export const AdminRecordingAccessExtensionFilterEnum = z.enum([
	"submitted",
	"awaiting_proof",
	"rejected",
	"confirmed",
	/** Paid requests that cannot be honoured (every recording already covered): refund by hand. */
	"needs_refund",
	/** Flagged requests an admin has already refunded ("Mark refunded"). */
	"refunded",
	"all",
])

export const AdminListRecordingAccessExtensionsInputSchema = z.object({
	status: AdminRecordingAccessExtensionFilterEnum.optional().default("submitted"),
	page: z.coerce.number().int().min(1).optional().default(1),
	pageSize: z.coerce.number().int().min(1).max(100).optional().default(20),
})

export const AdminRecordingAccessExtensionSchema = z.object({
	paymentIntentId: z.string(),
	userId: z.string(),
	userName: z.string().nullable(),
	userEmail: z.string().nullable(),
	appointmentId: z.string(),
	fileObjectId: z.string(),
	appointmentTitle: z.string(),
	fileName: z.string(),
	amountPhp: z.number().int().nonnegative(),
	status: PaymentIntentStatusEnum,
	proofStatus: AdminRecordingAccessExtensionProofStatusEnum,
	referenceNo: z.string().nullable(),
	proofSubmittedAt: z.string().nullable(),
	rejectionReason: z.string().nullable(),
	hasProof: z.boolean(),
	/** The client paid but nothing could be extended: flagged for a manual refund. */
	needsRefund: z.boolean(),
	needsRefundReason: z.string().nullable(),
	needsRefundFlaggedAt: z.string().nullable(),
	/** When an admin marked the flagged request as refunded (status becomes "refunded"). */
	refundResolvedAt: z.string().nullable(),
	createdAt: z.string(),
	confirmedAt: z.string().nullable(),
})

export const AdminListRecordingAccessExtensionsResultSchema = z.object({
	items: z.array(AdminRecordingAccessExtensionSchema),
	total: z.number().int().nonnegative(),
	page: z.number().int().min(1),
	pageSize: z.number().int().min(1),
})

export const ListMyRecordingAccessExtensionsResultSchema = z.object({
	items: z.array(RecordingAccessExtensionSchema),
})

export const LinkMeetingDocumentInputSchema = z
	.object({
		id: z.coerce.string(),
		fileObjectId: z.string().min(1),
		documentName: z.string().min(1).max(255),
		/** Instrument title from Document type dropdown (e.g. Affidavit of Loss) */
		documentType: z.string().min(1).max(255),
		enpDocumentTypeId: z.string().min(1).optional(),
		/** Notarization may be 0 when remarks explain the waiver. Consultation may use 0. */
		feePhp: z.number().int().nonnegative(),
		/** Required for a notarization whose fee is ₱0. Consultation uploads omit this. */
		feeRemarks: z.string().trim().max(500).optional(),
	})
	.strict()

export const CreateMeetingDocumentProjectInputSchema = z
	.object({
		id: z.coerce.string(),
		fileObjectId: z.string().min(1),
		/** 0 = waived. Omit to use the fee stored on the document. */
		feePhp: z.number().int().nonnegative().optional(),
		/** Required when `feePhp` is 0 and the document has no saved remarks. */
		feeRemarks: z.string().trim().max(500).optional(),
		/** Password for the completed signed PDF (DocOnChain `document_password`). */
		documentPassword: z.string().min(1).max(128).optional(),
	})
	.strict()

export const MeetingDocumentFileInputSchema = z
	.object({
		id: z.coerce.string(),
		fileObjectId: z.string().min(1),
	})
	.strict()

export const LinkMeetingRecordingInputSchema = z
	.object({
		id: z.coerce.string(),
		fileObjectId: z.string().min(1),
		fileName: z.string().min(1).max(255),
	})
	.strict()

export const DeleteMeetingRecordingInputSchema = z
	.object({
		id: z.coerce.string(),
		fileObjectId: z.string().min(1),
	})
	.strict()

export const UpdateMeetingDocumentFeeInputSchema = MeetingDocumentFileInputSchema.extend({
	feePhp: z.number().int().nonnegative(),
	/** Required rate or reason shown on the notarial book. */
	feeRemarks: z.string().trim().max(500).optional(),
})
	.strict()
	.superRefine((data, ctx) => {
		addNotarialFeeRemarksIssue(data.feeRemarks, ctx)
	})

export const DeleteMeetingDocumentResultSchema = z.object({
	ok: z.literal(true),
	fileObjectId: z.string(),
})

export const MeetingFeeBreakdownSchema = z.object({
	notarialFeePhp: z.number().int().nonnegative(),
	/** Flat session Qredits consumed (1 per signer); pass-through billed to the client in PHP. */
	qreditsConsumed: z.number().int().nonnegative().default(0),
	/** `qreditsConsumed × TOKEN_PHP_PER_TOKEN` — client-paid Qredit line. */
	qreditsFeePhp: z.number().int().nonnegative().default(0),
	convenienceFeePhp: z.number().int().nonnegative(),
	processingFeePhp: z.number().int().nonnegative(),
	vatPhp: z.number().int().nonnegative(),
	totalPhp: z.number().int().nonnegative(),
	/** AltPayNet MDR label shown beside processing fee (e.g. "QR Ph · ₱15 flat"). */
	processingFeeLabel: z.string().optional(),
})

/** e-Snapped e-invoice issued for an ENP quote (client pays through the emailed invoice). */
export const EsnappedInvoiceSummarySchema = z.object({
	paymentIntentId: z.string(),
	/** e-Snapped invoice number shown to the client, once created. */
	referenceNo: z.string().nullable(),
	/** Remote e-Snapped status (GENERATED, EMAIL_SENT, PAID, OVERDUE, CANCELLED, …). */
	status: z.string().nullable(),
	amountPhp: z.number().int().nonnegative(),
	dueDate: z.string().nullable(),
	/** Billeroo company name (ENP or firm) the invoice is issued on behalf of. */
	issuerName: z.string().nullable(),
	companyCode: z.string().nullable(),
	sentAt: z.string().nullable(),
	paidAt: z.string().nullable(),
	/** True while the invoice has not been emailed yet (created/sending or retrying). */
	issuing: z.boolean(),
	lastError: z.string().nullable(),
	/** e-Snapped hosted pay page for this invoice; null once paid/closed or when unknown. */
	paymentUrl: z.string().nullable(),
})

export const MeetingPaymentStatusSchema = z.object({
	appointmentId: z.string(),
	required: z.boolean(),
	totalFeePhp: z.number().int().nonnegative(),
	breakdown: MeetingFeeBreakdownSchema,
	paid: z.boolean(),
	paymentIntentId: z.string().nullable(),
	status: z
		.enum(["pending", "processing", "succeeded", "failed", "refunded", "cancelled"])
		.nullable(),
	qrCode: z.string().nullable(),
	checkoutUrl: z.string().nullable(),
	/** True when document fees changed after the QR was generated; client must refresh payment. */
	qrStale: z.boolean().optional(),
	/** Active or historical payment provider for meeting session fees. */
	paymentProvider: z
		.enum(["hitpay", "tlpe", "visa_src", "esnapped", "paymongo", "external", "cash"])
		.optional(),
	/** Present when the quote is billed through an e-Snapped e-invoice. */
	einvoice: EsnappedInvoiceSummarySchema.nullable().optional(),
	/** Present when the ENP asked to be paid directly (GCash, Maya, bank transfer). */
	externalPayment: ExternalQuotePaymentSummarySchema.nullable().optional(),
	/** True when quotes are paid through e-Snapped e-invoices (wallet quote payment disabled). */
	einvoiceEnabled: z.boolean().optional(),
	/** Unused leftover from HitPay sandbox; always omitted for new checkouts. */
	sandboxTestMode: z.boolean().optional(),
	/**
	 * When the ENP left `quotePaymentChannel` unset, the methods the client may choose.
	 * Empty/omitted when a channel is already locked.
	 */
	availablePaymentChannels: z.array(ClientSelectableQuotePaymentChannelEnum).optional(),
	/**
	 * True when this quote's ENP has an active, verified PayMongo child-account link.
	 * When false, PayMongo must not be selectable (it would settle in Quanby's account).
	 */
	enpPaymongoEnabled: z.boolean().optional(),
	/** True in local dev when TLPE test API is configured. */
	tlpeTestMode: z.boolean().optional(),
	/** TLPE brand label used for the active payment link, when known. */
	selectedPaymentBrand: z.string().nullable().optional(),
	/** Visa Click to Pay bootstrap when checkoutProcess is visa_click_to_pay. */
	visaSrcCheckout: z
		.object({
			intentId: z.string(),
			amountPhp: z.number().int().positive(),
			currency: z.string(),
			srcClientId: z.string(),
			srcDpaId: z.string(),
			srcCorrelationId: z.string(),
			consumerEmail: z.string().nullable(),
			consumerName: z.string().nullable(),
			devSimulate: z.boolean(),
			liveApi: z.boolean().optional(),
		})
		.nullable()
		.optional(),
	...PaymentSettlementFieldsSchema.shape,
	/** Reusable cancelled-booking token credit represented in token units. */
	reusableTokenCreditTokens: z.number().nonnegative().nullable().optional(),
	/** Exact PHP value reusable from cancelled bookings. */
	reusableTokenCreditPhp: z.number().int().nonnegative().nullable().optional(),
	/** Set when payment succeeded via cancelled-booking token credit. */
	paidWithTokenCreditPhp: z.number().int().nonnegative().nullable().optional(),
	/** Cancelled-booking token credit already applied to this quote (token units). */
	tokenCreditAppliedTokens: z.number().nonnegative().nullable().optional(),
	/** Exact PHP reduction already applied from cancelled-booking token credit. */
	tokenCreditAppliedPhp: z.number().int().nonnegative().nullable().optional(),
	/** Remaining online amount due after token credit apply (equals totalFeePhp when no credit applied). */
	amountDuePhp: z.number().int().nonnegative().optional(),
	/**
	 * Tokens required to fully cover `amountDuePhp` at ₱50/token (ceil).
	 * Present on booking-quote status for the tokens-only checkout path.
	 */
	tokensRequired: z.number().int().nonnegative().optional(),
	/** Client's current available token balance (same pool as Profile). */
	tokensAvailable: z.number().int().nonnegative().optional(),
	/**
	 * Deferred client cancellation / no-show fees billed on this quote (flat add-on, no MDR/VAT).
	 * Included in totalFeePhp / amountDuePhp for charging.
	 */
	outstandingCancellationFeePhp: z.number().int().nonnegative().optional(),
	/** Number of pending cancellation-fee debts included in outstandingCancellationFeePhp. */
	outstandingCancellationFeeCount: z.number().int().nonnegative().optional(),
	/** Set when fees were committed as cash, online, or a billing arrangement at quote acceptance. */
	bookingPaymentMethod: BookingPaymentMethodEnum.nullable().optional(),
	/** True while TLPE /sync runs in the background (status response is not blocked). */
	remoteSyncPending: z.boolean().optional(),
	/** True when dev payment simulation (skip real charge) is available for REN session fees. */
	devSimulateEnabled: z.boolean().optional(),
	/** The notary asked for another time block and the extension fee is not paid yet. */
	extensionPaymentPending: z.boolean().optional(),
	/**
	 * Extension fee already charged (per-block fee × granted blocks).
	 * REN: ₱50 × blocks. Consultation: quote fee × blocks.
	 */
	extensionFeePhp: z.number().int().nonnegative().optional(),
	/**
	 * Extra meeting-time fee still unpaid (after grant and/or while a request is open).
	 * Independent of `paid`, which stays true for the base quote.
	 */
	extensionFeeOwedPhp: z.number().int().nonnegative().optional(),
	/** Minutes added by one extension (REN 30; consultation = quoted duration). */
	extensionBlockMinutes: z.number().int().positive().optional(),
	/** Client PHP charged for one extension block (REN ₱50 or consultation quote fee). */
	extensionFeePerBlockPhp: z.number().int().nonnegative().optional(),
	/**
	 * ENP rejected the client's cash choice for extra time. The client should
	 * pick Pay cash or Pay externally again. Cleared once a new method is open.
	 */
	extensionCashRejected: z.boolean().optional(),
	/** Every succeeded session payment, including a later extension checkout. */
	sessionPayments: z
		.array(
			z.object({
				intentId: z.string(),
				amountPhp: z.number().int().nonnegative(),
				paidAt: z.string().datetime().nullable(),
				paymentOption: z.string().nullable(),
				referenceNo: z.string().nullable(),
				provider: z.string(),
				hasProof: z.boolean(),
				renMeetingExtension: z.boolean(),
			})
		)
		.optional(),
})

export const CreateMeetingPaymentResultSchema = MeetingPaymentStatusSchema.extend({
	paymentIntentId: z.string(),
	status: z.enum(["pending", "processing", "succeeded", "failed", "refunded", "cancelled"]),
})

export const TlpeBrandCheckoutProcessEnum = z.enum([
	"tlpe_hosted_checkout",
	"ewallet_redirect",
	"card_checkout",
	"easy_payment_link_selector",
	"visa_click_to_pay",
])

export const TlpeIntegrationProcessEnum = z.enum([
	"checkout",
	"direct_payment",
	"easy_payment_link",
])

export const TlpePaymentBrandSchema = z.object({
	code: z.string(),
	label: z.string(),
	image: z.string().url().optional(),
	checkoutProcess: TlpeBrandCheckoutProcessEnum,
	processSummary: z.string(),
	clientSteps: z.array(z.string()),
})

export const MeetingPaymentBrandsSchema = z.object({
	integrationProcess: TlpeIntegrationProcessEnum,
	brands: z.array(TlpePaymentBrandSchema),
})

export const CreateMeetingPaymentInputSchema = AppointmentIdSchema.extend({
	paymentOptionCode: z.string().min(1).optional(),
})

export const UpdateAppointmentStatusSchema = z.object({
	id: z.coerce.string(),
	status: AppointmentStatusEnum,
	declineReason: z.string().min(1).max(2000).optional(),
	/** Preset cancel/decline reason code when status is cancelled or declined. */
	reasonCode: z.string().min(1).max(64).optional(),
})

/** ENP reschedules per-signer IEN signing windows on a QuickSign appointment (live or pre-signed). */
export const RescheduleIenSignerSlotsSchema = AppointmentIdSchema.extend({
	sessionSignerSlots: RequiredSessionSignerSlotsSchema,
}).superRefine((data, ctx) => {
	const slotError = validateSessionSignerSlotsForReschedule(
		data.sessionSignerSlots,
		inferSessionSigningModeFromRoles(rolesFromSessionSignerSlots(data.sessionSignerSlots))
	)
	if (slotError) {
		ctx.addIssue({
			code: "custom",
			message: slotError,
			path: ["sessionSignerSlots"],
		})
	}
})

/** ENP reschedules Client/Witness meeting times on a confirmed REN (remote/hybrid) appointment. */
export const RescheduleRenSignerSlotsSchema = AppointmentIdSchema.extend({
	sessionSignerSlots: RequiredSessionSignerSlotsSchema,
}).superRefine((data, ctx) => {
	const slotError = validateSessionSignerSlotsForReschedule(
		data.sessionSignerSlots,
		inferSessionSigningModeFromRoles(rolesFromSessionSignerSlots(data.sessionSignerSlots))
	)
	if (slotError) {
		ctx.addIssue({
			code: "custom",
			message: slotError,
			path: ["sessionSignerSlots"],
		})
	}
})

/** ENP moves a consultation meeting to a new start time (single shared schedule). */
export const RescheduleConsultationSchema = AppointmentIdSchema.extend({
	scheduledAt: z.string().datetime({ offset: true }),
})

/** Client picks a new schedule. After payment, checkout of PHP 50 confirms it. */
export const ClientRescheduleSchema = AppointmentIdSchema.extend({
	scheduledAt: z.string().datetime({ offset: true }),
})

export const ClientRescheduleResultSchema = z.object({
	applied: z.boolean(),
	paymentRequired: z.boolean(),
	amountPhp: z.number().int(),
	paymentIntentId: z.string().nullable(),
	checkoutUrl: z.string().nullable(),
	message: z.string(),
})

export const FEE_REASON_REQUIRED_MESSAGE = "Choose a rate or reason."

export const FEE_OTHER_REMARKS_REQUIRED_MESSAGE = "Please add remarks for Other."

/** Missing rate or reason on a notarial quote line. */
export const FEE_REMARKS_REQUIRED_MESSAGE = FEE_REASON_REQUIRED_MESSAGE

export const FEE_REMARKS_MAX_LENGTH = 500

/** Fixed notarial-book remark when a positive-fee quote uses billing arrangement. */
export const NOTARIAL_FEE_RETAINER_REMARK =
	"Included in a retainer with no separate notarial charge"

/**
 * Stored value for the renamed Re-notarization option.
 * Keep this string unchanged so existing notarial-book rows still match.
 */
export const NOTARIAL_FEE_RENOTARIZATION_REASON = "Re-notarization after the notary’s own error"

/** UI-only option. Custom remarks are stored instead of this label. */
export const NOTARIAL_FEE_REASON_OTHER = "Other"

export const NOTARIAL_FEE_REASON_PRESETS = [
	"Standard Rate",
	"Discounted Rate",
	"Pro bono or legal aid",
	"Professional or family courtesy",
	NOTARIAL_FEE_RENOTARIZATION_REASON,
] as const

export type NotarialFeeReasonPreset = (typeof NOTARIAL_FEE_REASON_PRESETS)[number]

/** Rate or reason options shown on the ENP quote form. */
export const NOTARIAL_FEE_REASON_OPTIONS = [
	{ value: "Standard Rate", label: "Standard Rate" },
	{ value: "Discounted Rate", label: "Discounted Rate" },
	{ value: "Pro bono or legal aid", label: "Pro bono or legal aid" },
	{ value: "Professional or family courtesy", label: "Professional or family courtesy" },
	{ value: NOTARIAL_FEE_RENOTARIZATION_REASON, label: "Re-notarization" },
	{ value: NOTARIAL_FEE_REASON_OTHER, label: "Other" },
] as const

/** Historical ₱0 waiver presets. Stored values are unchanged. */
export const NOTARIAL_FEE_WAIVER_REASONS = [
	"Pro bono or legal aid",
	"Professional or family courtesy",
	NOTARIAL_FEE_RENOTARIZATION_REASON,
] as const

function canonicalizeFeeReasonKey(value: string): string {
	return value.trim().replace(/[\u2018\u2019\u201B]/g, "'")
}

const PRESET_BY_CANONICAL = new Map(
	NOTARIAL_FEE_REASON_PRESETS.map(preset => [canonicalizeFeeReasonKey(preset), preset])
)

export function matchNotarialFeeReasonPreset(
	value: string | null | undefined
): NotarialFeeReasonPreset | null {
	const trimmed = value?.trim() ?? ""
	if (!trimmed) return null
	return PRESET_BY_CANONICAL.get(canonicalizeFeeReasonKey(trimmed)) ?? null
}

export function isBareOtherFeeRemarks(value: string | null | undefined): boolean {
	return canonicalizeFeeReasonKey(value ?? "") === NOTARIAL_FEE_REASON_OTHER
}

/** Display label for a stored fee remark, including the renamed Re-notarization key. */
export function notarialFeeReasonDisplay(value: string | null | undefined): string {
	const trimmed = value?.trim() ?? ""
	if (!trimmed || isBareOtherFeeRemarks(trimmed)) return ""
	const preset = matchNotarialFeeReasonPreset(trimmed)
	if (preset === NOTARIAL_FEE_RENOTARIZATION_REASON) return "Re-notarization"
	return preset ?? trimmed
}

export function parseStoredNotarialFeeRemarks(value: string | null | undefined): {
	reason: NotarialFeeReasonPreset | typeof NOTARIAL_FEE_REASON_OTHER | ""
	remarks: string
} {
	const trimmed = value?.trim() ?? ""
	if (!trimmed) return { reason: "", remarks: "" }
	if (isBareOtherFeeRemarks(trimmed)) return { reason: NOTARIAL_FEE_REASON_OTHER, remarks: "" }
	const preset = matchNotarialFeeReasonPreset(trimmed)
	if (preset) return { reason: preset, remarks: "" }
	return { reason: NOTARIAL_FEE_REASON_OTHER, remarks: trimmed }
}

/** Blank remarks are stored as null. */
export function normalizeFeeRemarks(value: string | null | undefined): string | null {
	const trimmed = value?.trim() ?? ""
	return trimmed.length > 0 ? trimmed : null
}

/**
 * Remarks stored on a new notarization quote line.
 * Both ₱0 and charged lines keep a trimmed remark when the ENP provided one.
 * The bare "Other" token is not persisted; consultation quotes still normalize only.
 */
export function persistedNotarialQuoteFeeRemarks(input: {
	feePhp: number
	feeRemarks?: string | null
	isConsultation: boolean
}): string | null {
	void input.feePhp
	void input.isConsultation
	const trimmed = normalizeFeeRemarks(input.feeRemarks)
	if (!trimmed || isBareOtherFeeRemarks(trimmed)) return null
	return matchNotarialFeeReasonPreset(trimmed) ?? trimmed
}

/** Validation message for a required notarial rate or reason. Consultations skip this. */
export function validateNotarialFeeRemarks(input: {
	feeRemarks?: string | null
	isConsultation?: boolean
}): string | null {
	if (input.isConsultation) return null
	const trimmed = input.feeRemarks?.trim() ?? ""
	if (!trimmed) return FEE_REASON_REQUIRED_MESSAGE
	if (isBareOtherFeeRemarks(trimmed)) return FEE_OTHER_REMARKS_REQUIRED_MESSAGE
	return null
}

function addNotarialFeeRemarksIssue(feeRemarks: string | null | undefined, ctx: z.RefinementCtx) {
	const message = validateNotarialFeeRemarks({ feeRemarks })
	if (!message) return
	ctx.addIssue({
		code: "custom",
		message,
		path: ["feeRemarks"],
	})
}

const BookingQuoteLineItemBaseSchema = z.object({
	fileObjectId: z.string().min(1),
	notarizationType: AppointmentNotarizationTypeEnum,
	feePhp: z.number().int().nonnegative(),
	/** Rate or reason shown on every notarial book row. Required for notarization quotes. */
	feeRemarks: z.string().trim().max(FEE_REMARKS_MAX_LENGTH).optional(),
	enpDocumentTypeId: z.string().min(1).optional(),
	/** ENP sets per document: live = unsigned, pre_signed = signed. */
	signingMode: SigningModeEnum.optional(),
	/** ENP sets per document: total signers for this instrument (includes ENP + principal + co-signers). */
	expectedSessionSignerCount: ExpectedSessionSignerCountSchema.optional(),
	/** ENP sets the role for each expected session signer. */
	sessionSignerRoles: SessionSignerRolesSchema.optional(),
	/** Preferred: role + schedule per signer (Send Quote). */
	sessionSignerSlots: RequiredSessionSignerSlotsSchema.optional(),
	/**
	 * Document review quotes: purpose of notarization for this document, entered by the ENP
	 * on Send quote. Empty string clears it. Omitted keeps the stored (client-entered) value.
	 */
	purposeOfNotarization: z.string().trim().max(255).optional(),
	/** Free-text instrument name when ENP classifies without a catalog entry. */
	documentType: z.string().min(1).max(255).optional(),
	/** ENP/secretary must explicitly confirm the selected document type before quoting. */
	documentTypeConfirmed: z.boolean().optional(),
	/** ENP/secretary must explicitly confirm the selected signing status before quoting. */
	signingStatusConfirmed: z.boolean().optional(),
	/**
	 * ENP overrides of each client signing party's status (by party index).
	 * Used on multi-party pre-signed documents so the ENP can flip Pre-signed ↔ Unsigned
	 * before sending the quote. Omitted when unchanged or not applicable.
	 */
	partySigningStatuses: z
		.array(
			z.object({
				/**
				 * Null is a length-aligned placeholder for a requester-only uploader
				 * who does not sign (no Pre-signed / Unsigned invent).
				 */
				signingStatus: z.enum(["pre_signed", "to_sign"]).nullable(),
				/** Kept when marking Pre-signed again after a To-sign flip in the same quote. */
				signedAt: z.string().trim().nullable().optional(),
				signedLocation: z.string().trim().nullable().optional(),
			})
		)
		.optional(),
	/**
	 * Document review quotes: the signers the ENP confirmed for this document (names and
	 * emails), replacing the client's list. Omitted keeps the client's signers unchanged.
	 * Booking quotes ignore it.
	 */
	signingParties: QuoteSigningPartiesSchema.optional(),
	/** Number of eDST stamps to affix on this document. ENP chooses how many are needed. */
	edstCount: EdstCountSchema.optional().default(0),
	/**
	 * Preferred: shared BIR amount + ATC for the instrument (usually one row). Stamp quantity
	 * stays in `edstCount`. When multiple rows are sent, amount = sum and ATC = first.
	 */
	edstStamps: EdstStampsSchema.optional(),
	/** Whole pesos paid for the stamps (sum). Legacy single total when `edstStamps` is omitted. */
	edstAmountPhp: z.number().int().positive().max(999_999_999).optional(),
	/** BIR ATC code. Legacy single code when `edstStamps` is omitted. */
	edstAtcCode: z
		.string()
		.trim()
		.toUpperCase()
		.min(1)
		.max(EDST_ATC_CODE_MAX_LENGTH)
		.regex(/^[A-Z0-9]+$/, "ATC code must be letters and numbers")
		.optional(),
})

function refineBookingQuoteLineItem(
	data: z.infer<typeof BookingQuoteLineItemBaseSchema>,
	ctx: z.RefinementCtx,
	requireEdst: boolean
) {
	const stampList = data.edstStamps ?? []
	const edstCount =
		data.edstCount !== undefined && data.edstCount > 0
			? data.edstCount
			: stampList.length > 0
				? stampList.length
				: 0
	if (requireEdst && notarialActRequiresEdst(data.notarizationType) && edstCount < 1) {
		ctx.addIssue({
			code: "custom",
			message: EDST_REQUIRED_FOR_ACT_MESSAGE,
			path: ["edstCount"],
		})
	}
	if (stampList.length > 0) {
		// One shared amount/ATC covers any stamp quantity. Only enforce 1:1 when callers
		// still send a distinct row per stamp.
		if (
			stampList.length > 1 &&
			data.edstCount !== undefined &&
			data.edstCount !== stampList.length
		) {
			ctx.addIssue({
				code: "custom",
				message: "eDST stamp count must match the number of stamp amount/ATC rows.",
				path: ["edstCount"],
			})
		}
		for (const [index, stamp] of stampList.entries()) {
			if (!stamp.amountPhp || stamp.amountPhp <= 0) {
				ctx.addIssue({
					code: "custom",
					message: "Enter the eDST amount paid.",
					path: ["edstStamps", index, "amountPhp"],
				})
			}
			if (!stamp.atcCode) {
				ctx.addIssue({
					code: "custom",
					message: "Enter the eDST ATC code.",
					path: ["edstStamps", index, "atcCode"],
				})
			}
		}
	} else if (edstCount > 0) {
		if (data.edstAmountPhp === undefined) {
			ctx.addIssue({
				code: "custom",
				message: "Enter the eDST amount paid.",
				path: ["edstAmountPhp"],
			})
		}
		if (!data.edstAtcCode) {
			ctx.addIssue({
				code: "custom",
				message: "Enter the eDST ATC code.",
				path: ["edstAtcCode"],
			})
		}
	}
	const signingMode = data.signingMode ?? "live"
	const slots = data.sessionSignerSlots
	if (slots && slots.length > 0) {
		const slotError = validateSessionSignerSlots(slots, signingMode)
		if (slotError) {
			ctx.addIssue({
				code: "custom",
				message: slotError,
				path: ["sessionSignerSlots"],
			})
		}
		if (
			data.expectedSessionSignerCount !== undefined &&
			data.expectedSessionSignerCount !== slots.length
		) {
			ctx.addIssue({
				code: "custom",
				message: "expectedSessionSignerCount must match sessionSignerSlots length",
				path: ["expectedSessionSignerCount"],
			})
		}
		if (data.sessionSignerRoles) {
			const derived = rolesFromSessionSignerSlots(slots)
			if (
				data.sessionSignerRoles.length !== derived.length ||
				data.sessionSignerRoles.some((role, index) => role !== derived[index])
			) {
				ctx.addIssue({
					code: "custom",
					message: "sessionSignerRoles must match sessionSignerSlots roles",
					path: ["sessionSignerRoles"],
				})
			}
		}
		return
	}

	const roles = data.sessionSignerRoles
	if (!roles) return

	const roleError = validateSessionSignerRolesForSigningMode(roles, signingMode)
	if (roleError) {
		ctx.addIssue({
			code: "custom",
			message: roleError,
			path: ["sessionSignerRoles"],
		})
	}

	if (
		data.expectedSessionSignerCount !== undefined &&
		data.expectedSessionSignerCount !== roles.length
	) {
		ctx.addIssue({
			code: "custom",
			message: "expectedSessionSignerCount must match sessionSignerRoles length",
			path: ["expectedSessionSignerCount"],
		})
	}
}

const refineQuoteFeeRemarks = (
	data: z.infer<typeof BookingQuoteLineItemBaseSchema>,
	ctx: z.RefinementCtx
) => {
	addNotarialFeeRemarksIssue(data.feeRemarks, ctx)
}

/** Notarization booking/review lines — a rate or reason is always required. */
export const BookingQuoteLineItemSchema = BookingQuoteLineItemBaseSchema.superRefine((data, ctx) =>
	refineBookingQuoteLineItem(data, ctx, true)
).superRefine(refineQuoteFeeRemarks)

/**
 * Booking send path: purpose is known only from the appointment row.
 * A rate or reason for notarization is enforced in AppointmentsService.sendBookingQuote;
 * consultation quotes never require notarization remarks.
 */
export const SendBookingQuoteLineItemSchema = BookingQuoteLineItemBaseSchema.superRefine(
	(data, ctx) => refineBookingQuoteLineItem(data, ctx, true)
)

/** Consultation documents are not notarized instruments and never require eDST stamps or ₱0 fee remarks. */
export const ConsultationQuoteLineItemSchema = BookingQuoteLineItemBaseSchema.superRefine(
	(data, ctx) => refineBookingQuoteLineItem(data, ctx, false)
)

export const SendBookingQuoteSchema = AppointmentIdSchema.extend({
	notes: z.string().max(2000).optional(),
	/** Optional. Shown in the client notice when the quoted fee is above ₱0. */
	secretaryName: z.string().trim().max(120).default(""),
	/** Optional. Shown in the client notice when the quoted fee is above ₱0. */
	secretaryPhone: z.string().trim().max(40).default(""),
	lineItems: z.array(SendBookingQuoteLineItemSchema).min(1),
	/** ENP opt-in for REN room recording (requires their tab/screen share). */
	enpRecordingRequested: z.boolean().default(false).optional(),
	/**
	 * Optional. Omit so the client picks among the ENP's available methods.
	 * ₱0 quotes are stored as `waived` by the server when omitted.
	 */
	paymentChannel: QuotePaymentChannelEnum.optional(),
	/** Required when `paymentChannel` is `external`. */
	externalPayment: ExternalPaymentDetailsSchema.optional(),
	/**
	 * Required when every line fee is ₱0. The amount the client already paid
	 * outside QLegal. It is not added to the platform total.
	 * Not allowed with `billing_arrangement` (company monthly retainer only).
	 */
	externalPaidFeePhp: z.number().int().positive().optional(),
	/** Required when `paymentChannel` is `billing_arrangement`. */
	billingCompanyId: z.string().trim().min(1).optional(),
})
	.superRefine(refineQuotePaymentChannel)
	.superRefine(refineExternalPaidFeeForQuote)
	.superRefine(refineBillingArrangementPlatformFee)
	.superRefine(refineWaivedNotarialFee)

export const SelectBookingQuotePaymentChannelSchema = AppointmentIdSchema.extend({
	paymentChannel: ClientSelectableQuotePaymentChannelEnum,
})

export const DeclineBookingQuoteSchema = AppointmentIdSchema.extend({
	declineReason: z.string().min(1).max(2000),
})

export const CancelAppointmentSchema = AppointmentIdSchema.extend({
	reason: z.string().min(1).max(2000),
	/** Preset cancel reason code (e.g. schedule_conflict); defaults to other when omitted. */
	reasonCode: z.string().min(1).max(64).optional(),
})

export const GetClientCancelPreviewInputSchema = AppointmentIdSchema

export const DecideAppointmentReassignmentInputSchema = AppointmentIdSchema.extend({
	proposalId: z.string().min(1),
	reason: z.string().trim().max(1000).optional(),
})

export const SigningScreenShareTargetKindSchema = z.enum(["document", "enb_entry"])
export const SigningScreenShareSignerRoleSchema = z.enum(["notary", "principal", "witness", "enp"])

export const GetSigningScreenShareStatusSchema = AppointmentIdSchema.extend({
	targetKind: SigningScreenShareTargetKindSchema,
	targetId: z.string().min(1),
	signerRole: SigningScreenShareSignerRoleSchema,
})

export const AcknowledgeSigningScreenShareSchema = GetSigningScreenShareStatusSchema.extend({
	screenShareActive: z.literal(true),
})

export const SigningScreenShareStatusSchema = z.object({
	required: z.boolean(),
	acknowledged: z.boolean(),
	acknowledgedAt: z.string().nullable(),
	targetKind: SigningScreenShareTargetKindSchema,
	targetId: z.string(),
	signerRole: SigningScreenShareSignerRoleSchema,
})

export const AcceptBookingQuoteSchema = AppointmentIdSchema.extend({
	paymentMethod: BookingPaymentMethodEnum.optional(),
})

export const GetBookingQuotePaymentStatusInputSchema = AppointmentIdSchema.extend({
	paymentOptionCode: z.string().min(1).optional(),
	/** Bypass TLPE sync throttle after AltPayNet browser return. */
	syncFromRemote: z.coerce.boolean().optional(),
	/** TLPE gateway transaction id from hosted checkout return URL. */
	tlpeTransactionId: z.string().min(1).max(255).optional(),
})

export const SubmitExternalQuotePaymentSchema = AppointmentIdSchema.extend({
	proofFileObjectId: z.string().min(1),
	referenceNo: z.string().trim().min(1).max(100),
})

export const ConfirmExternalQuotePaymentSchema = AppointmentIdSchema

export const RejectExternalQuotePaymentSchema = AppointmentIdSchema.extend({
	reason: z.string().trim().min(1).max(500),
})

export const SetQuotePaymentDeadlineSchema = AppointmentIdSchema.extend({
	durationMinutes: z
		.number()
		.int()
		.min(QUOTE_PAYMENT_DEADLINE_MIN_MINUTES)
		.max(QUOTE_PAYMENT_DEADLINE_MAX_MINUTES),
})

export const SetQuotePaymentDeadlineResultSchema = z.object({
	quoteExpiresAt: z.string(),
})

export const GetExternalQuotePaymentProofUrlSchema = AppointmentIdSchema.extend({
	intentId: z.string().min(1).optional(),
})

export const ExternalQuotePaymentProofUrlSchema = z.object({
	url: z.string(),
	mimeType: z.string().nullable(),
})

export const CreateBookingQuotePaymentInputSchema = AppointmentIdSchema.extend({
	paymentOptionCode: z.string().min(1).optional(),
})

export const VisaSrcIdentityLookupInputSchema = AppointmentIdSchema.extend({
	email: z.string().email(),
})

export const VisaSrcIdentityLookupResultSchema = z.object({
	consumerPresent: z.boolean(),
	idLookupSessionId: z.string().nullable().optional(),
})

export const VisaSrcInitiateValidationInputSchema = AppointmentIdSchema.extend({
	email: z.string().email(),
	idLookupSessionId: z.string().min(1).optional(),
})

export const VisaSrcInitiateValidationResultSchema = z.object({
	idValidationSessionId: z.string().nullable(),
	maskedValidationChannel: z.string().nullable().optional(),
})

export const VisaSrcCompleteValidationInputSchema = AppointmentIdSchema.extend({
	idValidationSessionId: z.string().min(1),
	otp: z.string().min(4).max(12),
})

export const VisaSrcCompleteValidationResultSchema = z.object({
	idToken: z.string().nullable(),
})

export const VisaSrcPrepareProfileInputSchema = AppointmentIdSchema.extend({
	srcCorrelationId: z.string().min(1),
	idToken: z.string().min(1),
})

export const VisaSrcMaskedCardSchema = z.object({
	srcDigitalCardId: z.string(),
	panLastFour: z.string().optional(),
	presentationName: z.string().optional(),
})

export const VisaSrcPrepareProfileResultSchema = z.object({
	srcCorrelationId: z.string(),
	maskedCards: z.array(VisaSrcMaskedCardSchema),
})

export const VisaSrcCardDetailsInputSchema = z.object({
	primaryAccountNumber: z.string().min(12).max(19),
	panExpirationMonth: z.string().min(1).max(2),
	panExpirationYear: z.string().min(2).max(4),
	cardSecurityCode: z.string().min(3).max(4),
	cardholderFullName: z.string().min(2).max(120),
})

export const VisaSrcEnrollCardInputSchema = AppointmentIdSchema.extend({
	intentId: z.string().min(1),
	srcCorrelationId: z.string().min(1),
	email: z.string().email(),
	card: VisaSrcCardDetailsInputSchema,
	acceptedTerms: z.literal(true),
})

export const VisaSrcEnrollCardResultSchema = z.object({
	srcDigitalCardId: z.string(),
	panLastFour: z.string().optional(),
	presentationName: z.string().optional(),
	pendingEvents: z.array(z.string()).optional(),
})

export const VisaSrcCheckoutInputSchema = AppointmentIdSchema.extend({
	intentId: z.string().min(1),
	srcCorrelationId: z.string().min(1),
	srcDigitalCardId: z.string().min(1).optional(),
	assuranceData: BoundedJsonRecordSchema.optional(),
})

export const VisaSrcCheckoutResultSchema = z.object({
	status: z.enum(["ready", "step_up_required"]),
	stepUpAuth: z
		.object({
			uri: z.string().url(),
			uriType: z.string().optional(),
		})
		.nullable()
		.optional(),
	checkoutPayload: BoundedJsonRecordSchema.optional(),
})

export const CompleteVisaSrcPaymentInputSchema = AppointmentIdSchema.extend({
	intentId: z.string().min(1),
	srcCorrelationId: z.string().min(1),
	checkoutPayload: BoundedJsonRecordSchema.optional(),
	srcDigitalCardId: z.string().min(1).optional(),
	maskedPanLastFour: z.string().min(4).max(4).optional(),
	assuranceData: BoundedJsonRecordSchema.optional(),
})

export const CompleteVisaSrcPaymentResultSchema = z.object({
	approved: z.boolean(),
	paymentIntentId: z.string(),
	status: z.enum(["pending", "processing", "succeeded", "failed", "refunded", "cancelled"]),
})

/** Same shape as meeting payment status — used while quote is open. */
export const BookingQuotePaymentStatusSchema = MeetingPaymentStatusSchema
export const CreateBookingQuotePaymentResultSchema = CreateMeetingPaymentResultSchema

export const DirectorySearchSchema = z.object({
	city: z.string().max(APPOINTMENT_DIRECTORY_CITY_MAX_LENGTH).optional(),
	notarizationType: AppointmentNotarizationTypeEnum.optional(),
	maxBaseFee: z.coerce.number().int().nonnegative().optional(),
	sessionMode: AppointmentSessionModeEnum.optional(),
	/** `lawyers` = Find a Lawyer (course-completed, not yet commissioned). */
	listing: z.enum(["notaries", "lawyers"]).optional(),
	/** `consultation` lists course-completed lawyers and certified professionals who offer consultations. */
	purpose: z.enum(["consultation", "notarization"]).optional(),
})

/**
 * One row of the public ENP / lawyer directory. `searchDirectory` is open to anonymous callers, so
 * this is an explicit allow-list of what may be shown publicly. It has NO contact details: the
 * ENP's email is never part of it (and zod strips any unlisted key from the response).
 */
export const NotaryDirectoryEntrySchema = z.object({
	id: z.string(),
	firstName: z.string(),
	lastName: z.string(),
	city: z.string(),
	province: z.string(),
	specializations: z.array(AppointmentNotarizationTypeEnum),
	/** Areas of law the ENP practices (e.g. Corporate Law). */
	legalSpecializations: z.array(z.string()).optional(),
	/** Short biography from the lawyer or ENP profile. */
	bionote: z.string().nullable().optional(),
	/** ENP payment and cancellation policy. Null when the ENP has not written one. */
	paymentCancellationPolicy: z.string().nullable().optional(),
	baseFee: z.number().int().nonnegative(),
	availableModes: z.array(AppointmentSessionModeEnum),
	rating: z.number(),
	reviewCount: z.number().int().nonnegative(),
	/** Live presence from WebSocket heartbeat (within 3 minutes). */
	isOnline: z.boolean(),
	/** Profile photo from the user account when set. */
	avatarUrl: z.string().nullable(),
	/**
	 * `enp` = Superadmin-approved commission certificate and an open commission (can notarize);
	 * `lawyer` = course done, cannot notarize yet. Optional for older cached payloads.
	 */
	kind: z.enum(["enp", "lawyer"]).optional(),
	/**
	 * T-014: the ENP's enterprise (firm) name, for grouping a client's ENP pool in the firm
	 * workspace. Null for marketplace (personal) ENPs. Never an email.
	 */
	enterpriseName: z.string().nullable().optional(),
	/** T-014: the ENP's enterprise (firm) id, for grouping. Null for marketplace ENPs. */
	enterpriseId: z.string().nullable().optional(),
})

/** Which weekly schedule a booking should read. */
export const AvailabilityPurposeSchema = z.enum(["notarization", "consultation"])

/** Firm client: list bookable open slots for an offline firm ENP. */
export const ListEnpOpenSlotsInputSchema = z.object({
	enpId: z.string().min(1),
	/** Inclusive window start (ISO). Defaults applied server-side when omitted. */
	from: z.string().datetime({ offset: true }).optional(),
	/** Exclusive window end (ISO). Capped to 14 days from `from`. */
	to: z.string().datetime({ offset: true }).optional(),
	/**
	 * Notarization reads the notarization week. Consultation reads its own week once saved,
	 * and the notarization week until then.
	 */
	purpose: AvailabilityPurposeSchema.optional(),
	/**
	 * Notarization only: which schedule lane to hide holds for.
	 * `in_person` ignores REN/hybrid holds; `remote`/`hybrid` ignore IEN holds.
	 * Defaults to remote when purpose is notarization.
	 */
	sessionMode: z.enum(["remote", "in_person", "hybrid"]).optional(),
})

export const ListEnpOpenSlotsResultSchema = z.object({
	enpId: z.string(),
	timeZone: z.string(),
	slotDurationMinutes: z.number().int().positive(),
	slots: z.array(z.string().datetime({ offset: true })),
})

/** Local calendar date key `YYYY-MM-DD`. */
export const EnpAvailabilityDateKeySchema = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD")

/**
 * Signed-in ENP: opaque busy/hold windows for one Manila calendar day.
 * Times only — no client names or document titles.
 */
export const ListMyEnpBusyHoldsInputSchema = z.object({
	/** Manila calendar day (`YYYY-MM-DD`). */
	date: EnpAvailabilityDateKeySchema,
	/**
	 * Notarization lane filter. When set, same-lane holds (+ consultation) are returned.
	 * Omit to include every QLegal hold on the day.
	 */
	sessionMode: z.enum(["remote", "in_person", "hybrid"]).optional(),
	/** Exclude proposed slots from this review (the quote being edited). */
	excludeReviewId: z.string().min(1).optional(),
})

export const EnpBusyHoldIntervalSchema = z.object({
	start: z.string().datetime({ offset: true }),
	end: z.string().datetime({ offset: true }),
})

export const ListMyEnpBusyHoldsResultSchema = z.object({
	date: EnpAvailabilityDateKeySchema,
	timeZone: z.string(),
	holds: z.array(EnpBusyHoldIntervalSchema),
})

/**
 * Signed-in client: opaque busy/hold windows for one Manila day.
 * Times only — no client names or document titles.
 * With `inviteToken`: QR/personal invite path. Without: same-firm/bookable ENP gate
 * (directory / Book Notarization upload).
 */
export const ListEnpBusyHoldsInputSchema = z.object({
	enpId: z.string().min(1),
	/** Manila calendar day (`YYYY-MM-DD`). */
	date: EnpAvailabilityDateKeySchema,
	/** ENP client-join or personal-client-join invite token from the QR link. */
	inviteToken: z.string().min(1).optional(),
	/**
	 * Notarization lane filter. When set, same-lane holds (+ consultation) are returned.
	 * Omit to include every QLegal hold on the day.
	 */
	sessionMode: z.enum(["remote", "in_person", "hybrid"]).optional(),
})

/** Same opaque result shape as the ENP-self busy-holds route. */
export const ListEnpBusyHoldsResultSchema = ListMyEnpBusyHoldsResultSchema

/** 24h clock `HH:mm` on a 30-minute grid. */
export const EnpAvailabilityTimeSchema = z
	.string()
	.regex(/^([01]\d|2[0-3]):(00|30)$/, "Expected HH:mm on a 30-minute step")

export const EnpAvailabilityDaysSchema = z
	.record(EnpAvailabilityDateKeySchema, z.array(EnpAvailabilityTimeSchema).max(48))
	.refine(days => Object.keys(days).length <= 60, {
		message: "Update at most 60 days at a time",
	})

/**
 * Patch map for updating availability.
 * `null` removes that date override (blank again). `[]` = Off. Non-empty = Open.
 */
export const EnpAvailabilityDaysPatchSchema = z
	.record(EnpAvailabilityDateKeySchema, z.array(EnpAvailabilityTimeSchema).max(48).nullable())
	.refine(days => Object.keys(days).length <= 60, {
		message: "Update at most 60 days at a time",
	})

/** Weekday key: `"0"` Sunday … `"6"` Saturday. */
export const EnpAvailabilityWeekdaySchema = z.enum(["0", "1", "2", "3", "4", "5", "6"])

/** Recurring weekly schedule — open times per weekday (empty array = closed that day every week). */
export const EnpWeeklyAvailabilitySchema = z.record(
	EnpAvailabilityWeekdaySchema,
	z.array(EnpAvailabilityTimeSchema).max(48)
)

export const GetMyEnpAvailabilityInputSchema = z.object({
	/** Inclusive local date range start (`YYYY-MM-DD`). */
	fromDate: EnpAvailabilityDateKeySchema,
	/** Inclusive local date range end (`YYYY-MM-DD`). */
	toDate: EnpAvailabilityDateKeySchema,
})

export const GetMyEnpAvailabilityResultSchema = z.object({
	/** True when the ENP has saved any schedule (date map and/or weekly template). */
	configured: z.boolean(),
	timeZone: z.string(),
	slotDurationMinutes: z.number().int().positive(),
	/**
	 * Explicit notarization date overrides in the requested window.
	 * Empty array = day closed. Missing key = blank (not bookable for clients).
	 */
	days: z.record(EnpAvailabilityDateKeySchema, z.array(EnpAvailabilityTimeSchema)),
	/**
	 * Explicit consultation date overrides in the requested window.
	 * Empty array = day closed. Missing key = blank (not bookable for clients).
	 */
	consultationDays: z.record(EnpAvailabilityDateKeySchema, z.array(EnpAvailabilityTimeSchema)),
	/**
	 * Resolved notarization hours clients see for each date in the window.
	 * Only explicit saved dates are open; unset dates are empty (closed).
	 */
	effectiveDays: z.record(EnpAvailabilityDateKeySchema, z.array(EnpAvailabilityTimeSchema)),
	/**
	 * Resolved consultation hours clients see for each date in the window.
	 * Uses consultation date overrides when that map was saved; otherwise
	 * notarization date overrides. Unset dates are empty (closed).
	 */
	effectiveConsultationDays: z.record(
		EnpAvailabilityDateKeySchema,
		z.array(EnpAvailabilityTimeSchema)
	),
	/**
	 * Recurring weekly template for the editor (does not auto-fill unset dates for booking).
	 * When unset, this is the Mon–Fri 09:00–17:00 starter template.
	 */
	weekly: EnpWeeklyAvailabilitySchema,
	/** True once the ENP saved a weekly schedule template. */
	weeklyConfigured: z.boolean(),
	/**
	 * Consultation week. When `consultationWeeklyConfigured` is false this mirrors the
	 * notarization week so the editor can start from those hours.
	 */
	consultationWeekly: EnpWeeklyAvailabilitySchema,
	/** True once a consultation week has been saved separately from notarization. */
	consultationWeeklyConfigured: z.boolean(),
})

export const UpdateMyEnpAvailabilitySchema = z
	.object({
		/**
		 * Merge into the notarization schedule.
		 * Use `null` for a date to clear the override (blank cell again).
		 */
		days: EnpAvailabilityDaysPatchSchema.optional(),
		/**
		 * Merge into the consultation schedule.
		 * Use `null` for a date to clear the override (blank cell again).
		 */
		consultationDays: EnpAvailabilityDaysPatchSchema.optional(),
		/** Replace the recurring notarization week template. */
		weekly: EnpWeeklyAvailabilitySchema.optional(),
		/** Replace the recurring consultation week template. */
		consultationWeekly: EnpWeeklyAvailabilitySchema.optional(),
	})
	.refine(
		input =>
			input.days !== undefined ||
			input.consultationDays !== undefined ||
			input.weekly !== undefined ||
			input.consultationWeekly !== undefined,
		{
			message: "Provide days, consultationDays, weekly, or consultationWeekly",
		}
	)

export const UpdateMyEnpAvailabilityResultSchema = GetMyEnpAvailabilityResultSchema

export const ResolveBookingInviteInputSchema = z.object({
	token: z.string().min(16),
})

export const ResolvedBookingInviteSchema = z.object({
	enpId: z.string(),
	firstName: z.string(),
	lastName: z.string(),
	city: z.string(),
	province: z.string(),
})

export const RotateBookingInviteResponseSchema = z.object({
	token: z.string(),
	expiresAt: z.string(),
})

/** Pending IEN QuickSign document signature for the current user (principal or witness). */
export const PendingPrincipalIenQuicksignSchema = z.object({
	appointmentId: z.string(),
	documentFileId: z.string(),
	documentTitle: z.string(),
	enpName: z.string(),
	scheduledAt: z.string(),
	signerRole: z.enum(["principal", "witness"]),
	/** True after the ENP has sent this signer's IEN document signing link. */
	signingLinksSent: z.boolean(),
	/** True when prior signers in the turn order have finished and the schedule window is open (links may already be in Messages). */
	canSignNow: z.boolean(),
	/** When set and in the future, Continue stays disabled until this ISO time (minus lead is already applied server-side). */
	availableAt: z.string().datetime().nullable().optional(),
	appointmentStatus: AppointmentStatusEnum,
})

export const ListPendingPrincipalIenQuicksignResponseSchema = z.object({
	items: z.array(PendingPrincipalIenQuicksignSchema),
})

export type AppointmentBookedDocumentType = z.infer<typeof AppointmentBookedDocumentTypeSchema>
export type AppointmentAttachment = z.infer<typeof AppointmentAttachmentSchema>
export type MeetingRecording = z.infer<typeof MeetingRecordingSchema>
export type RecordingAccessExtensionProofStatus = z.infer<
	typeof RecordingAccessExtensionProofStatusEnum
>
export type AdminRecordingAccessExtensionProofStatus = z.infer<
	typeof AdminRecordingAccessExtensionProofStatusEnum
>
export type RecordingAccessExtensionSummary = z.infer<typeof RecordingAccessExtensionSummarySchema>
export type RecordingAccessExtension = z.infer<typeof RecordingAccessExtensionSchema>
export type CreateRecordingAccessExtensionInput = z.infer<
	typeof CreateRecordingAccessExtensionInputSchema
>
export type SubmitRecordingAccessExtensionProofInput = z.infer<
	typeof SubmitRecordingAccessExtensionProofInputSchema
>
export type RejectRecordingAccessExtensionInput = z.infer<
	typeof RejectRecordingAccessExtensionInputSchema
>
export type RecordingAccessExtensionProofUrl = z.infer<
	typeof RecordingAccessExtensionProofUrlSchema
>
export type AdminRecordingAccessExtensionFilter = z.infer<
	typeof AdminRecordingAccessExtensionFilterEnum
>
export type AdminListRecordingAccessExtensionsInput = z.infer<
	typeof AdminListRecordingAccessExtensionsInputSchema
>
export type AdminRecordingAccessExtension = z.infer<typeof AdminRecordingAccessExtensionSchema>
export type AdminListRecordingAccessExtensionsResult = z.infer<
	typeof AdminListRecordingAccessExtensionsResultSchema
>
export type ListMyRecordingAccessExtensionsResult = z.infer<
	typeof ListMyRecordingAccessExtensionsResultSchema
>
export type MeetingDocumentTypePreset = z.infer<typeof MeetingDocumentTypePresetEnum>
export type Appointment = z.infer<typeof AppointmentSchema>
export type AppointmentReassignmentProposal = z.infer<typeof AppointmentReassignmentProposalSchema>
export type DecideAppointmentReassignmentInput = z.infer<
	typeof DecideAppointmentReassignmentInputSchema
>
export type ClientSavedPaymentCredit = z.infer<typeof ClientSavedPaymentCreditSchema>
export type ClientPendingCancellationFee = z.infer<typeof ClientPendingCancellationFeeSchema>
export type AppointmentListResponse = z.infer<typeof AppointmentListResponseSchema>
export type AppointmentStatusCounts = z.infer<typeof AppointmentStatusCountsSchema>
export type CreateAppointment = z.infer<typeof CreateAppointmentSchema>
export type UpdateAppointmentStatus = z.infer<typeof UpdateAppointmentStatusSchema>
export type RescheduleIenSignerSlots = z.infer<typeof RescheduleIenSignerSlotsSchema>
export type RescheduleRenSignerSlots = z.infer<typeof RescheduleRenSignerSlotsSchema>
export type RescheduleConsultation = z.infer<typeof RescheduleConsultationSchema>
export type ClientReschedule = z.infer<typeof ClientRescheduleSchema>
export type ClientRescheduleResult = z.infer<typeof ClientRescheduleResultSchema>
export type BookingQuoteLineItem = z.infer<typeof BookingQuoteLineItemSchema>
export type SendBookingQuote = z.infer<typeof SendBookingQuoteSchema>
export type SelectBookingQuotePaymentChannel = z.infer<typeof SelectBookingQuotePaymentChannelSchema>
export type DeclineBookingQuote = z.infer<typeof DeclineBookingQuoteSchema>
export type CancelAppointment = z.infer<typeof CancelAppointmentSchema>
export type AcceptBookingQuote = z.infer<typeof AcceptBookingQuoteSchema>
export type SubmitExternalQuotePayment = z.infer<typeof SubmitExternalQuotePaymentSchema>
export type ConfirmExternalQuotePayment = z.infer<typeof ConfirmExternalQuotePaymentSchema>
export type RejectExternalQuotePayment = z.infer<typeof RejectExternalQuotePaymentSchema>
export type SetQuotePaymentDeadline = z.infer<typeof SetQuotePaymentDeadlineSchema>
export type SetQuotePaymentDeadlineResult = z.infer<typeof SetQuotePaymentDeadlineResultSchema>
export type ExternalQuotePaymentProofUrl = z.infer<typeof ExternalQuotePaymentProofUrlSchema>
export type SigningScreenShareStatus = z.infer<typeof SigningScreenShareStatusSchema>
export type BookingQuotePaymentStatus = z.infer<typeof BookingQuotePaymentStatusSchema>
export type CreateBookingQuotePaymentResult = z.infer<typeof CreateBookingQuotePaymentResultSchema>
export type ListAppointmentsInput = z.infer<typeof ListAppointmentsInputSchema>
export type DirectorySearchInput = z.infer<typeof DirectorySearchSchema>
export type NotaryDirectoryEntry = z.infer<typeof NotaryDirectoryEntrySchema>
export type ListEnpOpenSlotsInput = z.infer<typeof ListEnpOpenSlotsInputSchema>
export type ListEnpOpenSlotsResult = z.infer<typeof ListEnpOpenSlotsResultSchema>
export type ListMyEnpBusyHoldsInput = z.infer<typeof ListMyEnpBusyHoldsInputSchema>
export type ListMyEnpBusyHoldsResult = z.infer<typeof ListMyEnpBusyHoldsResultSchema>
export type ListEnpBusyHoldsInput = z.infer<typeof ListEnpBusyHoldsInputSchema>
export type ListEnpBusyHoldsResult = z.infer<typeof ListEnpBusyHoldsResultSchema>
export type EnpBusyHoldInterval = z.infer<typeof EnpBusyHoldIntervalSchema>
export type GetMyEnpAvailabilityInput = z.infer<typeof GetMyEnpAvailabilityInputSchema>
export type GetMyEnpAvailabilityResult = z.infer<typeof GetMyEnpAvailabilityResultSchema>
export type EnpWeeklyAvailability = z.infer<typeof EnpWeeklyAvailabilitySchema>
export type UpdateMyEnpAvailability = z.infer<typeof UpdateMyEnpAvailabilitySchema>
export type UpdateMyEnpAvailabilityResult = z.infer<typeof UpdateMyEnpAvailabilityResultSchema>
export type ResolvedBookingInvite = z.infer<typeof ResolvedBookingInviteSchema>
export type MeetingFeeBreakdown = z.infer<typeof MeetingFeeBreakdownSchema>
export type MeetingPaymentStatus = z.infer<typeof MeetingPaymentStatusSchema>
export type EsnappedInvoiceSummary = z.infer<typeof EsnappedInvoiceSummarySchema>
export type CreateMeetingPaymentResult = z.infer<typeof CreateMeetingPaymentResultSchema>
export type TlpePaymentBrand = z.infer<typeof TlpePaymentBrandSchema>
export type MeetingPaymentBrands = z.infer<typeof MeetingPaymentBrandsSchema>
export type PendingPrincipalIenQuicksign = z.infer<typeof PendingPrincipalIenQuicksignSchema>
export type ListPendingPrincipalIenQuicksignResponse = z.infer<
	typeof ListPendingPrincipalIenQuicksignResponseSchema
>
export type EnpDocumentTypeOverviewItem = z.infer<typeof EnpDocumentTypeOverviewItemSchema>
export type EnpDocumentTypeOverview = z.infer<typeof EnpDocumentTypeOverviewSchema>
