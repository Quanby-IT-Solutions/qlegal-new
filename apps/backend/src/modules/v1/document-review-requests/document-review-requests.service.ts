import {
	forwardRef,
	Inject,
	Injectable,
	Logger,
	Optional,
	type OnModuleDestroy,
	type OnModuleInit,
} from "@nestjs/common"
import { createHash, randomUUID } from "node:crypto"
import { ORPCError } from "@orpc/server"
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lt, lte, ne, or, sql } from "drizzle-orm"
import type { Response } from "express"

import {
	additionalPartyInvitesFromSigningDetails,
	applyQuotePartySigningStatuses,
	applyReplacementSignerStatuses,
	CONSULTATION_DEFAULT_DURATION_MINUTES,
	consultationFeePhpForDuration,
	DEFAULT_REN_SESSION_DURATION_MINUTES,
	DEFAULT_SIGNER_ADMISSION_MODE,
	defaultSessionSignerRoles,
	defaultSessionSignerRolesForSigningMode,
	DOCUMENT_REVIEW_ENP_MAX_ACTIVE_EXCLUSIVE_UPLOADS,
	DOCUMENT_REVIEW_MARKETPLACE_OFFER_WINDOW_MS,
	DOCUMENT_REVIEW_OPEN_POOL_COMPLETENESS_REMINDER_MS,
	DOCUMENT_REVIEW_OPEN_POOL_RETENTION_MS,
	documentReviewOpenPoolExpiresAt,
	documentReviewQuoteSendExpiresAt,
	documentSigningInputFromUnknown,
	openPoolCancelInsteadOfReleaseNotice,
	openPoolCancelInsteadOfReleaseReason,
	DocumentSigningDetailsSchema,
	EDST_REQUIRED_FOR_ACT_MESSAGE,
	formatQuotePaymentWindow,
	isConsultationDurationMinutes,
	isEnpAvailableDocumentsRole,
	isLegacyPendingClientAcceptance,
	isRenSessionDurationMinutes,
	isStaleAllUnsignedUnderPreSignedMode,
	normalizeDocumentUploadLimitMb,
	normalizeEdstCount,
	normalizeFeeRemarks,
	normalizeLegalSpecializations,
	notarialActRequiresEdst,
	notarialActRequiresUnsigned,
	persistedEdstQuote,
	persistedNotarialQuoteFeeRemarks,
	pickSessionSignerRolesForEstimate,
	QUEUED_SIGNER_ADMISSION_RETIRED_MESSAGE,
	QUOTE_PAYMENT_WINDOW_MINUTES,
	quotedSessionSignerRolesFromDocumentSigning,
	reconcileSigningDetailsForMode,
	REN_DEFAULT_DURATION_MINUTES,
	REPLACEMENT_CHANGES_SESSION_SIGNERS,
	REPLACEMENT_CHANGES_SESSION_SIGNERS_CODE,
	resolveClientAppearanceModeForSession,
	resolveConsultationPlatformFeePhp,
	resolveCreateFileSigning,
	resolveEdstStampsFromRow,
	resolveQuotedFeeAndEdst,
	resolveQuotedSessionSignerSeats,
	resolveQuoteExternalPaidFeePhp,
	sessionUsesVideoMeeting,
	storedSigningPartyRole,
	syncParticipantsToClientMode,
	toAvailableDocumentRows,
	validateHybridParticipants,
	validateNotarialFeeRemarks,
	validateSessionSignerRolesForSigningMode,
	WAIVED_FEE_PLATFORM_BALANCE_MESSAGE,
	witnessPartyEmailErrors,
	type AcceptAssignedEnp,
	type AcceptDocumentReviewQuote,
	type AcceptDocumentReviewQuoteResponse,
	type AdvanceDocumentReviewQuicksignResponse,
	type AppointmentEdstDocument,
	type AppointmentEdstDocumentsResponse,
	type ApproveCtcReview,
	type ApproveDocumentReviewQuicksignBootstrap,
	type ApproveDocumentReviewRequest,
	type ApproveDocumentReviewRequestResponse,
	type AvailableDocument,
	type CancelDocumentReviewRequest,
	type CreateDocumentReviewRequest,
	type CreateEnpInitiatedDocumentReview,
	type CtcRequestLetterInput,
	type DeclineDocumentReviewQuote,
	type DenyAssignedEnp,
	type DenyCtcReview,
	type DocumentReviewClientKycId,
	type DocumentReviewClientKycImage,
	type DocumentReviewOffer,
	type DocumentReviewQuicksignQueue,
	type DocumentReviewRequest,
	type DocumentSigningDetails,
	type EnpClient,
	type EnpFailedUploadAttempt,
	type HybridParticipant,
	type ListEnpClientsInput,
	type ListEnpFailedUploadAttemptsInput,
	type RemoveDocumentReviewFile,
	type ReplaceDocumentReviewFile,
	type ReplacementSignerStatus,
	type SaveHybridParticipants,
	type SelectDocumentReviewOffer,
	type SendCtcReviewQuote,
	type SendDocumentReviewQuote,
	type SessionSignerSlot,
	type UpdateAppointmentDocumentEdst,
	type UploadDocumentReviewFileVersion,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointmentDocumentTypes,
	appointmentReassignmentProposals,
	appointments,
	clientProfiles,
	documentReviewEnpApprovals,
	documentReviewFileVersions,
	documentReviewOffers,
	documentReviewRequestDocumentTypes,
	documentReviewRequestFiles,
	documentReviewRequests,
	enpFailedUploadAttempts,
	enpProfiles,
	fileObjects,
	hypervergeTransactions,
	meetingSignatureRequests,
	partnerDocumentHandoffs,
	paymentIntents,
	quicksignProjects,
	registryActs,
	secretarySubOrgMemberships,
	sessionRoomGuestInvites,
	subOrgs,
	users,
	auditEvents,
	type CtcLetterSnapshot,
} from "@repo/db/schema"

import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { buildQuicksignSessionInviteEmail } from "@/services/email/quicksign-session-invite-email"
import { NotarizedPdfArchiveService } from "@/services/notarized-pdf/notarized-pdf-archive.service"
import { db } from "@/common/database/database.client"
import { assertNotarialActForNewWork } from "@/common/notarial/retired-notarial-requests"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { onQuicksignSealed } from "@/common/signing/quicksign-sealed-listeners"
import { publicAppUrl } from "@/config/env.config"
import {
	DETAILS_REVIEW_REQUIRED_MESSAGE,
	sessionStartBlockedByUnreviewedDetails,
} from "@/modules/v1/appointments/lib/session-details-review-gate"
import {
	CTC_START_HANDOFF_FAILED_MESSAGE,
	decideCtcStartCertification,
} from "@/modules/v1/document-review-requests/lib/ctc-start-certification"
import { attestationTemplateRolesFor } from "@/modules/v1/ien-attestation/attestation-template-roles"
import { claimRmsHandoffForReview } from "@/modules/v1/partner/lib/rms-handoff"
import { enpInSecretaryOrg } from "@/modules/v1/secretary/lib/enp-in-secretary-org"
import {
	assertSameFirmOrIndependent,
	FIRM_OPEN_POOL_MESSAGE,
	attachClientToEnpFirmOnUpload,
	firmSubOrgIdForClientUser,
	firmSubOrgIdForEnpUser,
	jobPairingStamp,
	resolveEnpInitiatedPoolWorkspace,
	reviewStampFromReplacement,
} from "@/modules/v1/sub-orgs/lib/firm-scope"
import { dateToIsoOrEpoch, dateToIsoOrNull } from "@/utils/safe-timestamp"

import {
	listReviewRequestEdstDocuments,
	updateReviewRequestDocumentEdst,
} from "../appointments/lib/appointment-edst-documents"
import { assertEnpCanNotarize } from "../appointments/lib/assert-enp-can-notarize"
import { bookingQuoteCashAllowed } from "../appointments/lib/booking-quote-payment"
import { tryConfirmAppointmentAfterOnlineBookingPayment } from "../appointments/lib/confirm-booking-quote-payment"
import { assertNotarizationSlotsOpen } from "../appointments/lib/consultation-slot-holds"
import { resolveEnpQuoteVatApplied } from "../appointments/lib/enp-quote-vat"
import { resolveInstrumentDocumentType } from "../appointments/lib/resolve-instrument-document-type"
import { resolveMeetingSessionFeeTotal } from "../appointments/lib/resolve-meeting-session-fee-total"
import { assertEnpCommissionAllowsNotarialActs } from "../auth-profile/lib/assert-enp-commission-active"
import { assertGovernmentIdAllowsNotarialActs } from "../auth-profile/lib/assert-government-id-allows-notarial-acts"
import {
	assertAppointmentNotarizationNotFrozen,
	isNotarialAppointment,
} from "../auth-profile/lib/assert-notarization-not-frozen"
import { assertProfileKycVerified } from "../auth-profile/lib/assert-profile-kyc-verified"
import { ClientBillingService } from "../client-billing/client-billing.service"
import { ensureEnpClientDirectoryMembership } from "../enp-client-invite/lib/enp-client-directory.js"
import { EnpDocumentTypesService } from "../enp-document-types/enp-document-types.service"
import {
	normalizeMeetingAddress,
	rememberEnpMeetingAddress,
} from "../enp-saved-addresses/enp-saved-addresses.service"
import { EventsService } from "../events/events.service"
import {
	assertMeetingDocumentRequestTotalBytes,
	MEETING_DOCUMENT_REQUEST_MAX_BYTES,
	requestMaxBytesForLimitMb,
} from "../files/file-buckets"
import { FilesService } from "../files/files.service"
import { GoogleCalendarService } from "../google-calendar/google-calendar.service"
import { IenAttestationService } from "../ien-attestation/ien-attestation.service"
import { MessagesService } from "../messages/messages.service"
import { isEnpApproveLimitEnabled } from "../platform-modules/lib/enp-approve-limit-module"
import { assertNotarizeModuleEnabled } from "../platform-modules/lib/notarize-module"
import { assertPaymentsModuleEnabled } from "../platform-modules/lib/payments-module"
import { healCancelledMeetingReviews } from "../quicksign/lib/cancel-meeting-review-requests"
import { pruneOrphanAppointmentDocumentLinks } from "../quicksign/lib/prune-orphan-appointment-document-links"
import { resolveQuicksignSigningModeFromReview } from "../quicksign/lib/resolve-quicksign-signing-mode"
import { QuicksignService } from "../quicksign/quicksign.service"
import { QuoteEinvoiceService } from "../quote-einvoice/quote-einvoice.service"
import { QuoteExternalPaymentService } from "../quote-external-payment/quote-external-payment.service"
import { QuotePaymongoService } from "../quote-paymongo/quote-paymongo.service"
import { MID_SESSION_INCOMPLETE_REASON } from "../registry/lib/registry-act-populate-guard"
import {
	AWAITING_NOTARIZATION_REASON,
	tryReserveEnbEntriesForPaidQuote,
} from "../registry/lib/reserve-enb-on-quote-paid"
import {
	parseDocumentFileObjectId,
	rewriteRegistryActFileMarker,
} from "../registry/select-registry-act-for-meeting-document"
import {
	secretaryCanActForEnp,
	secretaryCanViewForEnp,
} from "../secretary/lib/secretary-can-act-for-enp"
import { HybridSignerSetupService } from "../sessions/hybrid-signer-setup.service"
import { assertUploadLocationVerified } from "../sessions/lib/upload-location-guard"
import { SessionsService } from "../sessions/sessions.service"
import { TokensService } from "../tokens/tokens.service"
import { resolveDocumentKycSubject } from "@/modules/v1/sessions/lib/resolve-document-kyc-subject"

import { activeReviewFileSql } from "./lib/active-review-file"
import {
	assertEnpCanViewClientKycForReview,
	emptyClientKycIdPayload,
} from "./lib/client-kyc-id-for-review.js"
import { resolveClientUploadPhone } from "./lib/client-upload-phone"
import {
	assertNotCtcSourceCopy,
	CTC_CERTIFY_BEFORE_PAYMENT_MESSAGE,
	ctcShouldRelease,
	ctcStageAllowsCertification,
} from "./lib/ctc-certification"
import {
	CTC_CANCELLABLE_STAGES,
	CTC_CLOSED_REVIEW_STATUSES,
	ctcClientCloseBlockedReason,
	ctcRejectBlockedReason,
	ctcStageAfterClose,
} from "./lib/ctc-close"
import {
	CTC_ACCEPT_QUOTE_MESSAGE,
	CTC_BOOKING_QUOTE_MESSAGE,
	CTC_DECISION_OPEN_STAGES,
	CTC_NO_PAYMENT_CHANNEL_MESSAGE,
	CTC_NOT_CLAIMABLE_MESSAGE,
	CTC_NOTARIZATION_TYPE,
	CTC_QUOTE_DURATION_MINUTES,
	ctcClientPaymentChannels,
	ctcLetterContext,
	ctcLetterFilename,
	ctcQuoteBlockedMessage,
	effectiveQuoteNotarizationTypes,
	isCtcDecisionOpen,
	normalizeCtcApproval,
	reviewRequiresCtcDecision,
	shapeCtcDecision,
	shapeCtcRequest,
} from "./lib/ctc-decision"
import { CTC_DOWNLOAD_LOCKED_MESSAGE, ctcSourceCopyLockedFor } from "./lib/ctc-download-gate"
import {
	buildCtcApprovalLetter,
	buildCtcDenialLetter,
	buildCtcReleaseNotice,
	ctcLetterDocument,
	renderLetterPdf,
} from "./lib/ctc-letters"
import { ctcPaidReadyIntentIsValid } from "./lib/ctc-paid-ready-payment"
import {
	CTC_CERTIFIED_COPY_NOT_FOUND_MESSAGE,
	CTC_CERTIFIED_COPY_NOT_RELEASED_MESSAGE,
	CTC_HANDOFF_RETRY_GRACE_MS,
	ctcCertifiedCopyAccess,
	ctcHandoffIsResumable,
	ctcReviewIdsForSealedProjects,
} from "./lib/ctc-release"
import {
	CTC_BLANK_UPLOAD_MESSAGE,
	isBlankUploadCtc,
	newCtcReferenceNo,
	renderCtcRequestLetterPdf,
	shapeCtcRequestLetterSummary,
	toStoredCtcRequestLetter,
} from "./lib/ctc-request-letter"
import { ctcStepEmails, type CtcStep } from "./lib/ctc-step-emails"
import { dmsSubmissionHash } from "./lib/dms-submission-hash"
import { classifyEnpApproval, denialCooldownMessage } from "./lib/enp-approval-block"
import { enpCanUploadForClient, listEnpClients } from "./lib/enp-clients.js"
import {
	assertHybridParticipantsEditable,
	assertHybridSetupConfirmed,
	hybridSetupAwaitingConfirmation,
	normalizeCreateParticipants,
} from "./lib/hybrid-participants"
import { hybridQuoteSignerError } from "./lib/hybrid-quote-signers.js"
import {
	assertQuoteAppointmentPaymentNotInFlight,
	HYBRID_QUOTE_PAYMENT_IN_FLIGHT_MESSAGE,
} from "./lib/hybrid-setup-payment-gate"
import { loadActiveIenSigningByReviewId } from "./lib/load-active-ien-signing.js"
import { loadParticipantsTimelineByReviewId } from "./lib/load-participants-timeline"
import { loadPendingEnbSignAppointmentByReviewId } from "./lib/load-pending-enb-sign.js"
import { loadPendingIenAttestationByReviewId } from "./lib/load-pending-ien-attestation.js"
import { pairReviewFilesWithAppointmentDocuments } from "./lib/pair-review-files-with-appointment-documents"
import { assertPartySigningStatuses } from "./lib/party-signing-status"
import { persistedPhDocumentTypeForUploadFile } from "./lib/persist-ph-document-type"
import { isVisibleInPersonalWorkspace } from "./lib/personal-workspace-visibility.js"
import {
	normalizeQuoteProposedSlots,
	parseConsultationScheduledAtForSend,
	parseQuoteProposedSlotsForSend,
	resolveAcceptedQuoteSlot,
	resolveConsultationQuoteSchedule,
	resolveQuoteAppointmentPlaceholderSlot,
} from "./lib/quote-proposed-slots.js"
import {
	assertQuoteLineHasSigner,
	resolveQuoteLineSigningParties,
} from "./lib/quote-signing-parties"
import { assertNoEnpSigningPartyRoles } from "./lib/reject-enp-signing-party"
import { resolveCreateProposedSlots } from "./lib/resolve-create-proposed-slots.js"
import { validateReviewerQuoteConfirmations } from "./lib/reviewer-confirmations.js"
import {
	areSignerSchedulesShared,
	resolveLineSessionSignerSlots,
	resolveReviewSessionSignerSlots,
	rolesFromSessionSignerSlots,
	sharedOrEarliestSignerSchedule,
} from "./lib/session-signer-slots.js"
import {
	preferredUploadedReviewFileName,
	versionedReviewDisplayName,
} from "./lib/versioned-review-display-name"

type DocumentReviewRequestRow = typeof documentReviewRequests.$inferSelect

/** Client-chosen consultation length → stored quote duration + ₱50/30min fee. */
function resolveClientConsultationQuote(
	appointmentPurpose: string,
	durationMinutes: number | undefined
): { durationMinutes: number; feePhp: number } | null {
	if (appointmentPurpose !== "consultation") return null
	if (typeof durationMinutes !== "number" || !isConsultationDurationMinutes(durationMinutes)) {
		throw new ORPCError("BAD_REQUEST", {
			message: "Choose a valid consultation length (30-minute steps).",
		})
	}
	return {
		durationMinutes,
		feePhp: consultationFeePhpForDuration(durationMinutes),
	}
}

/**
 * Client-chosen REN notarization length → stored as `quoteDurationMinutes`.
 * Defaults to 30 minutes when the client omits a selection.
 */
function resolveClientRenSessionDurationMinutes(
	appointmentPurpose: string,
	durationMinutes: number | undefined
): number | null {
	if (appointmentPurpose !== "notarization") return null
	if (durationMinutes === undefined) return DEFAULT_REN_SESSION_DURATION_MINUTES
	if (!isRenSessionDurationMinutes(durationMinutes)) {
		throw new ORPCError("BAD_REQUEST", {
			message: "Choose a valid session length (30 minutes, 1 hour, or 2 hours).",
		})
	}
	return durationMinutes
}

/**
 * Prefer the ENP override, else keep the client's stored length, else the purpose default.
 * Notarization must not wipe `quoteDurationMinutes` when the quote payload omits duration.
 * Consultation: the client's chosen length is final; the lawyer/ENP cannot change it.
 */
function resolveQuoteDurationMinutes(args: {
	inputDurationMinutes: number | undefined
	storedDurationMinutes: number | null | undefined
	isConsultation: boolean
}): number {
	if (
		args.isConsultation &&
		typeof args.storedDurationMinutes === "number" &&
		args.storedDurationMinutes > 0
	) {
		return args.storedDurationMinutes
	}
	if (typeof args.inputDurationMinutes === "number" && args.inputDurationMinutes > 0) {
		return args.inputDurationMinutes
	}
	if (typeof args.storedDurationMinutes === "number" && args.storedDurationMinutes > 0) {
		return args.storedDurationMinutes
	}
	return args.isConsultation ? CONSULTATION_DEFAULT_DURATION_MINUTES : REN_DEFAULT_DURATION_MINUTES
}

function quoteExternalPaidFeeOrThrow(input: {
	platformTotalPhp: number
	externalPaidFeePhp?: number | null
	paymentChannel?: string | null
}): number | null {
	try {
		return resolveQuoteExternalPaidFeePhp(input)
	} catch (error) {
		throw new ORPCError("BAD_REQUEST", {
			message:
				error instanceof Error
					? error.message
					: "Enter the fee the client already paid outside QLegal.",
		})
	}
}

function assertQuoteFeeRemarks(input: {
	lineItems: {
		feePhp: number
		edstCount?: number
		edstAmountPhp?: number
		feeRemarks?: string | null
	}[]
	/** Consultation quotes do not use notarization / notarial-book remarks. */
	isConsultation: boolean
}) {
	if (input.isConsultation) return
	for (const item of input.lineItems) {
		const remarksIssue = validateNotarialFeeRemarks({ feeRemarks: item.feeRemarks })
		if (remarksIssue) {
			throw new ORPCError("BAD_REQUEST", { message: remarksIssue })
		}
	}
}

function externalPaidFeeFromPayload(
	payload: Record<string, unknown> | null | undefined
): number | null {
	const raw = payload?.externalPaidFeePhp
	return typeof raw === "number" && Number.isInteger(raw) && raw > 0 ? raw : null
}

function backfillLegacySigningPartyNames(value: unknown): unknown {
	if (!value || typeof value !== "object") return value
	const details = value as { parties?: unknown }
	if (!Array.isArray(details.parties)) return value
	return {
		...details,
		parties: details.parties.map((party, index) => {
			if (!party || typeof party !== "object" || index === 0) return party
			const row = party as {
				name?: unknown
				role?: unknown
				firstName?: unknown
				middleName?: unknown
				lastName?: unknown
				suffix?: unknown
			}
			const first = typeof row.firstName === "string" ? row.firstName.trim() : ""
			const middle = typeof row.middleName === "string" ? row.middleName.trim() : ""
			const last = typeof row.lastName === "string" ? row.lastName.trim() : ""
			const suffix = typeof row.suffix === "string" ? row.suffix.trim() : ""
			const storedName = typeof row.name === "string" ? row.name.trim() : ""
			const composed = [first, middle, last, suffix].filter(Boolean).join(" ")
			const role = storedSigningPartyRole(row.role)
			const next: typeof row = { ...row, role }
			if (composed) next.name = composed
			else if (storedName) next.name = storedName
			if (first && last) return next
			const parts = storedName.split(/\s+/).filter(Boolean)
			if (parts.length < 2) return next
			return {
				...next,
				name: storedName,
				firstName: parts[0],
				middleName: parts.slice(1, -1).join(" "),
				lastName: parts[parts.length - 1],
				suffix: null,
			}
		}),
	}
}

function readClientSigningDetails(value: unknown) {
	const parsed = DocumentSigningDetailsSchema.safeParse(backfillLegacySigningPartyNames(value))
	return parsed.success ? parsed.data : null
}

function normalizeReviewSigningMode(
	sessionMode: CreateDocumentReviewRequest["sessionMode"],
	signingMode: CreateDocumentReviewRequest["signingMode"] | undefined
): "live" | "pre_signed" {
	void sessionMode
	return signingMode === "pre_signed" ? "pre_signed" : "live"
}

function deriveReviewSigningModeFromQuoteLineItems(
	lineItems: { signingMode?: "live" | "pre_signed" }[]
): "live" | "pre_signed" {
	return lineItems.some(item => item.signingMode === "pre_signed") ? "pre_signed" : "live"
}

function requireAssignedEnpUserId(row: DocumentReviewRequestRow): string {
	if (!row.enpUserId) {
		throw new ORPCError("BAD_REQUEST", {
			message: "This upload has no assigned notary yet",
		})
	}
	return row.enpUserId
}

function persistedSignerFields(signing: {
	signingMode: "live" | "pre_signed"
	expectedSessionSignerCount: number
	clientSigningDetails: { mode: "live" | "pre_signed"; parties: readonly unknown[] } | null
}): {
	expectedSessionSignerCount: number
	sessionSignerRoles: ("enp" | "principal" | "witness")[]
} {
	const sessionSignerRoles = signing.clientSigningDetails
		? quotedSessionSignerRolesFromDocumentSigning(signing.clientSigningDetails)
		: defaultSessionSignerRolesForSigningMode(
				signing.signingMode,
				signing.expectedSessionSignerCount
			)
	return {
		expectedSessionSignerCount: sessionSignerRoles.length,
		sessionSignerRoles,
	}
}

function persistedRequestSignerFields(files: Parameters<typeof persistedSignerFields>[0][]): {
	expectedSessionSignerCount: number
	sessionSignerRoles: ("enp" | "principal" | "witness")[]
} {
	if (files.length === 0) {
		return {
			expectedSessionSignerCount: 2,
			sessionSignerRoles: defaultSessionSignerRoles(2),
		}
	}
	const perFile = files.map(persistedSignerFields)
	const roles = pickSessionSignerRolesForEstimate(
		files.map((file, index) => ({
			signingMode: file.signingMode,
			expectedSessionSignerCount: perFile[index]?.expectedSessionSignerCount,
			sessionSignerRoles: perFile[index]?.sessionSignerRoles,
		}))
	)
	return {
		expectedSessionSignerCount: roles.length,
		sessionSignerRoles: roles,
	}
}

function splitDisplayName(name: string): { firstName: string; lastName: string } {
	const trimmed = name.trim()
	const parts = trimmed.split(/\s+/).filter(Boolean)
	if (parts.length === 0) return { firstName: "Client", lastName: "." }
	if (parts.length === 1) return { firstName: parts[0]!, lastName: "." }
	return { firstName: parts[0]!, lastName: parts.slice(1).join(" ") }
}

function formatEnpName(row: {
	prefix: string | null
	firstName: string
	lastName: string
	suffix: string | null
}): string {
	const parts = [row.prefix, row.firstName, row.lastName, row.suffix].filter(Boolean)
	return parts.join(" ").trim() || "ENP"
}

function formatNotarizationLabel(
	type:
		| "acknowledgment"
		| "jurat"
		| "oath_affirmation"
		| "copy_certification"
		| "signature_witnessing"
		| "inspection_request"
		| "reproduction_request"
): string {
	return type.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase())
}

function fileNameFromS3Key(key: string): string {
	const base = key.split("/").pop() ?? key
	try {
		return decodeURIComponent(base)
	} catch {
		return base
	}
}

/** New create and send-quote calls cannot open a queued session. Legacy rows stay queued. */
function rejectRetiredQueuedAdmission(mode: unknown): void {
	if (mode === "queued_1to1") {
		throw new ORPCError("BAD_REQUEST", {
			message: QUEUED_SIGNER_ADMISSION_RETIRED_MESSAGE,
		})
	}
}

/** Supersede reason when a hybrid quote's payment link waits on the client's setup confirmation. */
const HYBRID_SETUP_PENDING_REASON = "Waiting for the client to confirm the signing setup"
const HYBRID_SETUP_CLIENT_READ_ONLY_MESSAGE =
	"Your notary sets the signing setup. Review it and confirm to continue."

/** Server-set options for {@link DocumentReviewRequestsService.create}; never derived from request input. */
export interface CreateDocumentReviewRequestOptions {
	/** Skip upload location enforcement. See the `create` parameter docs for the allowed setters. */
	skipUploadLocationCheck?: boolean
	/**
	 * Set only by the oRPC handler, with the id of the RMS handoff it validated (the token was
	 * checked server-side, never trusted from the client). `create` then claims that handoff
	 * atomically inside its transaction and fails with CONFLICT `RMS_HANDOFF_ALREADY_USED`, rolling
	 * everything back, if another create got there first.
	 */
	rmsHandoffId?: string
}

@Injectable()
export class DocumentReviewRequestsService implements OnModuleInit, OnModuleDestroy {
	private readonly log = new Logger(DocumentReviewRequestsService.name)
	private unsubscribeQuicksignSealed: (() => void) | null = null

	constructor(
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter,
		private readonly events: EventsService,
		private readonly enpDocTypes: EnpDocumentTypesService,
		private readonly files: FilesService,
		private readonly ienAttestation: IenAttestationService,
		private readonly quicksign: QuicksignService,
		private readonly tokens: TokensService,
		private readonly googleCalendar: GoogleCalendarService,
		private readonly quoteEinvoice: QuoteEinvoiceService,
		private readonly quoteExternalPayment: QuoteExternalPaymentService,
		private readonly quotePaymongo: QuotePaymongoService,
		private readonly clientBilling: ClientBillingService,
		@Inject(forwardRef(() => HybridSignerSetupService))
		private readonly hybridSignerSetup: HybridSignerSetupService,
		@Inject(forwardRef(() => SessionsService))
		private readonly sessions: SessionsService,
		private readonly messages: MessagesService,
		@Optional() private readonly notarizedArchive?: NotarizedPdfArchiveService
	) {}

	/** RON-151: release a sealed Certified True Copy when its seal lands, not when someone reads it. */
	onModuleInit(): void {
		this.unsubscribeQuicksignSealed = onQuicksignSealed(projectIds =>
			this.releaseSealedCtcs({ quicksignProjectIds: projectIds })
		)
	}

	onModuleDestroy(): void {
		this.unsubscribeQuicksignSealed?.()
		this.unsubscribeQuicksignSealed = null
	}

	/** Close a document-review quote whose linked payment shell expired. */
	async expireQuoteForAppointment(appointmentId: string, reason: string): Promise<boolean> {
		const now = new Date()
		const [updated] = await db
			.update(documentReviewRequests)
			.set({ status: "cancelled", rejectionReason: reason, respondedAt: now, updatedAt: now })
			.where(
				and(
					eq(documentReviewRequests.quoteAppointmentId, appointmentId),
					eq(documentReviewRequests.status, "quote_sent")
				)
			)
			.returning({
				id: documentReviewRequests.id,
				clientUserId: documentReviewRequests.clientUserId,
				enpUserId: documentReviewRequests.enpUserId,
			})

		if (!updated) return false
		this.events.emitToUser(updated.clientUserId, "document-review:updated", {
			reviewRequestId: updated.id,
			status: "cancelled",
		})
		if (updated.enpUserId) {
			this.notifySecretaryUsersForEnp(updated.enpUserId, "document-review:updated", {
				reviewRequestId: updated.id,
				status: "cancelled",
			})
		}
		return true
	}

	/**
	 * Close approved meeting-path reviews whose linked appointment is already
	 * cancelled/declined (left behind before finalizeCancellation cancelled REN cards).
	 * Reloads healed rows so list/get return Cancelled instead of Scheduled.
	 */
	private async healOrphanedCancelledMeetingReviews(
		rows: (typeof documentReviewRequests.$inferSelect)[]
	): Promise<(typeof documentReviewRequests.$inferSelect)[]> {
		const candidates = rows.filter(
			row => row.status === "approved" && row.approvedPath === "meeting"
		)
		if (!candidates.length) return rows

		const healed = await healCancelledMeetingReviews({
			reviewIds: candidates.map(row => row.id),
		})
		if (!healed.length) return rows

		const healedIds = new Set(healed.map(row => row.id))
		for (const review of healed) {
			const payload = { reviewRequestId: review.id, status: "cancelled" as const }
			this.events.emitToUser(review.clientUserId, "document-review:updated", payload)
			if (review.enpUserId && review.enpUserId !== review.clientUserId) {
				this.events.emitToUser(review.enpUserId, "document-review:updated", payload)
			}
			if (review.enpUserId) {
				this.notifySecretaryUsersForEnp(review.enpUserId, "document-review:updated", payload)
			}
		}

		const refreshed = await db
			.select()
			.from(documentReviewRequests)
			.where(inArray(documentReviewRequests.id, [...healedIds]))
		const byId = new Map(refreshed.map(row => [row.id, row]))
		return rows.map(row => byId.get(row.id) ?? row)
	}

	private enqueueCalendarSync(
		appointmentId: string,
		operation: "upsert" | "delete" = "upsert"
	): void {
		void this.googleCalendar.enqueueEnpAppointmentSync(appointmentId, operation).catch(error => {
			this.log.warn(
				`Google Calendar enqueue failed for appointment ${appointmentId}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
		})
	}

	/**
	 * QuickSign bootstrap after payment finalize created parent and/or child REN meetings.
	 * Safe to call repeatedly; skips when review is missing or consultation.
	 */
	async bootstrapQuicksignAfterQuoteFinalize(args: {
		reviewId: string
		parentAppointmentId: string
	}): Promise<void> {
		const [row] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, args.reviewId))
			.limit(1)
		if (!row) return
		if ((row.appointmentPurpose ?? "notarization") === "consultation") return
		if (!row.enpUserId) return
		const enpUserId = row.enpUserId

		try {
			const fileLinks = await this.loadOrderedReviewFiles(row.id)
			const primaryNotarizationType =
				row.notarizationType ??
				fileLinks.find(f => f.notarizationType)?.notarizationType ??
				"acknowledgment"
			const enpCtx = await this.buildEnpSessionContext(enpUserId)
			const targets = row.activeQuicksignProjectId ? [] : [args.parentAppointmentId]
			for (const targetId of targets) {
				this.enqueueCalendarSync(targetId)
			}
			let activeQuicksignProjectId = row.activeQuicksignProjectId
			for (const targetId of targets) {
				const projectId = await this.bootstrapRenMeetingQuicksignForAppointment(
					enpCtx,
					row,
					targetId,
					primaryNotarizationType
				)
				if (!activeQuicksignProjectId && projectId) activeQuicksignProjectId = projectId
				if (projectId) await pruneOrphanAppointmentDocumentLinks(targetId)
			}
			if (activeQuicksignProjectId && activeQuicksignProjectId !== row.activeQuicksignProjectId) {
				await db
					.update(documentReviewRequests)
					.set({ activeQuicksignProjectId, updatedAt: new Date() })
					.where(eq(documentReviewRequests.id, row.id))
			}
			await this.quicksign
				.sendHybridClientIenSigningLink(args.parentAppointmentId)
				.catch(error =>
					this.log.warn(
						`Hybrid client IEN link failed appointment=${args.parentAppointmentId}: ${
							error instanceof Error ? error.message : String(error)
						}`
					)
				)
		} finally {
			// Hybrid: invite the participants chosen at upload (REN by email + Qchat). This runs even
			// when the QuickSign bootstrap above throws, because finalize does not run again after
			// payment. It never throws, so the QuickSign error (if any) still propagates unchanged.
			await this.provisionHybridParticipantsAfterFinalize(args)
			await this.provisionWitnessInvitesFromSigningDetails({
				reviewId: args.reviewId,
				appointmentId: args.parentAppointmentId,
			})
		}
	}

	/**
	 * IEN: after online quote payment confirms the staging appointment, approve the review and
	 * bootstrap QuickSign. REN/hybrid use tryFinalizeDocumentReviewAfterQuotePayment instead;
	 * IEN previously relied on the client payment UI calling acceptQuote, which often never ran
	 * when external GCash proof was confirmed asynchronously.
	 * Safe to call repeatedly — no-ops when not applicable or already approved.
	 */
	async finalizeInPersonQuoteAfterOnlinePayment(appointmentId: string): Promise<boolean> {
		let [review] = await db
			.select()
			.from(documentReviewRequests)
			.where(
				and(
					eq(documentReviewRequests.quoteAppointmentId, appointmentId),
					eq(documentReviewRequests.status, "quote_sent"),
					eq(documentReviewRequests.sessionMode, "in_person")
				)
			)
			.limit(1)
		if (!review) return false
		if ((review.appointmentPurpose ?? "notarization") === "consultation") return false

		const [apt] = await db
			.select({
				status: appointments.status,
				scheduledAt: appointments.scheduledAt,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt || apt.status !== "confirmed") return false
		// RON-126: payment confirmed (the ENP confirmed the proof, or AltPayNet settled).
		// RON-129: the ENP then certifies alone, so the QuickSign project is prepared for the ENP
		// only (no party signing, no meeting).
		if (review.ctcStage) {
			// RON-151: a retry after a crash between Paid / Ready and the QuickSign bootstrap resumes
			// the handoff (the paid notice already went out) instead of stranding the request.
			const resuming = ctcHandoffIsResumable(review)
			if (
				!resuming &&
				!(await this.markCtcPaidReady(review, {
					caller: "finalizeInPersonQuoteAfterOnlinePayment",
				}))
			)
				return false
			review = await this.prepareCtcEnpAloneSigning({ ...review, ctcStage: "paid_ready" })
		}

		const enpUserId = requireAssignedEnpUserId(review)
		const fileLinks = await this.loadOrderedReviewFiles(review.id)
		const primaryNotarizationType =
			review.notarizationType ??
			fileLinks.find(f => f.notarizationType)?.notarizationType ??
			"acknowledgment"

		const scheduledAt =
			review.quoteScheduledAt ?? apt.scheduledAt ?? resolveQuoteAppointmentPlaceholderSlot(review)
		const now = new Date()

		await db
			.update(appointments)
			.set({
				scheduledAt,
				canStart: true,
				updatedAt: now,
			})
			.where(eq(appointments.id, appointmentId))

		await db
			.update(documentReviewRequests)
			.set({ quoteScheduledAt: scheduledAt, updatedAt: now })
			.where(eq(documentReviewRequests.id, review.id))

		const enpCtx = await this.buildEnpSessionContext(enpUserId)
		const result = await this.approveForQuicksign(enpCtx, {
			id: review.id,
			approvalPath: "quicksign",
			notarizationType: primaryNotarizationType,
		})

		await db
			.update(documentReviewRequests)
			.set({
				approvedAppointmentId: appointmentId,
				updatedAt: now,
			})
			.where(eq(documentReviewRequests.id, review.id))

		this.events.emitToUser(review.clientUserId, "appointments:updated", {
			appointmentId,
			status: "confirmed",
		})
		this.events.emitToUser(enpUserId, "appointments:updated", {
			appointmentId,
			status: "confirmed",
		})
		this.notifySecretaryUsersForEnp(enpUserId, "appointments:updated", {
			appointmentId,
			status: "confirmed",
		})
		await this.provisionWitnessInvitesFromSigningDetails({
			reviewId: review.id,
			appointmentId,
		})

		this.events.emitToUser(enpUserId, "document-review:updated", {
			reviewRequestId: review.id,
			status: "approved",
			quicksignProjectId: result.quicksign?.quicksignProjectId,
			appointmentId,
		})
		this.notifySecretaryUsersForEnp(enpUserId, "document-review:updated", {
			reviewRequestId: review.id,
			status: "approved",
			quicksignProjectId: result.quicksign?.quicksignProjectId,
			appointmentId,
		})

		return true
	}

	/** Additional parties on a remote or in-person upload must name an email. */
	private async assertWitnessEmails(
		files: Array<{ clientSigningDetails: { parties: { email?: string | null }[] } | null }>,
		clientUserId: string,
		sessionMode: string,
		appointmentPurpose: string
	): Promise<void> {
		if (sessionMode === "hybrid" || appointmentPurpose === "consultation") return
		const [clientUser] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, clientUserId))
			.limit(1)
		for (const file of files) {
			if (!file.clientSigningDetails) continue
			const message = witnessPartyEmailErrors(file.clientSigningDetails, clientUser?.email)[0]
			if (message) throw new ORPCError("BAD_REQUEST", { message })
		}
	}

	/** Emails each added client or witness once the remote or in-person session is confirmed. */
	private async provisionWitnessInvitesFromSigningDetails(args: {
		reviewId: string
		appointmentId: string
	}): Promise<void> {
		try {
			const [review] = await db
				.select({
					sessionMode: documentReviewRequests.sessionMode,
				})
				.from(documentReviewRequests)
				.where(eq(documentReviewRequests.id, args.reviewId))
				.limit(1)
			if (!review || review.sessionMode === "hybrid") return
			if (review.sessionMode !== "remote" && review.sessionMode !== "in_person") return

			const [apt] = await db
				.select()
				.from(appointments)
				.where(eq(appointments.id, args.appointmentId))
				.limit(1)
			if (!apt || (apt.status !== "confirmed" && apt.status !== "in_session")) return

			const files = await this.loadOrderedReviewFiles(args.reviewId)
			const [clientUser] = await db
				.select({ email: users.email })
				.from(users)
				.where(eq(users.id, apt.clientUserId))
				.limit(1)
			const invites = additionalPartyInvitesFromSigningDetails(files, clientUser?.email)
			if (invites.length === 0) return

			const room = await this.sessions.prepareGuestInviteRoom(apt.id)
			const existing = await db
				.select({ inviteeEmail: sessionRoomGuestInvites.inviteeEmail })
				.from(sessionRoomGuestInvites)
				.where(eq(sessionRoomGuestInvites.sessionRoomId, room.id))
			const existingEmails = new Set(existing.map(row => row.inviteeEmail.trim().toLowerCase()))

			for (const invite of invites) {
				if (existingEmails.has(invite.email)) continue
				try {
					await this.sessions.deliverGuestInvite(apt, room.id, apt.enpUserId, {
						recipientEmail: invite.email,
						intendedRole: invite.intendedRole,
					})
					existingEmails.add(invite.email)
				} catch (error) {
					this.log.error(
						`Party invite failed appointment=${apt.id} email=${invite.email} role=${invite.intendedRole}: ${
							error instanceof Error ? error.message : String(error)
						}`
					)
				}
			}
		} catch (error) {
			this.log.error(
				`Witness invites failed appointment=${args.appointmentId}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
		}
	}

	/** Approving a hybrid review locks its signing setup (same as the payment finalize). */
	private hybridSetupLockPatch(
		row: Pick<typeof documentReviewRequests.$inferSelect, "sessionMode" | "hybridSetupLockedAt">,
		now: Date
	): { hybridSetupLockedAt?: Date } {
		if (row.sessionMode !== "hybrid") return {}
		return { hybridSetupLockedAt: row.hybridSetupLockedAt ?? now }
	}

	private async provisionHybridParticipantsAfterFinalize(args: {
		reviewId: string
		parentAppointmentId: string
	}): Promise<void> {
		try {
			await this.hybridSignerSetup.provisionFromReview({
				reviewId: args.reviewId,
				appointmentId: args.parentAppointmentId,
			})
		} catch (error) {
			// Payment has already succeeded, so a failure is logged rather than thrown. Participants
			// that were not invited can be sent their link by the ENP through inviteSessionGuest,
			// which accepts quote participants with the role and mode set on the review.
			this.log.error(
				`Hybrid participant invites failed appointment=${args.parentAppointmentId}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
		}
	}

	async list(ctx: QlegalSessionContext | null): Promise<DocumentReviewRequest[]> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const enpFirmId = await firmSubOrgIdForEnpUser(ctx.userId)
		const inFirmContext = ctx.activeContext === "firm" && Boolean(enpFirmId)
		const canBrowseOpenPool = (await this.userIsCertifiedEnp(ctx.userId)) && !inFirmContext

		// Personal clients booking a firm ENP stamp a personal / null workspace; those surface
		// in the ENP's Personal workspace (filtered below), never the firm one.
		const ownedWorkspaceFilter =
			ctx.activeSubOrgId && ctx.activeContext === "firm"
				? eq(documentReviewRequests.workspaceSubOrgId, ctx.activeSubOrgId)
				: undefined
		const clientOwned = ownedWorkspaceFilter
			? and(eq(documentReviewRequests.clientUserId, ctx.userId), ownedWorkspaceFilter)
			: eq(documentReviewRequests.clientUserId, ctx.userId)

		const ownedVisibility = or(clientOwned, eq(documentReviewRequests.enpUserId, ctx.userId))

		// Declined open-pool claims stay in this ENP's history after enpUserId is cleared.
		const viewerDeclineHistory = await this.loadAlreadyApprovedReviewIds(ctx.userId)
		const declinedHistoryIds = [...viewerDeclineHistory.declinedIds]
		const declinedHistoryVisibility =
			declinedHistoryIds.length > 0
				? inArray(documentReviewRequests.id, declinedHistoryIds)
				: undefined

		// Open uploads are visible to every eligible certified ENP. The first
		// successful claim assigns the upload; there is no per-ENP timer.
		const visibility = canBrowseOpenPool
			? or(
					ownedVisibility,
					and(isNull(documentReviewRequests.enpUserId), eq(documentReviewRequests.status, "open")),
					declinedHistoryVisibility
				)
			: or(ownedVisibility, declinedHistoryVisibility)

		const rows = await db
			.select()
			.from(documentReviewRequests)
			.where(visibility)
			.orderBy(desc(documentReviewRequests.createdAt))

		let candidateRows = rows
		if (ctx.activeContext !== "firm") {
			const stampedWorkspaceIds = [
				...new Set(
					rows.map(r => r.workspaceSubOrgId).filter((id): id is string => Boolean(id?.trim()))
				),
			]
			const firmWorkspaceIds = new Set<string>()
			if (stampedWorkspaceIds.length > 0) {
				const firmOrgs = await db
					.select({ id: subOrgs.id })
					.from(subOrgs)
					.where(
						and(
							inArray(subOrgs.id, stampedWorkspaceIds),
							eq(subOrgs.kind, "firm"),
							isNull(subOrgs.deletedAt)
						)
					)
				for (const org of firmOrgs) firmWorkspaceIds.add(org.id)
			}
			candidateRows = rows.filter(r =>
				isVisibleInPersonalWorkspace(r.workspaceSubOrgId, firmWorkspaceIds)
			)
		} else if (inFirmContext) {
			// Same policy as appointments: firm lists only show jobs stamped with this firm, plus
			// (T-014) this ENP's pool jobs from a parent enterprise's client, keyed on the ENP's firm.
			candidateRows = rows.filter(
				r =>
					r.workspaceSubOrgId === ctx.activeSubOrgId ||
					(r.enpUserId === ctx.userId && r.enpFirmSubOrgId === ctx.activeSubOrgId)
			)
		}

		const visibleRows = await this.promoteLegacyPendingClientAcceptances(candidateRows)
		const healedRows = await this.healOrphanedCancelledMeetingReviews(visibleRows)
		const shaped = await this.shapeMany(healedRows, { viewerUserId: ctx.userId })
		if (!canBrowseOpenPool) return shaped

		return shaped.filter(request => {
			if (request.clientId === ctx.userId || request.enpId === ctx.userId) return true
			// Keep the declining ENP's Declined history even though the shared row is open again.
			if (request.declinedByViewer) return true
			if (request.status !== "open") return true
			// Hide a permanent bar and a client denial still inside the 30-minute cooldown.
			// After the cooldown, classifyEnpApproval returns reclaimable and the id
			// is in neither set, so the upload can appear again.
			return !viewerDeclineHistory.blockedIds.has(request.id)
		})
	}

	/**
	 * ENP Available Documents. Same open-pool visibility as `list` — not a second query.
	 * Clients, principals, and admins are forbidden. Rows are metadata only.
	 */
	async listAvailableDocuments(ctx: QlegalSessionContext | null): Promise<AvailableDocument[]> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		if (!isEnpAvailableDocumentsRole(ctx.role)) {
			throw new ORPCError("FORBIDDEN", {
				message: "Available documents are limited to Electronic Notaries",
			})
		}
		const visible = await this.list(ctx)
		// `list` → shapeMany synthesizes sessionSignerSlots from createdAt when empty.
		// Available Documents must not treat those fallbacks as client meeting times
		// (toAvailableDocumentRows already ignores sessionSignerSlots for that check).
		return toAvailableDocumentRows(visible, ctx.userId, Date.now())
	}

	async listEdstDocuments(
		ctx: QlegalSessionContext | null,
		id: string
	): Promise<AppointmentEdstDocumentsResponse> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		return listReviewRequestEdstDocuments(ctx.userId, id)
	}

	async updateDocumentEdst(
		ctx: QlegalSessionContext | null,
		input: UpdateAppointmentDocumentEdst
	): Promise<AppointmentEdstDocument> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		return updateReviewRequestDocumentEdst(ctx.userId, input)
	}

	async getOne(ctx: QlegalSessionContext | null, id: string): Promise<DocumentReviewRequest> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, id))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Review request ${id} not found` })

		await this.assertAccessOrOpenPool(ctx, row)
		// RON-125: the originating ENP opening a Received CTC request puts it Under Review.
		const opened = await this.markCtcUnderReviewIfOpenedByEnp(row, ctx.userId)
		const relinked = await this.relinkAcceptedReassignment(opened)
		const [current] = await this.promoteLegacyPendingClientAcceptances([relinked])
		const [healed] = await this.healOrphanedCancelledMeetingReviews([current ?? relinked])
		return (await this.shapeMany([healed ?? current ?? relinked], { viewerUserId: ctx.userId }))[0]!
	}

	/**
	 * Signed KYC ID images for the review dialog. Authorized for assigned ENP / secretary
	 * or certified open-pool ENPs — not a general KYC browse API.
	 */
	async getClientKycId(
		ctx: QlegalSessionContext | null,
		id: string,
		fileObjectId: string
	): Promise<DocumentReviewClientKycId> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, id))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Review request ${id} not found` })

		await assertEnpCanViewClientKycForReview(ctx, row, userId => this.userIsCertifiedEnp(userId))

		const bookingClientName = await this.loadDisplayName(row.clientUserId)

		const [fileRow] = await db
			.select({
				clientSigningDetails: documentReviewRequestFiles.clientSigningDetails,
				fileObjectId: documentReviewRequestFiles.fileObjectId,
			})
			.from(documentReviewRequestFiles)
			.where(
				and(
					eq(documentReviewRequestFiles.reviewRequestId, id),
					eq(documentReviewRequestFiles.fileObjectId, fileObjectId),
					activeReviewFileSql()
				)
			)
			.limit(1)
		if (!fileRow) {
			throw new ORPCError("NOT_FOUND", { message: `Document file ${fileObjectId} not found` })
		}

		const parsed = documentSigningInputFromUnknown(fileRow.clientSigningDetails)
		let msrPrincipals: Array<{ signerUserId: string; signingOrder: number }> = []
		if (row.approvedAppointmentId) {
			msrPrincipals = await db
				.select({
					signerUserId: meetingSignatureRequests.signerUserId,
					signingOrder: meetingSignatureRequests.signingOrder,
				})
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, row.approvedAppointmentId),
						eq(meetingSignatureRequests.documentFileObjectId, fileObjectId),
						eq(meetingSignatureRequests.signerRole, "principal")
					)
				)
				.orderBy(asc(meetingSignatureRequests.signingOrder))
		}

		let subject = resolveDocumentKycSubject({
			bookingClientUserId: row.clientUserId,
			bookingClientDisplayName: bookingClientName,
			parties: parsed?.parties ?? null,
			msrPrincipals,
		})

		if (subject.source === "party_principal" && !subject.userId && subject.partyEmail) {
			const [matched] = await db
				.select({ id: users.id, name: users.name })
				.from(users)
				.where(
					and(sql`lower(${users.email}) = ${subject.partyEmail}`, isNull(users.deletedAt))
				)
				.limit(1)
			if (matched) {
				subject = {
					...subject,
					userId: matched.id,
					displayName: matched.name?.trim() || subject.displayName,
				}
			}
		}

		if (subject.userId && subject.source === "msr_principal") {
			const name = await this.loadDisplayName(subject.userId)
			if (name.trim()) subject = { ...subject, displayName: name.trim() }
		}

		if (!subject.userId) {
			return emptyClientKycIdPayload(subject.displayName, null)
		}

		const subjectUserId = subject.userId
		const clientName = subject.displayName
		const [profile] = await db
			.select({
				governmentIdType: clientProfiles.governmentIdType,
				latestHypervergeTxnId: clientProfiles.latestHypervergeTxnId,
			})
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, subjectUserId))
			.limit(1)

		const governmentIdType = profile?.governmentIdType?.trim() || null
		const empty = emptyClientKycIdPayload(clientName, governmentIdType)

		const txnId = profile?.latestHypervergeTxnId
		if (!txnId) return empty

		const [txn] = await db
			.select({
				userId: hypervergeTransactions.userId,
				idImageFileId: hypervergeTransactions.idImageFileId,
				idImageBackFileId: hypervergeTransactions.idImageBackFileId,
			})
			.from(hypervergeTransactions)
			.where(
				and(
					eq(hypervergeTransactions.id, txnId),
					eq(hypervergeTransactions.status, "success"),
					isNull(hypervergeTransactions.deletedAt)
				)
			)
			.limit(1)

		if (!txn || txn.userId !== subjectUserId) return empty

		const expiresInSeconds = 900
		const [front, back] = await Promise.all([
			this.signKycIdImage(txn.idImageFileId, subjectUserId, expiresInSeconds),
			this.signKycIdImage(txn.idImageBackFileId, subjectUserId, expiresInSeconds),
		])

		return { clientName, governmentIdType, front, back }
	}

	/** Repair approved uploads created before reassignment also updated their active appointment link. */
	private async relinkAcceptedReassignment(
		row: DocumentReviewRequestRow
	): Promise<DocumentReviewRequestRow> {
		if (row.status !== "approved" || !row.approvedAppointmentId) return row

		const [proposal] = await db
			.select({
				replacementId: appointmentReassignmentProposals.acceptedReplacementAppointmentId,
			})
			.from(appointmentReassignmentProposals)
			.where(
				and(
					eq(appointmentReassignmentProposals.appointmentId, row.approvedAppointmentId),
					eq(appointmentReassignmentProposals.status, "accepted")
				)
			)
			.orderBy(desc(appointmentReassignmentProposals.updatedAt))
			.limit(1)

		if (!proposal?.replacementId) return row

		const [replacement] = await db
			.select({
				id: appointments.id,
				enpUserId: appointments.enpUserId,
				enpFirmSubOrgId: appointments.enpFirmSubOrgId,
				pairingBasis: appointments.pairingBasis,
			})
			.from(appointments)
			.where(eq(appointments.id, proposal.replacementId))
			.limit(1)
		if (!replacement) return row
		// MED2: the review follows the replacement ENP's firm.
		const stamp = await reviewStampFromReplacement(replacement, row)
		if (
			row.approvedAppointmentId === replacement.id &&
			row.enpUserId === replacement.enpUserId &&
			(row.enpFirmSubOrgId ?? null) === stamp.enpFirmSubOrgId &&
			(row.pairingBasis ?? null) === stamp.pairingBasis
		) {
			return row
		}

		const now = new Date()
		const [updated] = await db
			.update(documentReviewRequests)
			.set({
				approvedAppointmentId: replacement.id,
				enpUserId: replacement.enpUserId,
				enpFirmSubOrgId: stamp.enpFirmSubOrgId,
				pairingBasis: stamp.pairingBasis,
				updatedAt: now,
			})
			.where(eq(documentReviewRequests.id, row.id))
			.returning()

		return updated ?? row
	}

	async downloadDmsResult(ctx: QlegalSessionContext | null, id: string, fileId: string) {
		const review = await this.getOne(ctx, id)
		// RON-201: a CTC's principal gets no output before the copy is certified and released.
		if (
			review.ctc &&
			ctcSourceCopyLockedFor(
				{ clientUserId: review.clientId, enpUserId: review.enpId, ctcStage: review.ctc.stage },
				ctx!.userId
			)
		) {
			throw new ORPCError("FORBIDDEN", { message: CTC_DOWNLOAD_LOCKED_MESSAGE })
		}
		const matches = review.files.filter(
			file => file.notarizedResult?.status === "completed" && file.notarizedResult.fileId === fileId
		)
		if (matches.length !== 1)
			throw new ORPCError("NOT_FOUND", { message: "Finalized result not found for this review" })
		const result = matches[0]!.notarizedResult!
		const bytes = await this.files.readStoredFileBuffer(fileId)
		if (
			!bytes ||
			bytes.length !== result.sizeBytes ||
			createHash("sha256").update(bytes).digest("hex") !== result.checksumSha256
		)
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Finalized result integrity check failed",
			})
		return bytes
	}

	async getByDmsBatch(ctx: QlegalSessionContext | null, batchId: string) {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED")
		const [row] = await db
			.select()
			.from(documentReviewRequests)
			.where(
				and(
					eq(documentReviewRequests.clientUserId, ctx.userId),
					eq(documentReviewRequests.dmsBatchId, batchId)
				)
			)
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: "DMS batch not found" })
		return this.getOne(ctx, row.id)
	}

	async create(
		ctx: QlegalSessionContext | null,
		input: CreateDocumentReviewRequest,
		/**
		 * Server-set only; deliberately NOT part of the Zod-validated `input`, so a request body
		 * cannot carry it. The one exemption from upload location enforcement, with exactly two
		 * setters: the oRPC handler (from `req.partnerDelegation`, which only the partner
		 * delegation middleware assigns) and the DMS partner handoff submit. Everything else,
		 * including enterprise intake, is enforced by default.
		 */
		options?: CreateDocumentReviewRequestOptions
	): Promise<DocumentReviewRequest> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const submissionHash = input.dmsBatchId ? dmsSubmissionHash(input) : null
		if (input.dmsBatchId) {
			const [existing] = await db
				.select()
				.from(documentReviewRequests)
				.where(
					and(
						eq(documentReviewRequests.clientUserId, ctx.userId),
						eq(documentReviewRequests.dmsBatchId, input.dmsBatchId)
					)
				)
				.limit(1)
			if (existing) {
				if (existing.dmsSubmissionHash !== submissionHash)
					throw new ORPCError("CONFLICT", {
						message: "DMS batch ID was already used for different input",
					})
				return this.getOne(ctx, existing.id)
			}
		}
		await assertNotarizeModuleEnabled()
		if (options?.skipUploadLocationCheck !== true) {
			await assertUploadLocationVerified({
				userId: ctx.userId,
				appointmentPurpose: input.appointmentPurpose,
				caller: "create",
			})
		}

		// Bootstrap a client profile if missing (mirrors appointments.create logic)
		let canSendAsClient = ctx.role === "client"
		if (!canSendAsClient) {
			const [existingClient] = await db
				.select({ userId: clientProfiles.userId })
				.from(clientProfiles)
				.where(eq(clientProfiles.userId, ctx.userId))
				.limit(1)
			canSendAsClient = Boolean(existingClient)
		}
		if (!canSendAsClient && (ctx.role === "none" || ctx.role === "enp")) {
			const [user] = await db
				.select({ name: users.name })
				.from(users)
				.where(eq(users.id, ctx.userId))
				.limit(1)
			if (user) {
				const { firstName, lastName } = splitDisplayName(user.name ?? "")
				await db
					.insert(clientProfiles)
					.values({ userId: ctx.userId, firstName, lastName, updatedAt: new Date() })
					.onConflictDoNothing({ target: clientProfiles.userId })
				canSendAsClient = true
			}
		}
		if (!canSendAsClient) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only clients can send document review requests",
			})
		}

		// ENPs booking as a principal verified identity on their ENP profile, not the client one.
		const kyc =
			ctx.role === "enp"
				? await assertProfileKycVerified(ctx.userId, "enp", "booking")
				: await assertProfileKycVerified(ctx.userId, "client", "booking")
		if (!kyc.ok) {
			throw new ORPCError("FORBIDDEN", { message: kyc.detail })
		}
		const clientGovId = await assertGovernmentIdAllowsNotarialActs(ctx.userId)
		if (!clientGovId.ok) {
			throw new ORPCError("FORBIDDEN", { message: clientGovId.detail })
		}

		const clientPhoneE164 = resolveClientUploadPhone(await this.loadClientUploadPhone(ctx))

		const targetEnpId = input.enpId?.trim() || null
		const companyRetainerName = input.companyRetainerName?.trim() || null
		if (companyRetainerName && !targetEnpId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "A company retainer name is only allowed when sending to a specific notary.",
			})
		}
		if (targetEnpId && targetEnpId === ctx.userId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "You cannot send a document to yourself. Choose another notary.",
			})
		}
		const clientFirmId =
			ctx.activeContext === "firm" ? await firmSubOrgIdForClientUser(ctx.userId) : null
		if (clientFirmId && !targetEnpId) {
			throw new ORPCError("BAD_REQUEST", { message: FIRM_OPEN_POOL_MESSAGE })
		}

		let selectedDocTypes: Awaited<
			ReturnType<EnpDocumentTypesService["resolveAndValidateSelection"]>
		> = []
		let directEnpBooking = false
		let pairingStamp: Awaited<ReturnType<typeof jobPairingStamp>> = {
			enpFirmSubOrgId: null,
			pairingBasis: null,
		}

		if (targetEnpId) {
			const [enp] = await db
				.select()
				.from(enpProfiles)
				.where(eq(enpProfiles.userId, targetEnpId))
				.limit(1)
			if (!enp || enp.certificateStatus !== "certified") {
				throw new ORPCError("NOT_FOUND", { message: "ENP not found or not certified" })
			}

			if (input.enpClientInviteToken) {
				const inviteToken = input.enpClientInviteToken.trim()
				const [matchingInvite] = await db
					.select({ userId: enpProfiles.userId })
					.from(enpProfiles)
					.where(
						and(
							eq(enpProfiles.userId, targetEnpId),
							or(
								eq(enpProfiles.clientJoinToken, inviteToken),
								eq(enpProfiles.personalClientJoinToken, inviteToken)
							)
						)
					)
					.limit(1)
				if (!matchingInvite) {
					throw new ORPCError("BAD_REQUEST", { message: "This ENP invite link is no longer valid" })
				}
				directEnpBooking = true
				await ensureEnpClientDirectoryMembership({
					enpUserId: targetEnpId,
					clientUserId: ctx.userId,
				})
			}
			// A directory or firm pick is the same explicit choice as an invite link.
			if (input.enpSelectedByClient) {
				directEnpBooking = true
			}

			const pairingBasis = await assertSameFirmOrIndependent(ctx.userId, targetEnpId, {
				clientActiveContext: ctx.activeContext,
			})
			pairingStamp = await jobPairingStamp(targetEnpId, pairingBasis)

			const documentTypeIds = input.documentTypeIds ?? []
			selectedDocTypes = documentTypeIds.length
				? await this.enpDocTypes.resolveAndValidateSelection({
						enpId: targetEnpId,
						documentTypeIds,
					})
				: []
		} else if ((input.documentTypeIds ?? []).length > 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Document types can only be selected when sending to a specific notary",
			})
		}

		const appointmentPurpose = input.appointmentPurpose ?? "notarization"
		if (appointmentPurpose === "notarization" && input.documents.length < 1) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Attach at least one document for notarization.",
			})
		}
		// A lawyer (or any non-ENP) can take a consultation, never a notarization.
		if (targetEnpId && appointmentPurpose === "notarization") {
			await assertEnpCanNotarize(targetEnpId)
		}

		const consultationQuote = resolveClientConsultationQuote(
			appointmentPurpose,
			input.durationMinutes
		)
		const renSessionDurationMinutes = resolveClientRenSessionDurationMinutes(
			appointmentPurpose,
			input.durationMinutes
		)

		const uploadLimitMb = normalizeDocumentUploadLimitMb(input.uploadLimitMb)
		await this.assertClientUploadFiles(
			ctx.userId,
			input.documents.map(d => d.fileObjectId),
			{
				skipTotalSizeLimit: appointmentPurpose === "consultation",
				maxBytes: requestMaxBytesForLimitMb(uploadLimitMb),
			}
		)

		rejectRetiredQueuedAdmission(input.signerAdmissionMode)
		const signerAdmissionMode = DEFAULT_SIGNER_ADMISSION_MODE

		// Keep every client upload as a separate review file (even byte-identical PDFs).
		const seenFileIds = new Set<string>()
		const uniqueDocuments = input.documents.filter(doc => {
			if (seenFileIds.has(doc.fileObjectId)) return false
			seenFileIds.add(doc.fileObjectId)
			return true
		})
		// RON-127: a Certified True Copy starts from the notarized record, never a blank upload.
		if (isBlankUploadCtc(uniqueDocuments, input.notarizationType)) {
			throw new ORPCError("BAD_REQUEST", { message: CTC_BLANK_UPLOAD_MESSAGE })
		}
		// RON-143: inspection and reproduction start from Notarized, never a blank upload.
		assertNotarialActForNewWork([
			input.notarizationType,
			...uniqueDocuments.map(doc => doc.notarizationType),
		])
		assertNoEnpSigningPartyRoles(input)
		const resolvedSigning = resolveCreateFileSigning({
			signingMode: input.signingMode,
			documentSigningDetails: input.documentSigningDetails,
			expectedSessionSignerCount: input.expectedSessionSignerCount,
			documents: uniqueDocuments,
		})
		for (const file of resolvedSigning.files) {
			assertPartySigningStatuses(file.clientSigningDetails)
		}
		const requestSigners = persistedRequestSignerFields(resolvedSigning.files)
		await this.assertWitnessEmails(
			resolvedSigning.files,
			ctx.userId,
			input.sessionMode,
			appointmentPurpose
		)

		const proposedSlots = resolveCreateProposedSlots({
			appointmentPurpose,
			proposedSlots: input.proposedSlots,
			scheduledNotarizationAt: input.scheduledNotarizationAt,
		})
		if (
			appointmentPurpose === "notarization" &&
			targetEnpId &&
			proposedSlots.length > 0 &&
			typeof renSessionDurationMinutes === "number"
		) {
			try {
				await assertNotarizationSlotsOpen({
					enpId: targetEnpId,
					starts: proposedSlots,
					holdMinutes: renSessionDurationMinutes,
					sessionMode: input.sessionMode,
				})
			} catch (error) {
				if (error instanceof ORPCError && error.code === "CONFLICT") {
					void this.recordFailedDirectedUploadAttempt({
						enpUserId: targetEnpId,
						clientUserId: ctx.userId,
						title: input.title,
						proposedSlots,
						sessionMode: input.sessionMode,
						failureCode: "CONFLICT",
						failureMessage: error.message,
						viaQrInvite: Boolean(input.enpClientInviteToken?.trim()),
					}).catch(err => {
						this.log.warn(
							`failed-upload-attempt record failed for enp=${targetEnpId} client=${ctx.userId}: ${
								err instanceof Error ? err.message : String(err)
							}`
						)
					})
				}
				throw error
			}
		}

		let participantsForInsert: HybridParticipant[] = []
		if (input.sessionMode === "hybrid") {
			// Participants may not reuse the client's or the assigned ENP's email.
			const partyRows = await db
				.select({ email: users.email })
				.from(users)
				.where(inArray(users.id, [ctx.userId, ...(targetEnpId ? [targetEnpId] : [])]))
			const reservedEmails = partyRows.map(r => r.email).filter((e): e is string => Boolean(e))
			// Only validation errors map to BAD_REQUEST; lookup failures above surface as-is.
			try {
				participantsForInsert = normalizeCreateParticipants({
					sessionMode: input.sessionMode,
					clientAppearanceMode: resolveClientAppearanceModeForSession({
						sessionMode: input.sessionMode,
						preferred: input.clientAppearanceMode,
					}),
					participants: input.hybridParticipants ?? [],
					reservedEmails,
				})
			} catch (error) {
				throw new ORPCError("BAD_REQUEST", {
					message: error instanceof Error ? error.message : "Invalid participants",
				})
			}
		}

		const now = new Date()
		const creation = await db.transaction(async tx => {
			const [inserted] = await tx
				.insert(documentReviewRequests)
				.values({
					clientUserId: ctx.userId,
					clientPhoneE164,
					dmsBatchId: input.dmsBatchId ?? null,
					dmsSubmissionHash: submissionHash,
					enpUserId: targetEnpId,
					workspaceSubOrgId: ctx.activeSubOrgId ?? null,
					enpFirmSubOrgId: pairingStamp.enpFirmSubOrgId,
					pairingBasis: pairingStamp.pairingBasis,
					title: input.title.trim(),
					note: input.note?.trim() || null,
					companyRetainerName,
					notarizationType: input.notarizationType ?? null,
					sessionMode: input.sessionMode,
					clientAppearanceMode: resolveClientAppearanceModeForSession({
						sessionMode: input.sessionMode,
						preferred: input.clientAppearanceMode,
					}),
					hybridParticipants: participantsForInsert,
					signingMode: resolvedSigning.requestSigningMode,
					appointmentPurpose,
					// Persist the request even for IEN so the ENP sees it; actual recording
					// stays gated to remote/hybrid when the session starts.
					clientRecordingRequested: Boolean(input.clientRecordingRequested),
					enpRecordingRequested: false,
					status: targetEnpId ? "pending" : "open",
					// A directory pick, firm pick, or valid ENP invite is already an explicit
					// client choice; do not ask the client to accept that notary again.
					clientAcceptedEnpAt: directEnpBooking ? now : null,
					directEnpUserId: directEnpBooking ? targetEnpId : null,
					// Share-link secret for the client's QR. Directed uploads skip the pool.
					claimToken: targetEnpId ? null : randomUUID(),
					proposedSlots,
					// Notarizations have no field of law to declare; only a consultation carries one.
					legalSpecializations:
						appointmentPurpose === "consultation"
							? normalizeLegalSpecializations(input.legalSpecializations ?? [])
							: [],
					// The schema refuses a consultation without it; this is when we received it.
					clientDisclaimerAcceptedAt: appointmentPurpose === "consultation" ? now : null,
					expectedSessionSignerCount: requestSigners.expectedSessionSignerCount,
					sessionSignerRoles: requestSigners.sessionSignerRoles,
					uploadLimitMb,
					quoteDurationMinutes:
						consultationQuote?.durationMinutes ?? renSessionDurationMinutes ?? null,
					quoteFeePhp: consultationQuote?.feePhp ?? null,
					/**
					 * Direct client→ENP bookings: no quote-send deadline (already booked that ENP).
					 * Assigned without a direct booking marker: 30-minute quote-send window.
					 * Unclaimed open-pool uploads: 24-hour Available Documents retention.
					 */
					offersOpenUntil: !targetEnpId
						? documentReviewOpenPoolExpiresAt(now)
						: directEnpBooking
							? null
							: documentReviewQuoteSendExpiresAt(now),
					signerAdmissionMode,
					createdAt: now,
					updatedAt: now,
				})
				.onConflictDoNothing()
				.returning()

			if (!inserted) {
				if (!input.dmsBatchId)
					throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Create failed" })
				const [existing] = await tx
					.select()
					.from(documentReviewRequests)
					.where(
						and(
							eq(documentReviewRequests.clientUserId, ctx.userId),
							eq(documentReviewRequests.dmsBatchId, input.dmsBatchId)
						)
					)
					.limit(1)
				if (!existing || existing.dmsSubmissionHash !== submissionHash)
					throw new ORPCError("CONFLICT", {
						message: "DMS batch ID was already used for different input",
					})
				return { row: existing, created: false }
			}

			const fileRows = uniqueDocuments.map((doc, index) => {
				const signing = resolvedSigning.files[index]!
				const signers = persistedSignerFields(signing)
				const category = persistedPhDocumentTypeForUploadFile(doc, input)
				return {
					reviewRequestId: inserted.id,
					fileObjectId: doc.fileObjectId,
					dmsReference: doc.dmsReference ?? null,
					dmsMetadata: doc.dmsMetadata ?? null,
					displayName: doc.displayName?.trim() || null,
					documentType: category.documentType,
					phDocumentType: category.phDocumentType,
					documentTypeOther: category.documentTypeOther,
					clientDocumentType: category.documentType,
					purposeOfNotarization:
						doc.purposeOfNotarization?.trim() || input.purposeOfNotarization?.trim() || null,
					notarizationType: doc.notarizationType ?? input.notarizationType ?? null,
					signingMode: signing.signingMode,
					clientSigningMode: signing.clientSigningMode,
					clientSigningDetails: signing.clientSigningDetails,
					expectedSessionSignerCount: signers.expectedSessionSignerCount,
					sessionSignerRoles: signers.sessionSignerRoles,
					sortOrder: index,
					createdAt: now,
				}
			})
			if (fileRows.length > 0) {
				await tx.insert(documentReviewRequestFiles).values(fileRows)
			}
			// RMS bypass: bind the validated handoff before anything else can use it. Exactly one
			// create wins; the loser throws here and the whole transaction rolls back.
			if (options?.rmsHandoffId) {
				await claimRmsHandoffForReview(tx, {
					handoffId: options.rmsHandoffId,
					userId: ctx.userId,
					reviewRequestId: inserted.id,
					fileObjectIds: fileRows.map(file => file.fileObjectId),
					now,
				})
			}
			if (fileRows.length > 0) {
				await tx
					.update(partnerDocumentHandoffs)
					.set({ reviewRequestId: inserted.id, updatedAt: now })
					.where(
						and(
							eq(partnerDocumentHandoffs.claimedByUserId, ctx.userId),
							inArray(
								partnerDocumentHandoffs.fileObjectId,
								fileRows.map(file => file.fileObjectId)
							),
							isNull(partnerDocumentHandoffs.reviewRequestId)
						)
					)
			}

			if (selectedDocTypes.length) {
				await tx.insert(documentReviewRequestDocumentTypes).values(
					selectedDocTypes.map(t => ({
						reviewRequestId: inserted.id,
						enpDocumentTypeId: t.id,
						pricePhpSnapshot: Math.floor(t.pricePhp),
						createdAt: now,
					}))
				)
			}

			return { row: inserted, created: true }
		})
		const inserted = creation.row
		if (!creation.created) {
			if (targetEnpId) await this.messages.ensureDirectContact(ctx.userId, targetEnpId)
			return this.getOne(ctx, inserted.id)
		}

		if (targetEnpId) {
			// A targeted client upload establishes the private QChat contact as well as
			// the review assignment. This keeps client discovery scoped to the ENP they chose.
			await this.messages.ensureDirectContact(ctx.userId, targetEnpId)
			this.events.emitToUser(targetEnpId, "document-review:pending", {
				reviewRequestId: inserted.id,
				clientId: ctx.userId,
			})
			this.notifySecretaryUsersForEnp(targetEnpId, "document-review:pending", {
				reviewRequestId: inserted.id,
				clientId: ctx.userId,
			})
		} else {
			// Do not block the create response on fan-out to every certified ENP.
			void this.notifyCertifiedEnpsOfOpenUpload(inserted.id, ctx.userId).catch(err => {
				this.log.warn(
					`notifyCertifiedEnpsOfOpenUpload failed for review=${inserted.id}: ${
						err instanceof Error ? err.message : String(err)
					}`
				)
			})
		}

		const shaped = (await this.shapeMany([inserted], { viewerUserId: ctx.userId }))[0]!
		if (targetEnpId) {
			const viaQrInvite = Boolean(input.enpClientInviteToken?.trim())
			const notifyPayload = shaped.enpId
				? shaped
				: {
						...shaped,
						enpId: targetEnpId,
						directEnpUserId: shaped.directEnpUserId ?? targetEnpId,
					}
			void this.notifyUploadNeedsQuote(notifyPayload, { viaQrInvite }).catch(err => {
				this.log.warn(
					`upload-needs-quote email failed for review=${shaped.id} viaQr=${viaQrInvite}: ${
						err instanceof Error ? err.message : String(err)
					}`
				)
			})
		}
		return shaped
	}

	/**
	 * Secretary creates a pending review for a firm client under an assigned ENP.
	 * Files must already be owned by the client (`appointment_attachment`).
	 */
	async createOnBehalfOfClient(
		ctx: QlegalSessionContext | null,
		input: CreateDocumentReviewRequest & { clientUserId: string; enpId: string }
	): Promise<DocumentReviewRequest> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		await assertNotarizeModuleEnabled()

		const enpId = input.enpId.trim()
		const clientUserId = input.clientUserId.trim()
		if (!enpId || !clientUserId) {
			throw new ORPCError("BAD_REQUEST", { message: "Client and ENP are required" })
		}
		// RON-143: inspection and reproduction start from Notarized.
		assertNotarialActForNewWork([
			input.notarizationType,
			...input.documents.map(doc => doc.notarizationType),
		])
		if (!(await secretaryCanActForEnp(ctx.userId, enpId))) {
			throw new ORPCError("FORBIDDEN", {
				message: "You can only upload for clients of ENPs assigned to you",
			})
		}

		const [clientProfile] = await db
			.select({ userId: clientProfiles.userId })
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, clientUserId))
			.limit(1)
		if (!clientProfile) {
			throw new ORPCError("NOT_FOUND", { message: "Client not found" })
		}

		const kyc = await assertProfileKycVerified(clientUserId, "client", "booking")
		if (!kyc.ok) {
			throw new ORPCError("FORBIDDEN", { message: kyc.detail })
		}
		const clientGovId = await assertGovernmentIdAllowsNotarialActs(clientUserId)
		if (!clientGovId.ok) {
			throw new ORPCError("FORBIDDEN", { message: clientGovId.detail })
		}

		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, enpId)).limit(1)
		if (!enp || enp.certificateStatus !== "certified") {
			throw new ORPCError("NOT_FOUND", { message: "ENP not found or not certified" })
		}

		// Firm secretary flow: use firm membership, not the client's live personal/firm toggle.
		const pairingBasis = await assertSameFirmOrIndependent(clientUserId, enpId, {
			clientActiveContext: "firm",
		})

		const documentTypeIds = input.documentTypeIds ?? []
		const selectedDocTypes = documentTypeIds.length
			? await this.enpDocTypes.resolveAndValidateSelection({
					enpId,
					documentTypeIds,
				})
			: []

		const appointmentPurpose = input.appointmentPurpose ?? "notarization"
		if (appointmentPurpose === "notarization" && input.documents.length < 1) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Attach at least one document for notarization.",
			})
		}
		if (appointmentPurpose === "notarization") await assertEnpCanNotarize(enpId)

		const consultationQuote = resolveClientConsultationQuote(
			appointmentPurpose,
			input.durationMinutes
		)
		const renSessionDurationMinutes = resolveClientRenSessionDurationMinutes(
			appointmentPurpose,
			input.durationMinutes
		)

		await this.assertClientUploadFiles(
			clientUserId,
			input.documents.map(d => d.fileObjectId),
			{ skipTotalSizeLimit: appointmentPurpose === "consultation" }
		)

		rejectRetiredQueuedAdmission(input.signerAdmissionMode)
		const signerAdmissionMode = DEFAULT_SIGNER_ADMISSION_MODE

		const seenFileIds = new Set<string>()
		const uniqueDocuments = input.documents.filter(doc => {
			if (seenFileIds.has(doc.fileObjectId)) return false
			seenFileIds.add(doc.fileObjectId)
			return true
		})
		assertNoEnpSigningPartyRoles(input)
		const resolvedSigning = resolveCreateFileSigning({
			signingMode: input.signingMode,
			documentSigningDetails: input.documentSigningDetails,
			expectedSessionSignerCount: input.expectedSessionSignerCount,
			documents: uniqueDocuments,
		})
		for (const file of resolvedSigning.files) {
			assertPartySigningStatuses(file.clientSigningDetails)
		}
		const requestSigners = persistedRequestSignerFields(resolvedSigning.files)
		await this.assertWitnessEmails(
			resolvedSigning.files,
			clientUserId,
			input.sessionMode,
			appointmentPurpose
		)

		const proposedSlots = resolveCreateProposedSlots({
			appointmentPurpose,
			proposedSlots: input.proposedSlots,
			scheduledNotarizationAt: input.scheduledNotarizationAt,
		})
		if (
			appointmentPurpose === "notarization" &&
			proposedSlots.length > 0 &&
			typeof renSessionDurationMinutes === "number"
		) {
			await assertNotarizationSlotsOpen({
				enpId,
				starts: proposedSlots,
				holdMinutes: renSessionDurationMinutes,
				sessionMode: input.sessionMode,
			})
		}

		const pairingStamp = await jobPairingStamp(enpId, pairingBasis)
		// T-014: a pool job (company client, department ENP) lives in the client's firm workspace
		// so the client sees it; the ENP side matches on enp_firm_sub_org_id.
		const workspaceSubOrgId =
			pairingBasis === "enterprise_pool"
				? await firmSubOrgIdForClientUser(clientUserId)
				: pairingStamp.enpFirmSubOrgId

		const now = new Date()
		const [inserted] = await db
			.insert(documentReviewRequests)
			.values({
				clientUserId,
				enpUserId: enpId,
				workspaceSubOrgId,
				enpFirmSubOrgId: pairingStamp.enpFirmSubOrgId,
				pairingBasis: pairingStamp.pairingBasis,
				title: input.title.trim(),
				note: input.note?.trim() || null,
				notarizationType: input.notarizationType ?? uniqueDocuments[0]?.notarizationType ?? null,
				sessionMode: input.sessionMode,
				clientAppearanceMode: resolveClientAppearanceModeForSession({
					sessionMode: input.sessionMode,
					preferred: input.clientAppearanceMode,
				}),
				signingMode: resolvedSigning.requestSigningMode,
				appointmentPurpose,
				clientRecordingRequested: Boolean(input.clientRecordingRequested),
				enpRecordingRequested: false,
				status: "pending",
				// Secretary assignment is a directed booking: the ENP can quote immediately,
				// and reject/cancel closes the request instead of returning it to the pool.
				clientAcceptedEnpAt: now,
				directEnpUserId: enpId,
				proposedSlots,
				// Notarizations have no field of law to declare; only a consultation carries one.
				legalSpecializations:
					appointmentPurpose === "consultation"
						? normalizeLegalSpecializations(input.legalSpecializations ?? [])
						: [],
				// The schema refuses a consultation without it; this is when we received it.
				clientDisclaimerAcceptedAt: appointmentPurpose === "consultation" ? now : null,
				expectedSessionSignerCount: requestSigners.expectedSessionSignerCount,
				sessionSignerRoles: requestSigners.sessionSignerRoles,
				quoteDurationMinutes:
					consultationQuote?.durationMinutes ?? renSessionDurationMinutes ?? null,
				quoteFeePhp: consultationQuote?.feePhp ?? null,
				signerAdmissionMode,
				createdAt: now,
				updatedAt: now,
			})
			.returning()

		if (!inserted) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Create failed" })
		}

		const fileRows = uniqueDocuments.map((doc, index) => {
			const signing = resolvedSigning.files[index]!
			const signers = persistedSignerFields(signing)
			const category = persistedPhDocumentTypeForUploadFile(doc, input)
			return {
				reviewRequestId: inserted.id,
				fileObjectId: doc.fileObjectId,
				displayName: doc.displayName?.trim() || null,
				documentType: category.documentType,
				phDocumentType: category.phDocumentType,
				documentTypeOther: category.documentTypeOther,
				clientDocumentType: category.documentType,
				purposeOfNotarization:
					doc.purposeOfNotarization?.trim() || input.purposeOfNotarization?.trim() || null,
				notarizationType: doc.notarizationType ?? input.notarizationType ?? null,
				signingMode: signing.signingMode,
				clientSigningMode: signing.clientSigningMode,
				clientSigningDetails: signing.clientSigningDetails,
				expectedSessionSignerCount: signers.expectedSessionSignerCount,
				sessionSignerRoles: signers.sessionSignerRoles,
				sortOrder: index,
				createdAt: now,
			}
		})
		if (fileRows.length > 0) {
			await db.insert(documentReviewRequestFiles).values(fileRows)
		}

		if (selectedDocTypes.length) {
			await db.insert(documentReviewRequestDocumentTypes).values(
				selectedDocTypes.map(t => ({
					reviewRequestId: inserted.id,
					enpDocumentTypeId: t.id,
					pricePhpSnapshot: Math.floor(t.pricePhp),
					createdAt: now,
				}))
			)
		}

		this.events.emitToUser(enpId, "document-review:pending", {
			reviewRequestId: inserted.id,
			clientId: clientUserId,
		})
		this.notifySecretaryUsersForEnp(enpId, "document-review:pending", {
			reviewRequestId: inserted.id,
			clientId: clientUserId,
		})

		const shaped = (await this.shapeMany([inserted]))[0]!
		void this.notifyUploadNeedsQuote(shaped).catch(err => {
			this.log.warn(
				`upload-needs-quote email failed for review=${shaped.id}: ${
					err instanceof Error ? err.message : String(err)
				}`
			)
		})
		return shaped
	}

	async listEnpClients(
		ctx: QlegalSessionContext | null,
		input: ListEnpClientsInput
	): Promise<EnpClient[]> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		if (!(await this.userIsCertifiedEnp(ctx.userId))) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only certified Electronic Notaries can upload documents for clients",
			})
		}
		return listEnpClients(ctx.userId, input, ctx.activeContext)
	}

	async listFailedUploadAttempts(
		ctx: QlegalSessionContext | null,
		input: ListEnpFailedUploadAttemptsInput
	): Promise<EnpFailedUploadAttempt[]> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		if (!(await this.userIsCertifiedEnp(ctx.userId))) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only certified Electronic Notaries can view failed upload attempts",
			})
		}
		const rows = await db
			.select({
				id: enpFailedUploadAttempts.id,
				clientUserId: enpFailedUploadAttempts.clientUserId,
				clientName: enpFailedUploadAttempts.clientName,
				clientEmail: enpFailedUploadAttempts.clientEmail,
				title: enpFailedUploadAttempts.title,
				proposedSlots: enpFailedUploadAttempts.proposedSlots,
				failureCode: enpFailedUploadAttempts.failureCode,
				failureMessage: enpFailedUploadAttempts.failureMessage,
				viaQrInvite: enpFailedUploadAttempts.viaQrInvite,
				sessionMode: enpFailedUploadAttempts.sessionMode,
				createdAt: enpFailedUploadAttempts.createdAt,
			})
			.from(enpFailedUploadAttempts)
			.where(eq(enpFailedUploadAttempts.enpUserId, ctx.userId))
			.orderBy(desc(enpFailedUploadAttempts.createdAt))
			.limit(input.limit)

		return rows.map(row => ({
			id: row.id,
			clientUserId: row.clientUserId,
			clientName: row.clientName,
			clientEmail: row.clientEmail,
			title: row.title,
			proposedSlots: Array.isArray(row.proposedSlots)
				? row.proposedSlots.filter((slot): slot is string => typeof slot === "string")
				: [],
			failureCode: row.failureCode,
			failureMessage: row.failureMessage,
			viaQrInvite: row.viaQrInvite,
			sessionMode: row.sessionMode,
			createdAt: row.createdAt.toISOString(),
		}))
	}

	/**
	 * ENP already holds the correct document: upload it for the client and send the quote in
	 * one step so the client lands directly on pay. Reuses `sendQuote` for every quote rule
	 * (calendar, Qredits, e-invoice / external payment).
	 */
	async createByEnpWithQuote(
		ctx: QlegalSessionContext | null,
		input: CreateEnpInitiatedDocumentReview
	): Promise<DocumentReviewRequest> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		await assertNotarizeModuleEnabled()

		const enpUserId = ctx.userId
		if (!(await this.userIsCertifiedEnp(enpUserId))) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only certified Electronic Notaries can upload documents for clients",
			})
		}
		const enpKyc = await assertProfileKycVerified(enpUserId, "enp")
		if (!enpKyc.ok) throw new ORPCError("FORBIDDEN", { message: enpKyc.detail })
		const commission = await assertEnpCommissionAllowsNotarialActs(enpUserId)
		if (!commission.ok) throw new ORPCError("FORBIDDEN", { message: commission.detail })
		// RON-143: inspection and reproduction start from Notarized.
		assertNotarialActForNewWork([
			input.notarizationType,
			...input.documents.map(doc => doc.notarizationType),
			...input.lineItems.map(item => item.notarizationType),
		])

		const clientUserId = input.clientUserId.trim()
		if (clientUserId === enpUserId) {
			throw new ORPCError("BAD_REQUEST", { message: "You cannot upload a document for yourself" })
		}
		if (
			!(await enpCanUploadForClient(enpUserId, clientUserId, input.clientEmail, ctx.activeContext))
		) {
			throw new ORPCError("FORBIDDEN", {
				message: "You can only upload for a registered client account",
			})
		}

		// Firm notary uploading for a plain client with no firm yet: link the client to the firm
		// so the job lands in the firm workspace the client can see (no manual admin step).
		if (ctx.activeContext === "firm") {
			const uploadingFirmId = await firmSubOrgIdForEnpUser(enpUserId)
			if (uploadingFirmId) {
				await attachClientToEnpFirmOnUpload({
					clientUserId,
					enpUserId,
					firmSubOrgId: uploadingFirmId,
				})
			}
		}

		const clientKyc = await assertProfileKycVerified(clientUserId, "client", "booking")
		if (!clientKyc.ok) {
			throw new ORPCError("FORBIDDEN", {
				message: `This client cannot be notarized yet: ${clientKyc.detail}`,
			})
		}
		const clientGovId = await assertGovernmentIdAllowsNotarialActs(clientUserId)
		if (!clientGovId.ok) {
			throw new ORPCError("FORBIDDEN", {
				message: `This client cannot be notarized yet: ${clientGovId.detail}`,
			})
		}
		// Client scope is enpCanUploadForClient (any registered client).

		const seenFileIds = new Set<string>()
		const uniqueDocuments = input.documents.filter(doc => {
			if (seenFileIds.has(doc.fileObjectId)) return false
			seenFileIds.add(doc.fileObjectId)
			return true
		})
		const uploadLimitMb = normalizeDocumentUploadLimitMb(input.uploadLimitMb)
		await this.assertClientUploadFiles(
			clientUserId,
			uniqueDocuments.map(d => d.fileObjectId),
			{ maxBytes: requestMaxBytesForLimitMb(uploadLimitMb) }
		)
		await this.assertFreshEnpUploadsForClient(
			enpUserId,
			uniqueDocuments.map(d => d.fileObjectId)
		)

		assertNoEnpSigningPartyRoles(input)
		const resolvedSigning = resolveCreateFileSigning({
			signingMode: input.signingMode,
			documentSigningDetails: undefined,
			expectedSessionSignerCount: undefined,
			documents: uniqueDocuments,
		})
		for (const file of resolvedSigning.files) {
			assertPartySigningStatuses(file.clientSigningDetails)
		}
		const requestSigners = persistedRequestSignerFields(resolvedSigning.files)
		await this.assertWitnessEmails(
			resolvedSigning.files,
			clientUserId,
			input.sessionMode,
			"notarization"
		)

		// Stamp the ENP's active workspace so personal uploads stay visible in personal
		// lists (list() hides firm-tagged rows via isVisibleInPersonalWorkspace).
		const enpWorkspaceSubOrgId =
			ctx.activeContext === "firm"
				? (ctx.activeSubOrgId ?? (await firmSubOrgIdForEnpUser(enpUserId)))
				: (ctx.activeSubOrgId ?? null)
		// T-014: for a company client whose ENP pool holds this ENP's firm, the job lives in the
		// client's firm workspace (so the client sees it); the ENP side matches enp_firm_sub_org_id.
		const pool = await resolveEnpInitiatedPoolWorkspace(
			ctx.activeContext === "firm" ? enpWorkspaceSubOrgId : null,
			clientUserId
		)
		const workspaceSubOrgId = pool?.clientFirmId ?? enpWorkspaceSubOrgId

		const now = new Date()
		const [inserted] = await db
			.insert(documentReviewRequests)
			.values({
				clientUserId,
				enpUserId,
				workspaceSubOrgId,
				enpFirmSubOrgId: ctx.activeContext === "firm" ? enpWorkspaceSubOrgId : null,
				pairingBasis: pool ? "enterprise_pool" : null,
				title: input.title.trim(),
				note: input.note?.trim() || null,
				notarizationType:
					input.notarizationType ??
					uniqueDocuments[0]?.notarizationType ??
					input.lineItems[0]?.notarizationType ??
					null,
				sessionMode: input.sessionMode,
				clientAppearanceMode: resolveClientAppearanceModeForSession({
					sessionMode: input.sessionMode,
					preferred: input.clientAppearanceMode,
				}),
				signingMode: resolvedSigning.requestSigningMode,
				appointmentPurpose: "notarization",
				clientRecordingRequested: false,
				enpRecordingRequested: false,
				status: "pending",
				initiatedBy: "enp",
				proposedSlots: [],
				uploadLimitMb,
				expectedSessionSignerCount: requestSigners.expectedSessionSignerCount,
				sessionSignerRoles: requestSigners.sessionSignerRoles,
				signerAdmissionMode: DEFAULT_SIGNER_ADMISSION_MODE,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!inserted) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Create failed" })
		}

		await db.insert(documentReviewRequestFiles).values(
			uniqueDocuments.map((doc, index) => {
				const signing = resolvedSigning.files[index]!
				const signers = persistedSignerFields(signing)
				const category = persistedPhDocumentTypeForUploadFile(doc, {
					phDocumentType: undefined,
					documentType: undefined,
					documentTypeOther: undefined,
				})
				return {
					reviewRequestId: inserted.id,
					fileObjectId: doc.fileObjectId,
					displayName: doc.displayName?.trim() || null,
					documentType: category.documentType,
					phDocumentType: category.phDocumentType,
					documentTypeOther: category.documentTypeOther,
					clientDocumentType: category.documentType,
					purposeOfNotarization: doc.purposeOfNotarization?.trim() || null,
					notarizationType: doc.notarizationType ?? null,
					signingMode: signing.signingMode,
					clientSigningMode: signing.clientSigningMode,
					clientSigningDetails: signing.clientSigningDetails,
					expectedSessionSignerCount: signers.expectedSessionSignerCount,
					sessionSignerRoles: signers.sessionSignerRoles,
					sortOrder: index,
					createdAt: now,
				}
			})
		)

		let quoted: DocumentReviewRequest
		try {
			quoted = await this.sendQuote(ctx, {
				id: inserted.id,
				clientTimeDecision: input.clientTimeDecision ?? "no_client_time",
				reviewerProposedSlot: input.reviewerProposedSlot,
				quoteProposedSlots: input.quoteProposedSlots,
				durationMinutes: input.durationMinutes,
				notarizationType: input.notarizationType,
				signingMode: input.signingMode,
				notes: input.notes,
				// Zod defaults these on the HTTP parse. This call skips that parse, so
				// an omitted name or phone must still be a string before sendQuote trims it.
				secretaryName: input.secretaryName ?? "",
				secretaryPhone: input.secretaryPhone ?? "",
				meetingAddress: input.meetingAddress,
				quoteFeeRemarks: input.quoteFeeRemarks,
				enpRecordingRequested: input.enpRecordingRequested,
				signerAdmissionMode: input.signerAdmissionMode,
				lineItems: input.lineItems,
				paymentChannel: input.paymentChannel,
				externalPayment: input.externalPayment,
				externalPaidFeePhp: input.externalPaidFeePhp,
				billingCompanyId: input.billingCompanyId,
			})
		} catch (err) {
			// A quote that never went out leaves nothing for the client; drop the draft.
			await db
				.delete(documentReviewRequests)
				.where(
					and(
						eq(documentReviewRequests.id, inserted.id),
						eq(documentReviewRequests.status, "pending")
					)
				)
			throw err
		}

		// Quote emails (client + ENP) are sent from sendQuote via notifyQuoteSent.
		return quoted
	}

	/**
	 * Client-owned files alone are not enough: the ENP could otherwise attach any of the
	 * client's earlier uploads. Require files stored under this ENP and not on another request.
	 */
	private async assertFreshEnpUploadsForClient(enpUserId: string, fileIds: string[]) {
		const [enp] = await db
			.select({ subOrgId: enpProfiles.subOrgId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)
		const inEnpStorage = enp
			? await db
					.select({ id: fileObjects.id })
					.from(fileObjects)
					.where(and(inArray(fileObjects.id, fileIds), eq(fileObjects.subOrgId, enp.subOrgId)))
			: []
		if (inEnpStorage.length !== fileIds.length) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Upload the documents again from this dialog before sending",
			})
		}
		const [linked] = await db
			.select({ id: documentReviewRequestFiles.fileObjectId })
			.from(documentReviewRequestFiles)
			.where(inArray(documentReviewRequestFiles.fileObjectId, fileIds))
			.limit(1)
		if (linked) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"A document is already attached to another request. Check your list before sending again",
			})
		}
	}

	private async emailForUser(userId: string): Promise<string | null> {
		const [user] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		return user?.email?.trim() || null
	}

	private reviewRoleLabel(review: Pick<DocumentReviewRequest, "appointmentPurpose">): string {
		return (review.appointmentPurpose ?? "notarization") === "consultation" ? "lawyer" : "notary"
	}

	private async notifyClientOfAssignedEnp(review: DocumentReviewRequest): Promise<void> {
		const email = await this.emailForUser(review.clientId)
		if (!email) return
		const roleLabel = this.reviewRoleLabel(review)
		await this.email.sendTransactional(email, "enp_approved_client_upload", {
			name: review.clientName,
			enpName: review.enpName ?? `Your ${roleLabel}`,
			title: review.title,
			roleLabel,
			reviewUrl: `${publicAppUrl()}/upload-document/${review.id}`,
		})
	}

	private async notifyEnpOfClientDecision(
		review: DocumentReviewRequest,
		decision: "accepted" | "denied",
		enpUserId?: string | null,
		reason?: string
	): Promise<void> {
		const enpId = enpUserId ?? review.enpId
		if (!enpId) return
		const email = await this.emailForUser(enpId)
		if (!email) return
		const roleLabel = this.reviewRoleLabel(review)
		const enpName = review.enpName ?? (await this.loadDisplayName(enpId))
		await this.email.sendTransactional(
			email,
			decision === "accepted" ? "client_accepted_assigned_enp" : "client_denied_assigned_enp",
			{
				name: enpName,
				clientName: review.clientName,
				title: review.title,
				roleLabel,
				reason: reason?.trim() || "",
				reviewUrl: `${publicAppUrl()}/upload-document/${review.id}`,
			}
		)
	}

	/** Client: an ENP declined the upload or passed their turn, so it stays open for someone else. */
	private async notifyClientUploadNotAccepted(input: {
		clientUserId: string
		enpUserId: string
		title: string
		reviewId: string
		reason?: string | null
		appointmentPurpose: string | null
	}): Promise<void> {
		try {
			const email = await this.emailForUser(input.clientUserId)
			if (!email) return
			const roleLabel =
				(input.appointmentPurpose ?? "notarization") === "consultation" ? "lawyer" : "notary"
			const [clientName, enpName] = await Promise.all([
				this.loadDisplayName(input.clientUserId),
				this.loadDisplayName(input.enpUserId),
			])
			await this.email.sendTransactional(email, "upload_not_accepted", {
				name: clientName,
				enpName,
				title: input.title,
				roleLabel,
				reason: input.reason?.trim() ?? "",
				reviewUrl: `${publicAppUrl()}/upload-document/${input.reviewId}`,
			})
		} catch (error) {
			this.log.warn(
				`upload not accepted email failed for review=${input.reviewId}: ${
					error instanceof Error ? error.message : String(error)
				}`.slice(0, 280)
			)
		}
	}

	private async notifyClientUploadNeedsQuote(review: DocumentReviewRequest): Promise<void> {
		const roleLabel = this.reviewRoleLabel(review)
		const reviewUrl = `${publicAppUrl()}/upload-document/${review.id}`
		const enpName =
			review.enpName ?? (review.enpId ? await this.loadDisplayName(review.enpId) : null)
		const clientEmail = await this.emailForUser(review.clientId)
		if (!clientEmail) return
		await this.email.sendTransactional(clientEmail, "upload_needs_quote", {
			name: review.clientName,
			enpName: enpName ?? `Your ${roleLabel}`,
			title: review.title,
			roleLabel,
			reviewUrl,
		})
	}

	/**
	 * Persist a directed upload that failed before a review existed, email the ENP,
	 * and emit an in-app event so they can follow up (QR / directory pick).
	 */
	private async recordFailedDirectedUploadAttempt(input: {
		enpUserId: string
		clientUserId: string
		title?: string | null
		proposedSlots: readonly string[]
		sessionMode?: string | null
		failureCode: string
		failureMessage: string
		viaQrInvite: boolean
	}): Promise<void> {
		const [clientName, clientEmail, enpName] = await Promise.all([
			this.loadDisplayName(input.clientUserId),
			this.emailForUser(input.clientUserId),
			this.loadDisplayName(input.enpUserId),
		])
		const proposedSlots = input.proposedSlots.filter(slot => typeof slot === "string")
		const [inserted] = await db
			.insert(enpFailedUploadAttempts)
			.values({
				enpUserId: input.enpUserId,
				clientUserId: input.clientUserId,
				clientName,
				clientEmail,
				title: input.title?.trim() || null,
				proposedSlots,
				failureCode: input.failureCode,
				failureMessage: input.failureMessage,
				viaQrInvite: input.viaQrInvite,
				sessionMode: input.sessionMode ?? null,
			})
			.returning({ id: enpFailedUploadAttempts.id })

		const attemptId = inserted?.id
		if (attemptId) {
			this.events.emitToUser(input.enpUserId, "document-review:failed-upload-attempt", {
				attemptId,
				clientId: input.clientUserId,
				clientName,
				viaQrInvite: input.viaQrInvite,
			})
			this.notifySecretaryUsersForEnp(input.enpUserId, "document-review:failed-upload-attempt", {
				attemptId,
				clientId: input.clientUserId,
				clientName,
				viaQrInvite: input.viaQrInvite,
			})
		}

		const enpEmail = await this.emailForUser(input.enpUserId)
		if (!enpEmail) {
			this.log.warn(`failed-upload-attempt ENP email skipped: no email for enp=${input.enpUserId}`)
			return
		}
		await this.email.sendTransactional(enpEmail, "failed_client_upload_attempt", {
			name: enpName,
			clientName,
			clientEmail: clientEmail ?? "",
			title: input.title?.trim() || "an upload",
			reason: input.failureMessage,
			proposedSlot: proposedSlots[0] ?? "",
			...(input.viaQrInvite ? { viaQrInvite: "yes" } : {}),
		})
	}

	/**
	 * Client + assigned ENP: upload is pending and waiting for a quote.
	 * When `viaQrInvite` is set, the ENP email says the client booked via their QR code.
	 */
	private async notifyUploadNeedsQuote(
		review: DocumentReviewRequest,
		opts?: { viaQrInvite?: boolean }
	): Promise<void> {
		const roleLabel = this.reviewRoleLabel(review)
		const reviewUrl = `${publicAppUrl()}/upload-document/${review.id}`
		const enpUserId = review.enpId ?? review.directEnpUserId ?? null
		const enpName = review.enpName ?? (enpUserId ? await this.loadDisplayName(enpUserId) : null)

		await this.notifyClientUploadNeedsQuote(review)

		if (!enpUserId || enpUserId === review.clientId) return
		const enpEmail = await this.emailForUser(enpUserId)
		if (!enpEmail) {
			this.log.warn(
				`upload-needs-quote ENP email skipped: no email for enp=${enpUserId} review=${review.id}`
			)
			return
		}
		await this.email.sendTransactional(enpEmail, "upload_needs_quote_enp", {
			name: enpName ?? `Your ${roleLabel}`,
			clientName: review.clientName,
			title: review.title,
			reviewUrl,
			...(opts?.viaQrInvite ? { viaQrInvite: "yes" } : {}),
		})
	}

	/**
	 * Client + assigned ENP: a quote was just sent.
	 * ENP-prepared uploads keep the specialized "ready to pay" client copy.
	 */
	private async notifyQuoteSent(review: DocumentReviewRequest): Promise<void> {
		const roleLabel = this.reviewRoleLabel(review)
		const reviewUrl = `${publicAppUrl()}/upload-document/${review.id}`
		const totalPhp =
			typeof review.quoteTotalPhp === "number" && review.quoteTotalPhp > 0
				? review.quoteTotalPhp.toLocaleString("en-PH")
				: ""
		const enpName =
			review.enpName ?? (review.enpId ? await this.loadDisplayName(review.enpId) : null)

		const clientEmail = await this.emailForUser(review.clientId)
		if (clientEmail) {
			const clientTemplate =
				(review.initiatedBy ?? "client") === "enp" ? "enp_document_ready_to_pay" : "quote_sent"
			await this.email.sendTransactional(clientEmail, clientTemplate, {
				name: review.clientName,
				enpName: enpName ?? `Your ${roleLabel}`,
				title: review.title,
				totalPhp,
				reviewUrl,
			})
		}

		if (!review.enpId || review.enpId === review.clientId) return
		const enpEmail = await this.emailForUser(review.enpId)
		if (!enpEmail) return
		await this.email.sendTransactional(enpEmail, "quote_sent_enp", {
			name: enpName ?? `Your ${roleLabel}`,
			clientName: review.clientName,
			title: review.title,
			totalPhp,
			reviewUrl,
		})
	}

	/**
	 * Rows left in the removed client accept/deny step (pending, ENP assigned,
	 * clientAcceptedEnpAt null). Stamp the approval as final without changing the
	 * assigned ENP or skipping the quote. A second pass matches nothing.
	 */
	private async promoteLegacyPendingClientAcceptances(
		rows: DocumentReviewRequestRow[]
	): Promise<DocumentReviewRequestRow[]> {
		const legacyIds = rows
			.filter(row =>
				isLegacyPendingClientAcceptance({
					status: row.status,
					initiatedBy: row.initiatedBy,
					enpUserId: row.enpUserId,
					clientAcceptedEnpAt: row.clientAcceptedEnpAt,
				})
			)
			.map(row => row.id)
		if (legacyIds.length === 0) return rows

		const now = new Date()
		const promoted = await db
			.update(documentReviewRequests)
			.set({ clientAcceptedEnpAt: now, updatedAt: now })
			.where(
				and(
					inArray(documentReviewRequests.id, legacyIds),
					eq(documentReviewRequests.status, "pending"),
					eq(documentReviewRequests.initiatedBy, "client"),
					isNotNull(documentReviewRequests.enpUserId),
					isNull(documentReviewRequests.clientAcceptedEnpAt)
				)
			)
			.returning()

		if (promoted.length > 0) {
			void this.notifyPromotedEnpApprovals(promoted).catch(err => {
				this.log.warn(
					`legacy ENP approval finalize failed: ${err instanceof Error ? err.message : String(err)}`
				)
			})
		}

		const promotedById = new Map(promoted.map(row => [row.id, row]))
		return rows.map(row => promotedById.get(row.id) ?? row)
	}

	private async notifyPromotedEnpApprovals(rows: DocumentReviewRequestRow[]): Promise<void> {
		const shaped = await this.shapeMany(rows)
		await Promise.all(
			shaped.map(async review => {
				const row = rows.find(item => item.id === review.id)
				if (!row) return
				const payload = {
					reviewRequestId: row.id,
					status: "pending" as const,
					enpApprovalFinal: true,
				}
				this.events.emitToUser(row.clientUserId, "document-review:updated", payload)
				if (row.enpUserId) {
					this.events.emitToUser(row.enpUserId, "document-review:updated", payload)
				}
				await this.notifyEnpOfClientDecision(review, "accepted")
				await this.notifyClientUploadNeedsQuote(review)
			})
		)
	}

	async claim(ctx: QlegalSessionContext | null, id: string): Promise<DocumentReviewRequest> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const certified = await this.userIsCertifiedEnp(ctx.userId)
		if (!certified) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only certified Electronic Notaries can claim open uploads",
			})
		}

		if (ctx.activeContext === "firm" && (await firmSubOrgIdForEnpUser(ctx.userId))) {
			throw new ORPCError("FORBIDDEN", {
				message: "Firm notaries cannot claim marketplace uploads",
			})
		}

		const [openRow] = await db
			.select({
				clientUserId: documentReviewRequests.clientUserId,
				workspaceSubOrgId: documentReviewRequests.workspaceSubOrgId,
				sessionMode: documentReviewRequests.sessionMode,
				appointmentPurpose: documentReviewRequests.appointmentPurpose,
				expectedSessionSignerCount: documentReviewRequests.expectedSessionSignerCount,
				sessionSignerRoles: documentReviewRequests.sessionSignerRoles,
				sessionSignerSlots: documentReviewRequests.sessionSignerSlots,
				proposedSlots: documentReviewRequests.proposedSlots,
				createdAt: documentReviewRequests.createdAt,
				status: documentReviewRequests.status,
				enpUserId: documentReviewRequests.enpUserId,
				clientRecordingRequested: documentReviewRequests.clientRecordingRequested,
				enpRecordingRequested: documentReviewRequests.enpRecordingRequested,
				uploadLimitMb: documentReviewRequests.uploadLimitMb,
				ctcStage: documentReviewRequests.ctcStage,
			})
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, id))
			.limit(1)
		if (!openRow) {
			throw new ORPCError("NOT_FOUND", { message: `Review request ${id} not found` })
		}
		// RON-127: a Certified True Copy belongs to the ENP who notarized the record. Never claimable.
		if (openRow.ctcStage) {
			throw new ORPCError("FORBIDDEN", { message: CTC_NOT_CLAIMABLE_MESSAGE })
		}
		if (openRow.clientUserId === ctx.userId) {
			throw new ORPCError("FORBIDDEN", { message: "You cannot claim your own upload" })
		}
		if (openRow.status === "open" && !openRow.enpUserId) {
			const staleReason = openPoolCancelInsteadOfReleaseReason({
				createdAt: openRow.createdAt,
				proposedSlots: openRow.proposedSlots,
				sessionSignerSlots: openRow.sessionSignerSlots,
				enpDeclineCount: 0,
				nowMs: Date.now(),
			})
			if (staleReason) {
				const [full] = await db
					.select()
					.from(documentReviewRequests)
					.where(eq(documentReviewRequests.id, id))
					.limit(1)
				if (full) {
					await this.cancelOpenPoolUpload(full, {
						notice: openPoolCancelInsteadOfReleaseNotice(staleReason),
					})
				}
				throw new ORPCError("CONFLICT", {
					message:
						staleReason === "schedule_past"
							? "This upload is no longer available because the proposed meeting time has passed"
							: "This upload is no longer available in the open pool",
				})
			}
		}

		const isConsultation = (openRow.appointmentPurpose ?? "notarization") === "consultation"
		if (!isConsultation) {
			const commission = await assertEnpCommissionAllowsNotarialActs(ctx.userId)
			if (!commission.ok) {
				throw new ORPCError("FORBIDDEN", { message: commission.detail })
			}
		}

		{
			const firmId = await firmSubOrgIdForClientUser(openRow.clientUserId)
			if (firmId && openRow.workspaceSubOrgId === firmId) {
				throw new ORPCError("FORBIDDEN", {
					message: "This upload is limited to the client's law firm",
				})
			}
		}

		const fileRows = await db
			.select({ fileObjectId: documentReviewRequestFiles.fileObjectId })
			.from(documentReviewRequestFiles)
			.where(and(eq(documentReviewRequestFiles.reviewRequestId, id), activeReviewFileSql()))
		const declaredCount = Math.max(2, openRow.expectedSessionSignerCount ?? 2)
		await this.tokens.assertSufficientSessionQredits({
			enpUserId: ctx.userId,
			clientUserId: openRow.clientUserId,
			expectedSessionSignerCount: isConsultation ? 2 : declaredCount,
			sessionSignerRoles: isConsultation
				? defaultSessionSignerRoles(2)
				: (openRow.sessionSignerRoles ?? defaultSessionSignerRoles(declaredCount)),
			documentCount: fileRows.length,
			sessionMode: openRow.sessionMode,
			appointmentPurpose: openRow.appointmentPurpose ?? "notarization",
			clientRecordingRequested: Boolean(openRow.clientRecordingRequested),
			enpRecordingRequested: Boolean(openRow.enpRecordingRequested),
			uploadLimitMb: openRow.uploadLimitMb,
			workspaceSubOrgId: ctx.activeSubOrgId,
		})

		if (await this.enpAlreadyApprovedReview(id, ctx.userId)) {
			throw new ORPCError("FORBIDDEN", {
				message: "You already approved this upload once and cannot approve it again",
			})
		}

		if ((await isEnpApproveLimitEnabled()) && (await this.enpAtExclusiveUploadLimit(ctx.userId))) {
			throw new ORPCError("FORBIDDEN", {
				message: `You already have ${DOCUMENT_REVIEW_ENP_MAX_ACTIVE_EXCLUSIVE_UPLOADS} active approved uploads. Finish or release one before approving another from the pool`,
			})
		}

		const now = new Date()
		const [updated] = await db
			.update(documentReviewRequests)
			.set({
				enpUserId: ctx.userId,
				status: "pending",
				// ENP approval is final. The client is not asked to accept or deny.
				clientAcceptedEnpAt: now,
				/** Fresh 30-minute window for this ENP to send the quote. */
				offersOpenUntil: documentReviewQuoteSendExpiresAt(now),
				updatedAt: now,
			})
			.where(
				and(
					eq(documentReviewRequests.id, id),
					eq(documentReviewRequests.status, "open"),
					isNull(documentReviewRequests.enpUserId)
				)
			)
			.returning()

		if (!updated) {
			throw new ORPCError("CONFLICT", {
				message: "This upload was already approved by another notary or is no longer available",
			})
		}

		await this.recordEnpApproval(updated.id, ctx.userId)
		await this.clearExpiredEnpDenial(updated.id, ctx.userId)

		this.events.emitToUser(updated.clientUserId, "document-review:updated", {
			reviewRequestId: updated.id,
			status: "pending",
			enpApprovalFinal: true,
		})
		if (updated.enpUserId) {
			this.notifySecretaryUsersForEnp(updated.enpUserId, "document-review:updated", {
				reviewRequestId: updated.id,
				status: "pending",
			})
		}
		void this.notifyCertifiedEnpsOfClaimedUpload(
			updated.id,
			updated.clientUserId,
			ctx.userId
		).catch(error => {
			this.log.warn(
				`Could not notify competing ENPs for review=${updated.id}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
		})

		const shaped = (await this.shapeMany([updated], { viewerUserId: ctx.userId }))[0]!
		if ((updated.initiatedBy ?? "client") === "client") {
			void this.notifyClientOfAssignedEnp(shaped).catch(err => {
				this.log.warn(
					`ENP approval email failed for review=${shaped.id}: ${
						err instanceof Error ? err.message : String(err)
					}`
				)
			})
			// Notices that used to fire when the client accepted, once, on this approval.
			void this.notifyEnpOfClientDecision(shaped, "accepted").catch(err => {
				this.log.warn(
					`ENP approval quote email failed for review=${shaped.id}: ${
						err instanceof Error ? err.message : String(err)
					}`
				)
			})
			void this.notifyClientUploadNeedsQuote(shaped).catch(err => {
				this.log.warn(
					`upload-needs-quote client email failed for review=${shaped.id}: ${
						err instanceof Error ? err.message : String(err)
					}`
				)
			})
		}
		return shaped
	}

	/**
	 * Retired. ENP approval is final, so the client cannot accept the notary.
	 * The route stays so an older client gets 409 instead of a missing handler.
	 * Nothing is read or written.
	 */
	async acceptAssignedEnp(
		ctx: QlegalSessionContext | null,
		input: AcceptAssignedEnp
	): Promise<DocumentReviewRequest> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		throw new ORPCError("CONFLICT", {
			message: `Accepting a notary is no longer required (${input.id}). The notary's approval is final.`,
		})
	}

	/**
	 * Retired. ENP approval is final, so the client cannot deny the notary.
	 * The route stays so an older client gets 409 instead of a missing handler.
	 * Nothing is read or written.
	 */
	async denyAssignedEnp(
		ctx: QlegalSessionContext | null,
		input: DenyAssignedEnp
	): Promise<DocumentReviewRequest> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		throw new ORPCError("CONFLICT", {
			message: `Denying a notary is no longer available (${input.id}). The notary's approval is final.`,
		})
	}

	/**
	 * Open-pool marketplace: store a competing ENP quote without claiming the upload.
	 * The client accepts one offer; that acceptance assigns the ENP and finalizes approval.
	 */
	private async sendMarketplaceOffer(
		ctx: QlegalSessionContext,
		row: typeof documentReviewRequests.$inferSelect,
		input: SendDocumentReviewQuote
	): Promise<DocumentReviewRequest> {
		const certified = await this.userIsCertifiedEnp(ctx.userId)
		if (!certified) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only certified Electronic Notaries can quote open uploads",
			})
		}
		// RON-143: a quote may keep an existing legacy request type but never introduce one.
		assertNotarialActForNewWork(
			[input.notarizationType, ...input.lineItems.map(item => item.notarizationType)],
			[row.notarizationType]
		)
		if (ctx.activeContext === "firm" && (await firmSubOrgIdForEnpUser(ctx.userId))) {
			throw new ORPCError("FORBIDDEN", {
				message: "Firm notaries cannot quote marketplace uploads",
			})
		}
		{
			const firmId = await firmSubOrgIdForClientUser(row.clientUserId)
			if (firmId && row.workspaceSubOrgId === firmId) {
				throw new ORPCError("FORBIDDEN", {
					message: "This upload is limited to the client's law firm",
				})
			}
		}

		const until = row.offersOpenUntil?.getTime() ?? 0
		if (!until || until <= Date.now()) {
			throw new ORPCError("BAD_REQUEST", {
				message: "The marketplace offer window has closed for this upload",
			})
		}

		const fileLinks = await this.loadOrderedReviewFiles(row.id)
		if ((row.appointmentPurpose ?? "notarization") !== "consultation") {
			const missingEdst = input.lineItems.find(
				line => notarialActRequiresEdst(line.notarizationType) && (line.edstCount ?? 0) < 1
			)
			if (missingEdst) {
				throw new ORPCError("BAD_REQUEST", { message: EDST_REQUIRED_FOR_ACT_MESSAGE })
			}
		}
		try {
			validateReviewerQuoteConfirmations({
				...input,
				appointmentPurpose: row.appointmentPurpose,
			})
		} catch (error) {
			throw new ORPCError("BAD_REQUEST", {
				message: error instanceof Error ? error.message : "Reviewer confirmations are invalid",
			})
		}
		const isConsultation = (row.appointmentPurpose ?? "notarization") === "consultation"
		if (!isConsultation) {
			const commission = await assertEnpCommissionAllowsNotarialActs(ctx.userId)
			if (!commission.ok) {
				throw new ORPCError("FORBIDDEN", { message: commission.detail })
			}
		}
		const resolvedDurationMinutes = resolveQuoteDurationMinutes({
			inputDurationMinutes: input.durationMinutes,
			storedDurationMinutes: row.quoteDurationMinutes,
			isConsultation,
		})
		const consultationOnlyFee = resolveConsultationPlatformFeePhp({
			hasDocuments: fileLinks.length > 0,
			isConsultation,
			consultationFeePhp: input.consultationFeePhp,
			existingQuoteFeePhp: row.quoteFeePhp,
		})

		if (!fileLinks.length) {
			if (!isConsultation) {
				throw new ORPCError("BAD_REQUEST", {
					message: "This review has no documents to quote",
				})
			}
		} else {
			const linkedIds = new Set(fileLinks.map(f => f.fileObjectId))
			const lineIds = new Set(input.lineItems.map(li => li.fileObjectId))
			if (linkedIds.size !== lineIds.size || [...linkedIds].some(id => !lineIds.has(id))) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Quote must include exactly one line item per uploaded document",
				})
			}
		}

		const parsedQuoteProposedSlots = parseQuoteProposedSlotsForSend(input.quoteProposedSlots)
		const quoteProposedSlots =
			input.clientTimeDecision === "propose_another_time" && input.reviewerProposedSlot
				? [new Date(input.reviewerProposedSlot).toISOString()]
				: parsedQuoteProposedSlots
		const totalFromLines = input.lineItems.reduce((sum, item) => {
			const { feePhp } = resolveQuotedFeeAndEdst(
				item.feePhp,
				item.edstCount,
				item.edstAmountPhp,
				item.edstStamps
			)
			return sum + feePhp
		}, 0)
		const totalPhp = fileLinks.length > 0 ? totalFromLines : (consultationOnlyFee ?? 0)
		quoteExternalPaidFeeOrThrow({
			platformTotalPhp: totalPhp,
			externalPaidFeePhp: input.externalPaidFeePhp,
		})
		assertQuoteFeeRemarks({
			lineItems: input.lineItems,
			isConsultation,
		})

		const marketplaceSeats = isConsultation
			? null
			: resolveQuotedSessionSignerSeats({
					lines: input.lineItems.map(item => ({
						expectedSessionSignerCount: item.expectedSessionSignerCount,
						sessionSignerRoles: item.sessionSignerRoles,
						signingMode: item.signingMode === "pre_signed" ? "pre_signed" : "live",
						sessionSignerSlots: item.sessionSignerSlots,
					})),
					participants: row.hybridParticipants,
					fallbackScheduledAt:
						input.lineItems.find(item => item.sessionSignerSlots?.[0]?.scheduledAt)
							?.sessionSignerSlots?.[0]?.scheduledAt ?? new Date().toISOString(),
					includeHybridParticipants:
						row.sessionMode === "hybrid" &&
						(row.hybridParticipants?.length ?? 0) > 0 &&
						input.lineItems.some(item => item.signingMode !== "pre_signed"),
				})
		const quoteSignerCount = isConsultation ? 2 : marketplaceSeats!.roles.length
		const quoteSignerRoles = isConsultation ? defaultSessionSignerRoles(2) : marketplaceSeats!.roles
		const hybridSignerErrorOnSend = hybridQuoteSignerError({
			sessionMode: row.sessionMode,
			isConsultation,
			signerCount: quoteSignerCount,
		})
		if (hybridSignerErrorOnSend) {
			throw new ORPCError("BAD_REQUEST", { message: hybridSignerErrorOnSend })
		}
		await this.tokens.assertSufficientSessionQredits({
			enpUserId: ctx.userId,
			clientUserId: row.clientUserId,
			expectedSessionSignerCount: quoteSignerCount,
			sessionSignerRoles: quoteSignerRoles,
			documentCount: fileLinks.length,
			sessionMode: row.sessionMode,
			appointmentPurpose: row.appointmentPurpose ?? "notarization",
			durationMinutes: resolvedDurationMinutes,
			clientRecordingRequested: Boolean(row.clientRecordingRequested),
			enpRecordingRequested: sessionUsesVideoMeeting(row.sessionMode)
				? Boolean(input.enpRecordingRequested)
				: false,
			uploadLimitMb: row.uploadLimitMb,
			workspaceSubOrgId: ctx.activeSubOrgId,
		})

		const now = new Date()
		const payload = {
			...input,
			quoteProposedSlots,
		}
		const [existingOffer] = await db
			.select({ id: documentReviewOffers.id })
			.from(documentReviewOffers)
			.where(
				and(
					eq(documentReviewOffers.reviewRequestId, row.id),
					eq(documentReviewOffers.enpUserId, ctx.userId),
					eq(documentReviewOffers.status, "active")
				)
			)
			.limit(1)

		if (existingOffer) {
			await db
				.update(documentReviewOffers)
				.set({
					quoteNotes: input.notes?.trim() || null,
					quoteSecretaryName: (input.secretaryName ?? "").trim() || null,
					quoteSecretaryPhone: (input.secretaryPhone ?? "").trim() || null,
					quoteProposedSlots,
					quoteDurationMinutes: resolvedDurationMinutes,
					quoteFeePhp: consultationOnlyFee,
					enpRecordingRequested: Boolean(input.enpRecordingRequested),
					totalPhp,
					payloadJson: payload as Record<string, unknown>,
					updatedAt: now,
				})
				.where(eq(documentReviewOffers.id, existingOffer.id))
		} else {
			await db.insert(documentReviewOffers).values({
				reviewRequestId: row.id,
				enpUserId: ctx.userId,
				status: "active",
				quoteNotes: input.notes?.trim() || null,
				quoteSecretaryName: (input.secretaryName ?? "").trim() || null,
				quoteSecretaryPhone: (input.secretaryPhone ?? "").trim() || null,
				quoteProposedSlots,
				quoteDurationMinutes: resolvedDurationMinutes,
				quoteFeePhp: consultationOnlyFee,
				enpRecordingRequested: Boolean(input.enpRecordingRequested),
				totalPhp,
				payloadJson: payload as Record<string, unknown>,
				createdAt: now,
				updatedAt: now,
			})
		}

		this.events.emitToUser(row.clientUserId, "document-review:updated", {
			reviewRequestId: row.id,
			status: "open",
		})

		const [refreshed] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, row.id))
			.limit(1)
		return (await this.shapeMany([refreshed ?? row]))[0]!
	}

	/** Assign the chosen open-pool offer onto the request, then run the normal sendQuote path. */
	private async applyMarketplaceOfferForAccept(
		_clientCtx: QlegalSessionContext,
		row: typeof documentReviewRequests.$inferSelect,
		offerId: string
	): Promise<typeof documentReviewRequests.$inferSelect> {
		const [offer] = await db
			.select()
			.from(documentReviewOffers)
			.where(
				and(
					eq(documentReviewOffers.id, offerId),
					eq(documentReviewOffers.reviewRequestId, row.id),
					eq(documentReviewOffers.status, "active")
				)
			)
			.limit(1)
		if (!offer) {
			throw new ORPCError("NOT_FOUND", { message: "Offer not found or no longer available" })
		}
		if (row.status !== "open" || row.enpUserId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This upload is no longer open for marketplace offers",
			})
		}
		if (isNotarialAppointment(row)) {
			// T-007 re-review: check the offering ENP before the claim below writes anything, so a
			// revoked or pending ENP's offer can't leave the review stuck `pending` on them.
			await assertAppointmentNotarizationNotFrozen({ ...row, enpUserId: offer.enpUserId })
			await assertEnpCanNotarize(offer.enpUserId)
		}

		const now = new Date()
		const [claimed] = await db
			.update(documentReviewRequests)
			.set({
				enpUserId: offer.enpUserId,
				status: "pending",
				updatedAt: now,
			})
			.where(
				and(
					eq(documentReviewRequests.id, row.id),
					eq(documentReviewRequests.status, "open"),
					isNull(documentReviewRequests.enpUserId)
				)
			)
			.returning()
		if (!claimed) {
			throw new ORPCError("CONFLICT", {
				message: "Another offer was already accepted for this upload",
			})
		}

		const payload = offer.payloadJson as unknown as SendDocumentReviewQuote
		// Open-pool accept must use the ENP's personal wallet workspace — never the
		// client's activeSubOrgId (workspace isolation would make the ENP look broke).
		const enpCtx = await this.buildEnpSessionContext(offer.enpUserId)
		try {
			await this.sendQuote(enpCtx, {
				...payload,
				id: row.id,
			})
		} catch (error) {
			if (
				error instanceof ORPCError &&
				error.code === "FORBIDDEN" &&
				typeof error.message === "string" &&
				error.message.includes("Qredit") &&
				error.message.includes("before approving this upload")
			) {
				throw new ORPCError("FORBIDDEN", {
					message:
						"This notary no longer has enough Qredits for this session. Choose another offer or try again later.",
				})
			}
			throw error
		}

		await db
			.update(documentReviewOffers)
			.set({ status: "accepted", updatedAt: now })
			.where(eq(documentReviewOffers.id, offer.id))
		await db
			.update(documentReviewOffers)
			.set({ status: "withdrawn", updatedAt: now })
			.where(
				and(
					eq(documentReviewOffers.reviewRequestId, row.id),
					ne(documentReviewOffers.id, offer.id),
					eq(documentReviewOffers.status, "active")
				)
			)

		const [refreshed] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, row.id))
			.limit(1)
		if (!refreshed) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Review missing after offer apply" })
		}
		return refreshed
	}

	/**
	 * Client chooses one marketplace offer. Assigns the ENP and runs sendQuote so the
	 * request becomes quote_sent for the normal pay / accept flow.
	 */
	async selectOffer(
		ctx: QlegalSessionContext | null,
		input: SelectDocumentReviewOffer
	): Promise<DocumentReviewRequest> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, input.id))
			.limit(1)
		if (!row) {
			throw new ORPCError("NOT_FOUND", { message: `Review request ${input.id} not found` })
		}
		if (row.clientUserId !== ctx.userId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the client can select a marketplace offer",
			})
		}

		const refreshed = await this.applyMarketplaceOfferForAccept(ctx, row, input.offerId.trim())
		return (await this.shapeMany([refreshed]))[0]!
	}

	async approve(
		ctx: QlegalSessionContext | null,
		input: ApproveDocumentReviewRequest
	): Promise<ApproveDocumentReviewRequestResponse> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const row = await this.assertEnpCanRespondToReview(ctx, input.id, {
			allowedStatuses: ["pending"],
		})

		if (input.approvalPath === "meeting") {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Remote (REN) reviews require sending a quote first. Use send-quote after validating the document.",
			})
		}
		if (sessionUsesVideoMeeting(row.sessionMode)) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Remote (REN) and hybrid reviews require sending a quote first. Use send-quote after validating the document.",
			})
		}
		throw new ORPCError("BAD_REQUEST", {
			message: "Send a quote first. The client must accept before QuickSign begins.",
		})
	}

	/**
	 * Open-pool reviews reserve only the client's email at upload, so a participant may share the
	 * email of the ENP who later claimed the review. That person cannot be both notary and signer.
	 */
	private async assertEnpIsNotHybridParticipant(
		row: typeof documentReviewRequests.$inferSelect
	): Promise<void> {
		const participants = row.hybridParticipants ?? []
		if (!row.enpUserId || participants.length === 0) return
		const [enp] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, row.enpUserId))
			.limit(1)
		const enpEmail = enp?.email?.trim().toLowerCase()
		if (!enpEmail) return
		if (participants.some(p => p.email.trim().toLowerCase() === enpEmail)) {
			throw new ORPCError("BAD_REQUEST", {
				message: `${enpEmail} is listed as a participant on this request. The notary cannot also be a signer; remove that participant before sending the quote.`,
			})
		}
	}

	async sendQuote(
		ctx: QlegalSessionContext | null,
		input: SendDocumentReviewQuote
	): Promise<DocumentReviewRequest> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [existing] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, input.id))
			.limit(1)
		if (!existing) {
			throw new ORPCError("NOT_FOUND", { message: `Review request ${input.id} not found` })
		}

		// Open-pool exclusivity: ENP must approve (claim) before sending a quote.
		// That approval is final — sending a quote does not wait for the client.
		if (existing.status === "open" && !existing.enpUserId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Approve this upload first, then send a quote",
			})
		}

		// Allow quote_sent so ENPs can update a quote, and recover if a prior send
		// updated status before a later step failed (e.g. zero-fee payment shell).
		// ENP Secretaries send quotes on the ENP's behalf (assertEnpCanRespondToReview
		// admits them); the quote stays attributed to row.enpUserId either way.
		const row = await this.assertEnpCanRespondToReview(ctx, input.id, {
			allowedStatuses: ["pending", "quote_sent"],
		})
		if (
			row.status === "pending" &&
			!row.quoteSentAt &&
			row.offersOpenUntil &&
			row.offersOpenUntil.getTime() <= Date.now()
		) {
			throw new ORPCError("BAD_REQUEST", {
				message: "The 30-minute window to send a quote has ended for this upload.",
			})
		}
		if (row.hybridSetupLockedAt) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Signing setup is locked because the quote has been paid.",
			})
		}
		// Re-sending a hybrid quote clears the setup confirmation and withdraws the payment link,
		// which cannot stop a card / TLPE checkout or a submitted direct-payment proof.
		if (row.sessionMode === "hybrid") {
			await assertQuoteAppointmentPaymentNotInFlight(
				row.quoteAppointmentId,
				HYBRID_QUOTE_PAYMENT_IN_FLIGHT_MESSAGE
			)
			await this.assertEnpIsNotHybridParticipant(row)
		}

		const parsedQuoteProposedSlots = parseQuoteProposedSlotsForSend(input.quoteProposedSlots)
		const quoteProposedSlots =
			input.clientTimeDecision === "propose_another_time" && input.reviewerProposedSlot
				? [new Date(input.reviewerProposedSlot).toISOString()]
				: parsedQuoteProposedSlots

		const fileLinks = await this.loadOrderedReviewFiles(row.id)
		try {
			validateReviewerQuoteConfirmations({
				...input,
				appointmentPurpose: row.appointmentPurpose,
			})
		} catch (error) {
			throw new ORPCError("BAD_REQUEST", {
				message: error instanceof Error ? error.message : "Reviewer confirmations are invalid",
			})
		}
		const isConsultation = (row.appointmentPurpose ?? "notarization") === "consultation"
		// The dialog disables the button without it; this is the rule, not the decoration.
		if (isConsultation && input.professionalAcknowledgmentAccepted !== true) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Accept the Online Consultation Disclaimer and Professional Acknowledgment before sending this quote.",
			})
		}
		const meetingAddress =
			!isConsultation && row.sessionMode === "in_person"
				? normalizeMeetingAddress(input.meetingAddress ?? "")
				: ""
		if (!isConsultation && row.sessionMode === "in_person" && !meetingAddress) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Add the meeting address for this in-person session",
			})
		}
		const resolvedDurationMinutes = resolveQuoteDurationMinutes({
			inputDurationMinutes: input.durationMinutes,
			storedDurationMinutes: row.quoteDurationMinutes,
			isConsultation,
		})
		const consultationOnlyFee = resolveConsultationPlatformFeePhp({
			hasDocuments: fileLinks.length > 0,
			isConsultation,
			consultationFeePhp: input.consultationFeePhp,
			existingQuoteFeePhp: row.quoteFeePhp,
		})

		if (!fileLinks.length) {
			if (!isConsultation) {
				throw new ORPCError("BAD_REQUEST", {
					message: "This review has no documents to quote",
				})
			}
			if (input.lineItems.length > 0) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Consultation quotes without documents cannot include document line items",
				})
			}
		} else {
			const linkedIds = new Set(fileLinks.map(f => f.fileObjectId))
			const lineIds = new Set(input.lineItems.map(li => li.fileObjectId))
			if (linkedIds.size !== lineIds.size || [...linkedIds].some(id => !lineIds.has(id))) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Quote must include exactly one line item per uploaded document",
				})
			}
		}

		const quoteFallbackSchedule = resolveConsultationQuoteSchedule({
			consultationScheduledAt: isConsultation
				? parseConsultationScheduledAtForSend(input.consultationScheduledAt)
				: null,
			quoteProposedSlots,
			clientProposedSlots: row.proposedSlots,
		})
		// Each document keeps the seats the ENP quoted for that file.
		// Hybrid guests can add session seats, but they do not pad every document.
		const resolvedLineSlots = new Map<string, SessionSignerSlot[]>()
		const resolvedLineModes = new Map<string, "live" | "pre_signed">()
		for (const item of input.lineItems) {
			const lineSigningMode = normalizeReviewSigningMode(row.sessionMode, item.signingMode)
			resolvedLineModes.set(item.fileObjectId, lineSigningMode)
			try {
				resolvedLineSlots.set(
					item.fileObjectId,
					resolveLineSessionSignerSlots({
						sessionSignerSlots: item.sessionSignerSlots,
						sessionSignerRoles: item.sessionSignerRoles,
						signingMode: lineSigningMode,
						fallbackScheduledAt: quoteFallbackSchedule,
					})
				)
			} catch (error) {
				throw new ORPCError("BAD_REQUEST", {
					message: error instanceof Error ? error.message : "Invalid signer schedules",
				})
			}
		}
		const consultationRoles = defaultSessionSignerRoles(2)
		const sessionSeats = isConsultation
			? {
					roles: consultationRoles,
					slots: resolveLineSessionSignerSlots({
						sessionSignerRoles: consultationRoles,
						fallbackScheduledAt: quoteFallbackSchedule,
					}),
				}
			: resolveQuotedSessionSignerSeats({
					lines: input.lineItems.map(item => {
						const slots = resolvedLineSlots.get(item.fileObjectId) ?? []
						return {
							signingMode: resolvedLineModes.get(item.fileObjectId) ?? "live",
							sessionSignerSlots: slots,
							sessionSignerRoles: rolesFromSessionSignerSlots(slots),
							expectedSessionSignerCount: slots.length,
						}
					}),
					participants: row.hybridParticipants,
					fallbackScheduledAt: quoteFallbackSchedule,
					includeHybridParticipants:
						row.sessionMode === "hybrid" &&
						(row.hybridParticipants?.length ?? 0) > 0 &&
						[...resolvedLineModes.values()].some(mode => mode !== "pre_signed"),
				})
		const quoteSignerSlots = sessionSeats.slots
		const quoteSignerCount = sessionSeats.roles.length
		const quoteSignerRoles = sessionSeats.roles
		const hybridSignerError = hybridQuoteSignerError({
			sessionMode: row.sessionMode,
			isConsultation,
			signerCount: quoteSignerCount,
		})
		if (hybridSignerError) {
			throw new ORPCError("BAD_REQUEST", { message: hybridSignerError })
		}
		const quoteEnpId = requireAssignedEnpUserId(row)
		const quoteEnpStarts = quoteSignerSlots
			.filter(slot => slot.role === "enp")
			.map(slot => slot.scheduledAt)
		// IEN may overlap REN; REN sessions sync to Google and would falsely conflict.
		// Notarization times may overlap, so Google Calendar busy only blocks consultations.
		if (isConsultation && row.sessionMode !== "in_person") {
			await this.googleCalendar.assertSlotsAvailable(
				quoteEnpId,
				quoteEnpStarts,
				resolvedDurationMinutes
			)
		}
		if (!isConsultation && quoteEnpStarts.length > 0) {
			await assertNotarizationSlotsOpen({
				enpId: quoteEnpId,
				starts: quoteEnpStarts,
				holdMinutes: resolvedDurationMinutes,
				sessionMode: row.sessionMode,
				excludeReviewId: row.id,
				excludeAppointmentId: row.quoteAppointmentId ?? undefined,
			})
		}
		await this.tokens.assertSufficientSessionQredits({
			enpUserId: quoteEnpId,
			clientUserId: row.clientUserId,
			expectedSessionSignerCount: quoteSignerCount,
			sessionSignerRoles: quoteSignerRoles,
			documentCount: fileLinks.length,
			sessionMode: row.sessionMode,
			appointmentPurpose: row.appointmentPurpose ?? "notarization",
			durationMinutes: resolvedDurationMinutes,
			clientRecordingRequested: Boolean(row.clientRecordingRequested),
			enpRecordingRequested: sessionUsesVideoMeeting(row.sessionMode)
				? Boolean(input.enpRecordingRequested)
				: false,
			uploadLimitMb: row.uploadLimitMb,
			workspaceSubOrgId: await this.tokens.resolveEnpWalletWorkspaceForActor(
				ctx,
				requireAssignedEnpUserId(row)
			),
		})

		const inputQuoteTotalPhp =
			(consultationOnlyFee ?? 0) +
			input.lineItems.reduce(
				(sum, li) =>
					sum +
					resolveQuotedFeeAndEdst(li.feePhp, li.edstCount, li.edstAmountPhp, li.edstStamps).feePhp,
				0
			)
		const resolvedPaymentChannel =
			inputQuoteTotalPhp === 0
				? input.paymentChannel === "billing_arrangement"
					? "billing_arrangement"
					: "waived"
				: input.paymentChannel
		let quoteExternalPaidFeePhp = quoteExternalPaidFeeOrThrow({
			platformTotalPhp: inputQuoteTotalPhp,
			externalPaidFeePhp: input.externalPaidFeePhp,
			paymentChannel: resolvedPaymentChannel,
		})
		assertQuoteFeeRemarks({
			lineItems: input.lineItems,
			isConsultation,
		})
		const isBillingArrangement = resolvedPaymentChannel === "billing_arrangement"
		const isWaived = resolvedPaymentChannel === "waived"
		const isCash = resolvedPaymentChannel === "cash"
		const clientChoosesPayment =
			inputQuoteTotalPhp > 0 && !resolvedPaymentChannel && !isBillingArrangement
		if (isCash) {
			const purpose = row.appointmentPurpose ?? "notarization"
			const cashSession = row.sessionMode === "remote" || row.sessionMode === "in_person"
			if (purpose !== "notarization" || !cashSession) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Cash quotes are available for remote and in-person notarization only",
				})
			}
		}
		if (isWaived && inputQuoteTotalPhp > 0) {
			throw new ORPCError("BAD_REQUEST", { message: WAIVED_FEE_PLATFORM_BALANCE_MESSAGE })
		}
		// RON-143: a quote may keep an existing legacy request type but never introduce one.
		assertNotarialActForNewWork(
			[
				input.notarizationType,
				...effectiveQuoteNotarizationTypes(input.lineItems, fileLinks).map(t => t.notarizationType),
			],
			[row.notarizationType, ...fileLinks.map(file => file.notarizationType)]
		)
		// RON-126: a Certified True Copy is quoted only after approval, through sendCtcQuote. A
		// booking quote can never turn a document into one.
		if (
			row.ctcStage ||
			reviewRequiresCtcDecision(
				{ notarizationType: input.notarizationType ?? null },
				effectiveQuoteNotarizationTypes(input.lineItems, fileLinks)
			)
		) {
			throw new ORPCError("BAD_REQUEST", { message: CTC_BOOKING_QUOTE_MESSAGE })
		}
		const billingCompanyId = input.billingCompanyId?.trim() || null
		if (isBillingArrangement) {
			const enpUserId = requireAssignedEnpUserId(row)
			if (!billingCompanyId) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Select a billing company with a monthly retainer.",
				})
			}
			if (typeof input.externalPaidFeePhp === "number" && input.externalPaidFeePhp >= 1) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"Billing arrangement uses a company monthly retainer only. Remove the outside fee amount.",
				})
			}
			if (inputQuoteTotalPhp > 0) {
				await this.clientBilling.assertRetainerCoverage(
					enpUserId,
					billingCompanyId,
					inputQuoteTotalPhp
				)
			} else {
				await this.clientBilling.assertActiveRetainerForCompany(enpUserId, billingCompanyId)
			}
			quoteExternalPaidFeePhp = null
		}
		const useExternalPayment =
			inputQuoteTotalPhp > 0 &&
			resolvedPaymentChannel === "external" &&
			!isBillingArrangement &&
			!clientChoosesPayment
		const usePaymongo =
			inputQuoteTotalPhp > 0 &&
			resolvedPaymentChannel === "paymongo" &&
			!isBillingArrangement &&
			!clientChoosesPayment
		if (useExternalPayment) {
			await this.quoteExternalPayment.saveEnpDetails(
				requireAssignedEnpUserId(row),
				input.externalPayment!
			)
		} else if (clientChoosesPayment && input.externalPayment) {
			await this.quoteExternalPayment.saveEnpDetails(
				requireAssignedEnpUserId(row),
				input.externalPayment
			)
		} else if (usePaymongo) {
			try {
				await this.quotePaymongo.assertCanIssue(
					requireAssignedEnpUserId(row),
					row.workspaceSubOrgId
				)
			} catch (error) {
				throw new ORPCError("SERVICE_UNAVAILABLE", {
					message:
						error instanceof Error ? error.message : "PayMongo is not configured on this server",
				})
			}
		} else if (
			inputQuoteTotalPhp > 0 &&
			!isCash &&
			!isBillingArrangement &&
			!isWaived &&
			!clientChoosesPayment
		) {
			await this.quoteEinvoice.assertCanInvoiceQuote(
				requireAssignedEnpUserId(row),
				row.workspaceSubOrgId
			)
		}

		const bookedTypes = await db
			.select({ enpDocumentTypeId: documentReviewRequestDocumentTypes.enpDocumentTypeId })
			.from(documentReviewRequestDocumentTypes)
			.where(eq(documentReviewRequestDocumentTypes.reviewRequestId, row.id))
		const bookedTypeIds = new Set(bookedTypes.map(t => t.enpDocumentTypeId))
		const quoteEnpTypeIds = [
			...new Set(
				input.lineItems
					.map(li => li.enpDocumentTypeId?.trim())
					.filter((id): id is string => Boolean(id))
			),
		]
		const catalogRows = quoteEnpTypeIds.length
			? await this.enpDocTypes.resolveAndValidateSelection({
					enpId: requireAssignedEnpUserId(row),
					documentTypeIds: quoteEnpTypeIds,
				})
			: []
		const enpCatalogTypeIds = new Set(catalogRows.map(t => t.id))

		const catalogById = new Map(catalogRows.map(row => [row.id, row.name]))
		const now = new Date()
		const quoteClientEmail = input.lineItems.some(item => item.signingParties?.length)
			? ((
					await db
						.select({ email: users.email })
						.from(users)
						.where(eq(users.id, row.clientUserId))
						.limit(1)
				)[0]?.email ?? null)
			: null
		for (const item of input.lineItems) {
			const enpDocTypeId = item.enpDocumentTypeId?.trim()
			const freeTextDocumentType = item.documentType?.trim()
			if (!enpDocTypeId && !freeTextDocumentType) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Each document in the quote must have a document type",
				})
			}
			if (enpDocTypeId) {
				if (bookedTypeIds.size > 0 && !bookedTypeIds.has(enpDocTypeId)) {
					throw new ORPCError("BAD_REQUEST", {
						message: "Document type is not part of this review request",
					})
				}
				if (!enpCatalogTypeIds.has(enpDocTypeId)) {
					throw new ORPCError("BAD_REQUEST", {
						message: "Document type is not valid for this ENP",
					})
				}
			}
			const catalogDocumentType = enpDocTypeId ? catalogById.get(enpDocTypeId)?.trim() : undefined
			const resolvedDocumentType = catalogDocumentType ?? freeTextDocumentType
			const lineSigningMode =
				resolvedLineModes.get(item.fileObjectId) ??
				normalizeReviewSigningMode(row.sessionMode, item.signingMode)
			const lineSignerSlots = resolvedLineSlots.get(item.fileObjectId) ?? []
			const lineSignerCount = lineSignerSlots.length
			const lineSignerRoles = rolesFromSessionSignerSlots(lineSignerSlots)
			const roleError = validateSessionSignerRolesForSigningMode(lineSignerRoles, lineSigningMode)
			if (roleError) {
				throw new ORPCError("BAD_REQUEST", { message: roleError })
			}
			const { feePhp, edstCount, edstAmountPhp } = resolveQuotedFeeAndEdst(
				item.feePhp,
				item.edstCount,
				item.edstAmountPhp,
				item.edstStamps
			)
			const feeRemarks = persistedNotarialQuoteFeeRemarks({
				feePhp,
				feeRemarks: item.feeRemarks,
				isConsultation,
			})
			const edst = persistedEdstQuote({
				edstCount,
				edstAmountPhp,
				edstAtcCode: item.edstAtcCode,
				edstStamps: item.edstStamps,
			})
			const [existingFile] = await db
				.select({ clientSigningDetails: documentReviewRequestFiles.clientSigningDetails })
				.from(documentReviewRequestFiles)
				.where(
					and(
						eq(documentReviewRequestFiles.reviewRequestId, row.id),
						eq(documentReviewRequestFiles.fileObjectId, item.fileObjectId)
					)
				)
				.limit(1)
			const storedDetails = readClientSigningDetails(existingFile?.clientSigningDetails)
			// The ENP confirms the signers on the quote; their list replaces the client's.
			const existingDetails = resolveQuoteLineSigningParties({
				stored: storedDetails,
				signingParties: item.signingParties,
				signingMode: lineSigningMode,
				clientEmail: quoteClientEmail,
				sessionMode: row.sessionMode,
				isConsultation,
			})
			let nextClientSigningDetails = existingDetails
			if (existingDetails && item.partySigningStatuses && item.partySigningStatuses.length > 0) {
				if (item.partySigningStatuses.length !== existingDetails.parties.length) {
					throw new ORPCError("BAD_REQUEST", {
						message: "Party signing statuses must cover every client signing party.",
					})
				}
				const applied = applyQuotePartySigningStatuses(
					{
						...existingDetails,
						mode: lineSigningMode === "pre_signed" ? "pre_signed" : "live",
					},
					item.partySigningStatuses
				)
				const parsed = DocumentSigningDetailsSchema.safeParse(applied)
				if (!parsed.success) {
					const issue = parsed.error.issues[0]
					const partyMatch = issue?.path?.[0] === "parties" ? Number(issue.path[1]) : NaN
					const partyLabel = Number.isFinite(partyMatch) ? `Party ${partyMatch + 1}: ` : ""
					throw new ORPCError("BAD_REQUEST", {
						message:
							`${partyLabel}${issue?.message ?? "Invalid party signing status update."}`.trim(),
					})
				}
				assertPartySigningStatuses(parsed.data)
				nextClientSigningDetails = parsed.data
			} else if (
				existingDetails &&
				(existingDetails.mode !== lineSigningMode ||
					(lineSigningMode === "pre_signed" &&
						isStaleAllUnsignedUnderPreSignedMode(existingDetails)))
			) {
				// Mode-only flip (or stale all-Unsigned under pre_signed): align party statuses
				// so pre_signed parties become DocOnChain Viewers, not Signers.
				nextClientSigningDetails = reconcileSigningDetailsForMode(
					existingDetails,
					lineSigningMode === "pre_signed" ? "pre_signed" : "live"
				)
			}
			if (!isConsultation) {
				assertQuoteLineHasSigner(nextClientSigningDetails, lineSigningMode)
			}
			await db
				.update(documentReviewRequestFiles)
				.set({
					notarizationType: item.notarizationType,
					feePhp,
					feeRemarks,
					enpDocumentTypeId: enpDocTypeId ?? null,
					signingMode: lineSigningMode,
					clientSigningMode: lineSigningMode,
					expectedSessionSignerCount: lineSignerCount,
					sessionSignerRoles: lineSignerRoles,
					sessionSignerSlots: lineSignerSlots,
					...(resolvedDocumentType ? { documentType: resolvedDocumentType } : {}),
					...(item.purposeOfNotarization !== undefined && !isConsultation
						? { purposeOfNotarization: item.purposeOfNotarization.trim() || null }
						: {}),
					...(nextClientSigningDetails ? { clientSigningDetails: nextClientSigningDetails } : {}),
					documentTypeConfirmedAt: now,
					signingStatusConfirmedAt: item.signingStatusConfirmed === true ? now : null,
					edstCount: edst.edstCount,
					edstAmountCentavos: edst.edstAmountCentavos,
					edstAtcCode: edst.edstAtcCode,
					edstStamps: edst.edstStamps,
				})
				.where(
					and(
						eq(documentReviewRequestFiles.reviewRequestId, row.id),
						eq(documentReviewRequestFiles.fileObjectId, item.fileObjectId)
					)
				)
			await db
				.update(appointmentDocuments)
				.set({
					notarizationType: item.notarizationType,
					...(resolvedDocumentType ? { documentType: resolvedDocumentType } : {}),
				})
				.where(eq(appointmentDocuments.fileObjectId, item.fileObjectId))
		}

		// Persist unique ENP catalog types from the quote so same-type files share one Document Type section.
		if (catalogRows.length) {
			await db
				.delete(documentReviewRequestDocumentTypes)
				.where(eq(documentReviewRequestDocumentTypes.reviewRequestId, row.id))
			await db.insert(documentReviewRequestDocumentTypes).values(
				catalogRows.map(t => ({
					reviewRequestId: row.id,
					enpDocumentTypeId: t.id,
					pricePhpSnapshot: Math.floor(t.pricePhp),
					createdAt: now,
				}))
			)
		}

		const primaryNotarizationType =
			input.notarizationType ?? input.lineItems[0]?.notarizationType ?? row.notarizationType
		const quoteSigningMode = deriveReviewSigningModeFromQuoteLineItems(input.lineItems)

		rejectRetiredQueuedAdmission(input.signerAdmissionMode)
		let signerAdmissionMode = row.signerAdmissionMode ?? DEFAULT_SIGNER_ADMISSION_MODE
		if (input.signerAdmissionMode !== undefined) {
			signerAdmissionMode = DEFAULT_SIGNER_ADMISSION_MODE
		}

		const [updated] = await db
			.update(documentReviewRequests)
			.set({
				status: "quote_sent",
				// The client must re-confirm the signing setup the ENP just quoted.
				hybridSetupConfirmedAt: null,
				...(primaryNotarizationType ? { notarizationType: primaryNotarizationType } : {}),
				signingMode: normalizeReviewSigningMode(row.sessionMode, quoteSigningMode),
				expectedSessionSignerCount: quoteSignerCount,
				sessionSignerRoles: quoteSignerRoles,
				sessionSignerSlots: quoteSignerSlots,
				signerAdmissionMode,
				quoteSentAt: now,
				quoteExpiresAt: null,
				/** Quote-send timer ends once a quote is out; payment uses quoteExpiresAt later. */
				offersOpenUntil: null,
				// The record of the undertaking, not just the fact a quote went out.
				...(isConsultation ? { lawyerAcknowledgmentAcceptedAt: now } : {}),
				quoteVatApplied: await resolveEnpQuoteVatApplied(requireAssignedEnpUserId(row)),
				quoteNotes: input.notes?.trim() || null,
				quoteSecretaryName: (input.secretaryName ?? "").trim() || null,
				quoteSecretaryPhone: (input.secretaryPhone ?? "").trim() || null,
				quoteProposedSlots,
				quoteClientTimeDecision: input.clientTimeDecision,
				quoteReviewerProposedSlot: input.reviewerProposedSlot
					? new Date(input.reviewerProposedSlot)
					: null,
				quoteScheduledAt: areSignerSchedulesShared(quoteSignerSlots)
					? sharedOrEarliestSignerSchedule(quoteSignerSlots)
					: null,
				quoteDurationMinutes: resolvedDurationMinutes,
				quoteMeetingAddress: meetingAddress || null,
				quoteFeePhp: consultationOnlyFee,
				quoteFeeRemarks: fileLinks.length === 0 ? normalizeFeeRemarks(input.quoteFeeRemarks) : null,
				quoteExternalPaidFeePhp,
				quoteBillingCompanyId: isBillingArrangement ? billingCompanyId : null,
				quotePaymentChannel: clientChoosesPayment
					? null
					: isBillingArrangement
						? "billing_arrangement"
						: isWaived
							? "waived"
							: isCash
								? "cash"
								: useExternalPayment
									? "external"
									: usePaymongo
										? "paymongo"
										: "altpaynet",
				enpRecordingRequested: sessionUsesVideoMeeting(row.sessionMode)
					? Boolean(input.enpRecordingRequested)
					: false,
				updatedAt: now,
			})
			.where(eq(documentReviewRequests.id, row.id))
			.returning()

		if (!updated) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Quote update failed" })
		}
		if (meetingAddress) {
			await rememberEnpMeetingAddress(requireAssignedEnpUserId(row), meetingAddress)
		}

		this.events.emitToUser(row.clientUserId, "document-review:updated", {
			reviewRequestId: row.id,
			status: "quote_sent",
		})
		if (row.enpUserId) {
			this.notifySecretaryUsersForEnp(row.enpUserId, "document-review:updated", {
				reviewRequestId: row.id,
				status: "quote_sent",
			})
		}

		await this.prepareQuotePaymentAfterSend(updated, useExternalPayment)

		const [refreshed] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, row.id))
			.limit(1)
		if (!refreshed) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Quote update failed" })
		}
		const shaped = (await this.shapeMany([refreshed]))[0]!
		void this.notifyQuoteSent(shaped).catch(err => {
			this.log.warn(
				`quote-sent email failed for review=${shaped.id}: ${
					err instanceof Error ? err.message : String(err)
				}`
			)
		})
		return shaped
	}

	/**
	 * RON-209: the originating ENP's "Certify the copy" when the automatic paid -> QuickSign
	 * handoff stalled. Runs the same handoff now and lets its error reach the ENP (for example,
	 * missing attestation text) instead of failing silently in the retry cron.
	 */
	async startCtcCertification(
		ctx: QlegalSessionContext | null,
		id: string
	): Promise<DocumentReviewRequest> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const [row] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, id))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Review request ${id} not found` })
		if (!row.ctcStage || row.enpUserId !== ctx.userId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the notary who notarized the record can certify this copy",
			})
		}
		const [apt] = row.quoteAppointmentId
			? await db
					.select({ status: appointments.status })
					.from(appointments)
					.where(eq(appointments.id, row.quoteAppointmentId))
					.limit(1)
			: []
		const decision = decideCtcStartCertification(row, apt?.status ?? null)
		if (decision.kind === "blocked") {
			throw new ORPCError("BAD_REQUEST", { message: decision.message })
		}
		if (decision.kind === "start") {
			const appointmentId = row.quoteAppointmentId!
			if (decision.confirmAppointment) {
				await tryConfirmAppointmentAfterOnlineBookingPayment(appointmentId, (clientId, enpId) => {
					const payload = { appointmentId, status: "confirmed" as const }
					this.events.emitToUser(clientId, "appointments:updated", payload)
					if (enpId !== clientId) this.events.emitToUser(enpId, "appointments:updated", payload)
					this.notifySecretaryUsersForEnp(enpId, "appointments:updated", payload)
				})
			}
			// Errors (for example missing attestation text) propagate to the ENP as-is.
			const started = await this.finalizeInPersonQuoteAfterOnlinePayment(appointmentId)
			if (!started) {
				throw new ORPCError("BAD_REQUEST", { message: CTC_START_HANDOFF_FAILED_MESSAGE })
			}
		}
		const [current] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, id))
			.limit(1)
		return (await this.shapeMany([current ?? row], { viewerUserId: ctx.userId }))[0]!
	}

	/**
	 * RON-126: after approving a Certified True Copy, the originating ENP sets the fee and sends
	 * the quote. It reuses the booking-quote record and payment plumbing (the client chooses direct
	 * payment with proof the ENP confirms, or AltPayNet after the quote is sent), without the
	 * session fields a CTC does not have (no meeting, no slots, the ENP signs alone).
	 */
	/** RON-141: a CTC quote needs direct-payment details on file or AltPayNet invoicing. */
	private async assertCtcQuoteHasPayableChannel(
		enpUserId: string,
		workspaceSubOrgId: string | null
	): Promise<void> {
		const [enp] = await db
			.select({ details: enpProfiles.externalPaymentDetails })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)
		let canInvoice = false
		if (!enp?.details) {
			try {
				await this.quoteEinvoice.assertCanInvoiceQuote(enpUserId, workspaceSubOrgId)
				canInvoice = true
			} catch {
				/* AltPayNet is not available for this ENP or workspace. */
			}
		}
		const channels = ctcClientPaymentChannels({
			hasExternalDetails: Boolean(enp?.details),
			canInvoice,
		})
		if (channels.length === 0) {
			throw new ORPCError("BAD_REQUEST", { message: CTC_NO_PAYMENT_CHANNEL_MESSAGE })
		}
	}

	async sendCtcQuote(
		ctx: QlegalSessionContext | null,
		input: SendCtcReviewQuote
	): Promise<DocumentReviewRequest> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const [row] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, input.id))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Review request ${input.id} not found` })
		if (row.enpUserId !== ctx.userId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the notary who notarized the record can quote this Certified True Copy",
			})
		}
		const blocked = ctcQuoteBlockedMessage(row)
		if (blocked) throw new ORPCError("BAD_REQUEST", { message: blocked })
		await assertQuoteAppointmentPaymentNotInFlight(
			row.quoteAppointmentId,
			"The principal has already started paying this quote."
		)

		const enpUserId = requireAssignedEnpUserId(row)
		const fileLinks = await this.loadOrderedReviewFiles(row.id)
		if (fileLinks.length !== 1) {
			throw new ORPCError("BAD_REQUEST", { message: "This request has no copy to certify" })
		}
		const clientChoosesPayment = input.paymentChannel === null || input.paymentChannel === undefined
		const useExternalPayment = input.paymentChannel === "external"
		if (useExternalPayment) {
			await this.quoteExternalPayment.saveEnpDetails(enpUserId, input.externalPayment!)
		} else if (clientChoosesPayment && input.externalPayment) {
			await this.quoteExternalPayment.saveEnpDetails(enpUserId, input.externalPayment)
		} else if (clientChoosesPayment) {
			// RON-141: the principal picks the channel, so at least one CTC channel must exist
			// (saved direct-payment details or AltPayNet invoicing). Never send an unpayable quote.
			await this.assertCtcQuoteHasPayableChannel(enpUserId, row.workspaceSubOrgId)
		} else {
			await this.quoteEinvoice.assertCanInvoiceQuote(enpUserId, row.workspaceSubOrgId)
		}
		const now = new Date()
		const enpSlot = [{ role: "enp" as const, scheduledAt: now.toISOString() }]
		await this.tokens.assertSufficientSessionQredits({
			enpUserId,
			expectedSessionSignerCount: 1,
			sessionSignerRoles: ["enp"],
			documentCount: 1,
			sessionMode: "in_person",
			appointmentPurpose: "notarization",
			durationMinutes: CTC_QUOTE_DURATION_MINUTES,
			clientRecordingRequested: false,
			enpRecordingRequested: false,
			uploadLimitMb: row.uploadLimitMb,
			workspaceSubOrgId: await this.tokens.resolveEnpWalletWorkspaceForActor(ctx, enpUserId),
			// RON-238: a CTC request costs the ENP exactly 1 Qredit (charged once, when paid).
			certifiedTrueCopy: true,
		})

		// RON-234: a Certified True Copy is eDST exempt — the file fee is the notarial fee only, and a
		// re-quote clears any eDST quoted while RON-223 was live.
		await db
			.update(documentReviewRequestFiles)
			.set({
				feePhp: input.feePhp,
				edstCount: 0,
				edstAmountCentavos: null,
				edstAtcCode: null,
				edstStamps: [],
				notarizationType: CTC_NOTARIZATION_TYPE,
				signingMode: "pre_signed",
				clientSigningMode: "pre_signed",
				expectedSessionSignerCount: 1,
				sessionSignerRoles: ["enp"],
				sessionSignerSlots: enpSlot,
				documentTypeConfirmedAt: now,
			})
			.where(eq(documentReviewRequestFiles.reviewRequestId, row.id))
		const [updated] = await db
			.update(documentReviewRequests)
			.set({
				status: "quote_sent",
				notarizationType: CTC_NOTARIZATION_TYPE,
				sessionMode: "in_person",
				signingMode: "pre_signed",
				expectedSessionSignerCount: 1,
				sessionSignerRoles: ["enp"],
				sessionSignerSlots: enpSlot,
				quoteSentAt: now,
				quoteExpiresAt: null,
				offersOpenUntil: null,
				quoteVatApplied: await resolveEnpQuoteVatApplied(enpUserId),
				quoteNotes: input.notes?.trim() || null,
				quoteProposedSlots: [],
				quoteClientTimeDecision: "no_client_time",
				quoteScheduledAt: now,
				quoteDurationMinutes: CTC_QUOTE_DURATION_MINUTES,
				quoteMeetingAddress: null,
				quoteFeePhp: null,
				quoteExternalPaidFeePhp: null,
				quoteBillingCompanyId: null,
				quotePaymentChannel: clientChoosesPayment
					? null
					: useExternalPayment
						? "external"
						: "altpaynet",
				updatedAt: now,
			})
			.where(
				and(
					eq(documentReviewRequests.id, row.id),
					eq(documentReviewRequests.ctcStage, "approved_awaiting_payment")
				)
			)
			.returning()
		if (!updated) throw new ORPCError("CONFLICT", { message: "This request changed. Reload it." })

		await this.prepareQuotePaymentAfterSend(updated, useExternalPayment)
		this.emitCtcStatus(updated, "quote_sent")
		const [refreshed] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, row.id))
			.limit(1)
		const shaped = (await this.shapeMany([refreshed ?? updated], { viewerUserId: ctx.userId }))[0]!
		// RON-153: the principal is told in-app (realtime) and by the CTC fee-quote email (not the
		// booking quote email, which talks about a session).
		await this.sendCtcStepEmails("quote_sent", row.id)
		return shaped
	}

	/**
	 * sendQuote's payment step. Every quote gets an appointment shell so the client has a visible
	 * review window, while only quotes with a positive total receive a payment link.
	 */
	private async prepareQuotePaymentAfterSend(
		updated: DocumentReviewRequestRow,
		useExternalPayment: boolean
	): Promise<void> {
		const quotedFileLinks = await this.loadOrderedReviewFiles(updated.id)
		const quoteFeeTotal = this.resolveReviewQuoteFeeTotalPhp(updated, quotedFileLinks)
		const quoteAppointmentId = await this.ensureQuoteAppointmentForRow(updated, null, {
			refreshFromQuote: true,
			allowZeroFee: true,
		})
		if (quoteFeeTotal > 0) {
			// Keep billing/waive/cash/external/paymongo — or leave null for the client to choose.
			const channel =
				updated.quotePaymentChannel === "cash" ||
				updated.quotePaymentChannel === "billing_arrangement" ||
				updated.quotePaymentChannel === "waived" ||
				updated.quotePaymentChannel === "external" ||
				updated.quotePaymentChannel === "paymongo"
					? updated.quotePaymentChannel
					: updated.quotePaymentChannel === null || updated.quotePaymentChannel === undefined
						? null
						: useExternalPayment
							? "external"
							: "altpaynet"
			await db
				.update(appointments)
				.set({
					quotePaymentChannel: channel,
					updatedAt: new Date(),
				})
				.where(eq(appointments.id, quoteAppointmentId))
			if (channel === null || channel === undefined) {
				await this.withdrawQuotePayment(quoteAppointmentId, "Awaiting client payment choice")
			} else if (channel === "cash") {
				await this.withdrawQuotePayment(quoteAppointmentId, "Cash quote")
			} else if (channel === "billing_arrangement" || channel === "waived") {
				await this.withdrawQuotePayment(
					quoteAppointmentId,
					channel === "waived" ? "Waived quote" : "Billing arrangement quote"
				)
			} else if (hybridSetupAwaitingConfirmation(updated)) {
				await this.withdrawQuotePayment(quoteAppointmentId, HYBRID_SETUP_PENDING_REASON)
			} else {
				await this.issueQuotePayment(quoteAppointmentId, channel)
			}
		} else {
			await this.quoteEinvoice.supersedeOpen(
				{ appointmentId: quoteAppointmentId },
				"Quote revised to ₱0"
			)
			await this.quoteExternalPayment.supersedeOpen(quoteAppointmentId, "Quote revised to ₱0")
		}
	}

	async ensureQuoteAppointment(
		ctx: QlegalSessionContext | null,
		input: { id: string; selectedSlot?: string; confirmHybridSetup?: boolean }
	): Promise<{ appointmentId: string; reviewRequest: DocumentReviewRequest }> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const reviewId = input.id
		const [row] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, reviewId))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Review request ${reviewId} not found` })
		if (row.clientUserId !== ctx.userId) {
			throw new ORPCError("FORBIDDEN", { message: "Only the client can prepare quote payment" })
		}
		if (row.status !== "quote_sent") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Quote payment is only available while a quote is open",
			})
		}
		if (row.quoteExpiresAt && row.quoteExpiresAt < new Date()) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"This quote has expired. The notary will need to send a new quote for you to accept.",
			})
		}
		const stampHybridConfirmed = this.checkHybridSetupConfirmed(row, input.confirmHybridSetup)

		const appointmentId = await this.ensureQuoteAppointmentForRow(row, input.selectedSlot)
		// Stamp only once the shell exists, so a failed prepare leaves no stray confirmation.
		if (stampHybridConfirmed) {
			await this.stampHybridSetupConfirmed(row.id)
		}
		await this.syncHybridQuotePayment(row.id)
		const [refreshed] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, reviewId))
			.limit(1)
		const shaped = refreshed
			? (await this.shapeMany([refreshed]))[0]!
			: (await this.shapeMany([row]))[0]!
		return { appointmentId, reviewRequest: shaped }
	}

	/**
	 * Hybrid gate for accept / pay: true when this call confirms the setup and the row
	 * should be stamped. Rows whose setup is already locked (paid) are never blocked.
	 */
	private checkHybridSetupConfirmed(
		row: typeof documentReviewRequests.$inferSelect,
		confirmFlag: boolean | undefined
	): boolean {
		if (row.hybridSetupLockedAt) return false
		try {
			return assertHybridSetupConfirmed(
				{ ...row, hybridParticipants: row.hybridParticipants ?? [] },
				confirmFlag
			)
		} catch (error) {
			throw new ORPCError("BAD_REQUEST", { message: (error as Error).message })
		}
	}

	private async stampHybridSetupConfirmed(reviewId: string): Promise<void> {
		await db
			.update(documentReviewRequests)
			.set({ hybridSetupConfirmedAt: new Date() })
			.where(eq(documentReviewRequests.id, reviewId))
	}

	/** Issue (or keep) the client's payment link for a quote shell on its payment channel. */
	private async issueQuotePayment(
		appointmentId: string,
		channel?: "paymongo" | "altpaynet" | "external" | "billing_arrangement" | "waived" | "cash"
	): Promise<void> {
		let resolvedChannel = channel
		if (!resolvedChannel) {
			const [apt] = await db
				.select({ quotePaymentChannel: appointments.quotePaymentChannel })
				.from(appointments)
				.where(eq(appointments.id, appointmentId))
				.limit(1)
			resolvedChannel =
				apt?.quotePaymentChannel === "external" ||
				apt?.quotePaymentChannel === "paymongo" ||
				apt?.quotePaymentChannel === "billing_arrangement" ||
				apt?.quotePaymentChannel === "waived" ||
				apt?.quotePaymentChannel === "cash"
					? apt.quotePaymentChannel
					: "altpaynet"
		}
		if (
			resolvedChannel === "billing_arrangement" ||
			resolvedChannel === "waived" ||
			resolvedChannel === "cash"
		) {
			return
		}
		if (resolvedChannel === "external") {
			await this.quoteExternalPayment.issueForAppointment(appointmentId)
			return
		}
		if (resolvedChannel === "paymongo") {
			// PayMongo is its own platform checkout: it must not depend on the AltPayNet payments-module flag.
			await this.quoteExternalPayment.supersedeOpen(appointmentId, "Switched to PayMongo")
			await this.quoteEinvoice.supersedeOpen({ appointmentId }, "Switched to PayMongo payment link")
			await this.issueQuotePaymongoSafe(appointmentId)
			return
		}
		await assertPaymentsModuleEnabled()
		await this.quoteExternalPayment.supersedeOpen(appointmentId, "Switched to AltPayNet e-invoice")
		await this.quotePaymongo.supersedeOpen(appointmentId, "Switched to AltPayNet e-invoice")
		await this.issueQuoteEinvoiceSafe(appointmentId)
	}

	/** Void every open payment link (e-invoice, PayMongo, and external) for a quote shell. */
	private async withdrawQuotePayment(appointmentId: string, reason: string): Promise<void> {
		await this.quoteEinvoice.supersedeOpen({ appointmentId }, reason)
		await this.quotePaymongo.supersedeOpen(appointmentId, reason)
		await this.quoteExternalPayment.supersedeOpen(appointmentId, reason)
	}

	/**
	 * Hybrid quotes with participants: a payment link exists only while the client has
	 * confirmed the signing setup. Issues it once confirmed; voids it while unconfirmed.
	 */
	private async syncHybridQuotePayment(reviewId: string): Promise<void> {
		const [review] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, reviewId))
			.limit(1)
		if (!review || review.status !== "quote_sent" || !review.quoteAppointmentId) return
		if (review.hybridSetupLockedAt) return
		// Hybrid quotes without participants still need their link: a save that withdrew it while
		// participants were listed must issue it again.
		if (review.sessionMode !== "hybrid") return
		if (hybridSetupAwaitingConfirmation(review)) {
			await this.withdrawQuotePayment(review.quoteAppointmentId, HYBRID_SETUP_PENDING_REASON)
			return
		}
		const fileLinks = await this.loadOrderedReviewFiles(review.id)
		if (this.resolveReviewQuoteFeeTotalPhp(review, fileLinks) <= 0) return
		await this.issueQuotePayment(review.quoteAppointmentId)
	}

	async saveHybridParticipants(
		ctx: QlegalSessionContext | null,
		input: SaveHybridParticipants
	): Promise<DocumentReviewRequest> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const [row] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, input.id))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Review request ${input.id} not found` })

		// Only the assigned ENP (or a secretary acting for them) sets up the signing; the client
		// reviews it and confirms through acceptQuote / ensureQuoteAppointment (confirmHybridSetup).
		if (row.clientUserId === ctx.userId) {
			throw new ORPCError("FORBIDDEN", { message: HYBRID_SETUP_CLIENT_READ_ONLY_MESSAGE })
		}
		const isEnp =
			!!row.enpUserId &&
			(row.enpUserId === ctx.userId || (await secretaryCanActForEnp(ctx.userId, row.enpUserId)))
		if (!isEnp) {
			throw new ORPCError("FORBIDDEN", { message: "You are not a party to this request" })
		}

		try {
			assertHybridParticipantsEditable(row)
		} catch (error) {
			throw new ORPCError("BAD_REQUEST", { message: (error as Error).message })
		}
		// A checkout already under way would be paid for a setup the client never confirmed.
		if (row.status === "quote_sent") {
			await assertQuoteAppointmentPaymentNotInFlight(row.quoteAppointmentId)
		}

		const partyRows = await db
			.select({ email: users.email })
			.from(users)
			.where(inArray(users.id, [row.clientUserId, ...(row.enpUserId ? [row.enpUserId] : [])]))
		const nextClientMode =
			resolveClientAppearanceModeForSession({
				sessionMode: "hybrid",
				preferred: input.clientAppearanceMode ?? row.clientAppearanceMode,
			}) ?? "in_person"
		const participants = input.participants.map(p => ({
			...p,
			email: p.email.trim().toLowerCase(),
		}))
		const validationError = validateHybridParticipants(
			participants,
			partyRows.map(r => r.email)
		)
		if (validationError) throw new ORPCError("BAD_REQUEST", { message: validationError })

		// Changing the client's own mode flips participants that nobody edited by hand.
		const modeChanged = nextClientMode !== row.clientAppearanceMode
		const finalParticipants = modeChanged
			? syncParticipantsToClientMode(participants, nextClientMode)
			: participants

		// A sent quote's seats follow its participants (as in sendQuote). A quote sent without any
		// keeps the seats the ENP quoted while it still has none.
		const reseatSentQuote =
			row.status === "quote_sent" &&
			((row.hybridParticipants?.length ?? 0) > 0 || finalParticipants.length > 0)
		if (reseatSentQuote) {
			await this.assertRealignedQuoteKeepsHybridMinimum(row, finalParticipants)
		}

		const now = new Date()
		const changed =
			JSON.stringify(finalParticipants) !== JSON.stringify(row.hybridParticipants ?? [])
		await db
			.update(documentReviewRequests)
			.set({
				hybridParticipants: finalParticipants,
				clientAppearanceMode: nextClientMode,
				// Any change needs a fresh client confirmation.
				hybridSetupConfirmedAt: changed || modeChanged ? null : row.hybridSetupConfirmedAt,
				updatedAt: now,
			})
			.where(eq(documentReviewRequests.id, row.id))

		if (row.status === "quote_sent") {
			if (reseatSentQuote) {
				await this.realignQuoteSlotsToParticipants(row.id, finalParticipants)
			}
			// Unconfirmed setup voids the payment link; an unchanged confirmed setup keeps it.
			await this.syncHybridQuotePayment(row.id)
		}

		const payload = { reviewRequestId: row.id, status: row.status }
		this.events.emitToUser(row.clientUserId, "document-review:updated", payload)
		if (row.enpUserId) {
			if (row.enpUserId !== row.clientUserId) {
				this.events.emitToUser(row.enpUserId, "document-review:updated", payload)
			}
			this.notifySecretaryUsersForEnp(row.enpUserId, "document-review:updated", payload)
		}
		return this.getOne(ctx, row.id)
	}

	/**
	 * Reject a sent-quote participant save that would leave the session aggregate below the hybrid
	 * minimum. The aggregate is the quoted document lists plus any remaining guests, the same seats
	 * `resolveQuotedSessionSignerSeats` uses for send and re-seat. Consultations and quotes with
	 * only pre-signed lines are not re-seated, so they pass.
	 */
	private async assertRealignedQuoteKeepsHybridMinimum(
		row: typeof documentReviewRequests.$inferSelect,
		participants: HybridParticipant[]
	): Promise<void> {
		const isConsultation = (row.appointmentPurpose ?? "notarization") === "consultation"
		if (isConsultation) return
		const files = await db
			.select({
				signingMode: documentReviewRequestFiles.signingMode,
				slots: documentReviewRequestFiles.sessionSignerSlots,
				roles: documentReviewRequestFiles.sessionSignerRoles,
			})
			.from(documentReviewRequestFiles)
			.where(and(eq(documentReviewRequestFiles.reviewRequestId, row.id), activeReviewFileSql()))
		const anyLive = files.some(file => file.signingMode !== "pre_signed")
		if (files.length > 0 && !anyLive) return
		const fallback = (row.quoteScheduledAt ?? new Date()).toISOString()
		const seats = resolveQuotedSessionSignerSeats({
			lines:
				files.length > 0
					? files.map(file => ({
							signingMode: file.signingMode === "pre_signed" ? "pre_signed" : "live",
							sessionSignerSlots: file.slots ?? [],
							sessionSignerRoles: file.roles ?? undefined,
							expectedSessionSignerCount: file.slots?.length,
						}))
					: [
							{
								signingMode: "live" as const,
								sessionSignerSlots: row.sessionSignerSlots ?? [],
								sessionSignerRoles: row.sessionSignerRoles ?? undefined,
							},
						],
			participants,
			fallbackScheduledAt: fallback,
			includeHybridParticipants: anyLive || files.length === 0,
		})
		const error = hybridQuoteSignerError({
			sessionMode: row.sessionMode,
			isConsultation,
			signerCount: seats.roles.length,
		})
		if (error) {
			throw new ORPCError("BAD_REQUEST", {
				message: `${error} This quote has already been sent, so keep at least one participant (you can replace them with someone else).`,
			})
		}
	}

	/**
	 * Re-seat a sent quote's session seats after participants change.
	 * Document files keep the signer list quoted for that document.
	 */
	private async realignQuoteSlotsToParticipants(
		reviewId: string,
		participants: HybridParticipant[]
	): Promise<void> {
		const [review] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, reviewId))
			.limit(1)
		if (!review) return
		// Consultation quotes always use two fixed seats (matches sendQuote).
		if ((review.appointmentPurpose ?? "notarization") === "consultation") return
		const fallback = (review.quoteScheduledAt ?? new Date()).toISOString()
		const files = await db
			.select({
				signingMode: documentReviewRequestFiles.signingMode,
				slots: documentReviewRequestFiles.sessionSignerSlots,
				roles: documentReviewRequestFiles.sessionSignerRoles,
			})
			.from(documentReviewRequestFiles)
			.where(and(eq(documentReviewRequestFiles.reviewRequestId, reviewId), activeReviewFileSql()))
		const anyLive = files.some(file => file.signingMode !== "pre_signed")
		if (files.length > 0 && !anyLive) return
		const seats = resolveQuotedSessionSignerSeats({
			lines:
				files.length > 0
					? files.map(file => ({
							signingMode: file.signingMode === "pre_signed" ? "pre_signed" : "live",
							sessionSignerSlots: file.slots ?? [],
							sessionSignerRoles: file.roles ?? undefined,
							expectedSessionSignerCount: file.slots?.length,
						}))
					: [
							{
								signingMode: "live" as const,
								sessionSignerSlots: review.sessionSignerSlots ?? [],
								sessionSignerRoles: review.sessionSignerRoles ?? undefined,
							},
						],
			participants,
			fallbackScheduledAt: fallback,
			includeHybridParticipants: anyLive || files.length === 0,
		})
		await db
			.update(documentReviewRequests)
			.set({
				sessionSignerSlots: seats.slots,
				sessionSignerRoles: seats.roles,
				expectedSessionSignerCount: seats.roles.length,
			})
			.where(eq(documentReviewRequests.id, reviewId))
		// Keep the unpaid payment shell's session seats in step with the quote.
		if (review.quoteAppointmentId) {
			await db
				.update(appointments)
				.set({
					sessionSignerSlots: seats.slots,
					sessionSignerRoles: seats.roles,
					expectedSessionSignerCount: seats.roles.length,
					updatedAt: new Date(),
				})
				.where(
					and(eq(appointments.id, review.quoteAppointmentId), eq(appointments.status, "quote_sent"))
				)
		}
	}

	async acceptQuote(
		ctx: QlegalSessionContext | null,
		input: AcceptDocumentReviewQuote
	): Promise<AcceptDocumentReviewQuoteResponse> {
		const reviewId = input.id
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [initialRow] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, reviewId))
			.limit(1)
		if (!initialRow) {
			throw new ORPCError("NOT_FOUND", { message: `Review request ${reviewId} not found` })
		}
		if (initialRow.clientUserId !== ctx.userId) {
			throw new ORPCError("FORBIDDEN", { message: "Only the client can accept a review quote" })
		}

		// Hybrid: the client must confirm the signing setup before accepting. Check before an
		// offer is applied so a missing confirmation has no side effects; approved re-entries skip it.
		const stampHybridConfirmed =
			initialRow.status === "approved"
				? false
				: this.checkHybridSetupConfirmed(initialRow, input.confirmHybridSetup)

		let row = initialRow
		if (input.offerId?.trim()) {
			row = await this.applyMarketplaceOfferForAccept(ctx, initialRow, input.offerId.trim())
		}

		if (row.status === "approved") {
			if (isNotarialAppointment(row)) {
				// T-007 re-review: an approved re-entry still schedules, links documents and starts
				// QuickSign/DocOnChain, so it gets the same live checks before any of that.
				const assignedEnpUserId = requireAssignedEnpUserId(row)
				await assertAppointmentNotarizationNotFrozen({ ...row, enpUserId: assignedEnpUserId })
				await assertEnpCanNotarize(assignedEnpUserId)
			}
			await this.ensureInstantScheduleOnApprovedQuote(row)
			const [refreshed] = await db
				.select()
				.from(documentReviewRequests)
				.where(eq(documentReviewRequests.id, reviewId))
				.limit(1)
			const current = refreshed ?? row
			if (
				sessionUsesVideoMeeting(current.sessionMode) &&
				current.approvedPath === "meeting" &&
				current.approvedAppointmentId &&
				(current.appointmentPurpose ?? "notarization") !== "consultation"
			) {
				const fileLinks = await this.loadOrderedReviewFiles(current.id)
				const primaryNotarizationType =
					current.notarizationType ??
					fileLinks.find(f => f.notarizationType)?.notarizationType ??
					"acknowledgment"
				const enpUserId = requireAssignedEnpUserId(current)
				await this.ensureConsultationDocumentsLinkedToAppointment(
					current,
					current.approvedAppointmentId
				)
				const enpCtx = await this.buildEnpSessionContext(enpUserId)
				const bootstrapTargets = current.activeQuicksignProjectId
					? []
					: [current.approvedAppointmentId]
				let activeQuicksignProjectId = current.activeQuicksignProjectId
				for (const targetId of bootstrapTargets) {
					const projectId = await this.bootstrapRenMeetingQuicksignForAppointment(
						enpCtx,
						current,
						targetId,
						primaryNotarizationType
					)
					if (!activeQuicksignProjectId && projectId) activeQuicksignProjectId = projectId
					if (projectId) await pruneOrphanAppointmentDocumentLinks(targetId)
				}
				if (
					activeQuicksignProjectId &&
					activeQuicksignProjectId !== current.activeQuicksignProjectId
				) {
					const now = new Date()
					await db
						.update(documentReviewRequests)
						.set({ activeQuicksignProjectId, updatedAt: now })
						.where(eq(documentReviewRequests.id, reviewId))
				}
				const [withQs] = await db
					.select()
					.from(documentReviewRequests)
					.where(eq(documentReviewRequests.id, reviewId))
					.limit(1)
				return this.buildAcceptQuoteResponseForApproved(withQs ?? current)
			}
			return this.buildAcceptQuoteResponseForApproved(current)
		}
		// RON-126: a Certified True Copy has no booking step. It is paid on its quote (proof the ENP
		// confirms, or AltPayNet) and the payment hook moves it to Paid / Ready for Certification.
		if (row.ctcStage) {
			if (row.ctcStage === "paid_ready" || row.ctcStage === "certified_released") {
				return {
					reviewRequest: (await this.shapeMany([row]))[0]!,
					appointment: null,
					quicksign: null,
				}
			}
			throw new ORPCError("BAD_REQUEST", { message: CTC_ACCEPT_QUOTE_MESSAGE })
		}
		if (row.status !== "quote_sent") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Only review requests with a sent quote can be accepted",
			})
		}
		if (row.quoteExpiresAt && row.quoteExpiresAt < new Date()) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"This quote has expired. The notary will need to send a new quote for you to accept.",
			})
		}
		if (isNotarialAppointment(row)) {
			// T-007: accepting a notarization quote is checked live against the assigned ENP, before
			// any side effect: the freeze first (its message never says why), then the ENP rule.
			const assignedEnpUserId = requireAssignedEnpUserId(row)
			await assertAppointmentNotarizationNotFrozen({ ...row, enpUserId: assignedEnpUserId })
			await assertEnpCanNotarize(assignedEnpUserId)
		}
		if (stampHybridConfirmed) {
			await this.stampHybridSetupConfirmed(row.id)
			// The payment link was held back until now (see sendQuote).
			await this.syncHybridQuotePayment(row.id)
		}

		const fileLinks = await this.loadOrderedReviewFiles(row.id)
		const feeTotal = this.resolveReviewQuoteFeeTotalPhp(row, fileLinks)
		const enpUserId = requireAssignedEnpUserId(row)
		const enpSubOrgId = await firmSubOrgIdForEnpUser(enpUserId)
		const primaryNotarizationType =
			row.notarizationType ??
			fileLinks.find(f => f.notarizationType)?.notarizationType ??
			"acknowledgment"

		const scheduledAt = resolveAcceptedQuoteSlot(row, input.selectedSlot)
		const quoteDurationDefault =
			(row.appointmentPurpose ?? "notarization") === "consultation"
				? CONSULTATION_DEFAULT_DURATION_MINUTES
				: REN_DEFAULT_DURATION_MINUTES
		const quoteDurationMinutes = row.quoteDurationMinutes ?? quoteDurationDefault
		const acceptedSlotIso = scheduledAt.toISOString()
		if (
			(row.appointmentPurpose ?? "notarization") === "consultation" &&
			row.sessionMode !== "in_person" &&
			!enpSubOrgId &&
			normalizeQuoteProposedSlots(row.quoteProposedSlots).length > 0
		) {
			await this.googleCalendar.assertSlotsAvailable(
				enpUserId,
				[acceptedSlotIso],
				quoteDurationMinutes
			)
		}
		if ((row.appointmentPurpose ?? "notarization") === "notarization") {
			await assertNotarizationSlotsOpen({
				enpId: enpUserId,
				starts: [acceptedSlotIso],
				holdMinutes: quoteDurationMinutes,
				sessionMode: row.sessionMode,
				excludeReviewId: row.id,
				excludeAppointmentId: row.quoteAppointmentId ?? undefined,
			})
		}

		if (row.quotePaymentChannel === "waived" && feeTotal > 0) {
			throw new ORPCError("BAD_REQUEST", { message: WAIVED_FEE_PLATFORM_BALANCE_MESSAGE })
		}

		if (row.quotePaymentChannel === "billing_arrangement") {
			const companyId = row.quoteBillingCompanyId?.trim()
			if (!companyId) {
				throw new ORPCError("BAD_REQUEST", {
					message: "This quote is missing a billing company. Ask the notary to resend it.",
				})
			}
			if (feeTotal > 0) {
				await this.clientBilling.recordRetainerUsage({
					enpUserId,
					billingCompanyId: companyId,
					clientUserId: row.clientUserId,
					documentReviewRequestId: row.id,
					amountPhp: feeTotal,
					description: row.title?.trim() || "Retainer usage",
					actorUserId: ctx.userId,
				})
			} else {
				await this.clientBilling.assertActiveRetainerForCompany(enpUserId, companyId)
			}
		}

		if (feeTotal > 0) {
			const quoteAppointmentId = await this.ensureQuoteAppointmentForRow(row, input.selectedSlot)
			const [apt] = await db
				.select()
				.from(appointments)
				.where(eq(appointments.id, quoteAppointmentId))
				.limit(1)
			if (!apt) {
				throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Quote appointment missing" })
			}

			if (row.quotePaymentChannel === "billing_arrangement") {
				// One-transaction: book prices on documents, client pays ₱0 — confirm as billed.
				if (apt.status !== "confirmed" || apt.bookingPaymentMethod !== "billed") {
					const now = new Date()
					await db
						.update(appointments)
						.set({
							status: "confirmed",
							bookingPaymentMethod: "billed",
							confirmedAt: now,
							scheduledAt,
							canStart: true,
							updatedAt: now,
						})
						.where(eq(appointments.id, quoteAppointmentId))
				}
			} else if (input.paymentMethod === "cash") {
				if (!bookingQuoteCashAllowed(row.sessionMode, row.quotePaymentChannel)) {
					throw new ORPCError("BAD_REQUEST", {
						message: "Remote sessions must be paid online before acceptance",
					})
				}
				if (apt.status !== "confirmed" || apt.bookingPaymentMethod !== "cash") {
					const now = new Date()
					await db
						.update(appointments)
						.set({
							status: "confirmed",
							bookingPaymentMethod: "cash",
							confirmedAt: now,
							scheduledAt,
							canStart: true,
							updatedAt: now,
						})
						.where(eq(appointments.id, quoteAppointmentId))
				}
			} else {
				const paid = await this.findSucceededMeetingPaymentIntent(quoteAppointmentId)
				if (apt.status !== "confirmed") {
					if (!paid) {
						throw new ORPCError("BAD_REQUEST", {
							message: "Complete payment before accepting this quote",
						})
					}
					await tryConfirmAppointmentAfterOnlineBookingPayment(
						quoteAppointmentId,
						(clientId, enpId) => {
							const payload = {
								appointmentId: quoteAppointmentId,
								status: "confirmed" as const,
							}
							this.events.emitToUser(clientId, "appointments:updated", payload)
							if (enpId !== clientId) {
								this.events.emitToUser(enpId, "appointments:updated", payload)
							}
							this.notifySecretaryUsersForEnp(enpId, "appointments:updated", payload)
						}
					)
				} else if (apt.bookingPaymentMethod === "online" && !paid) {
					// Appointment may already be confirmed by TLPE webhook/sync while the succeeded
					// payment_intents row is still catching up — do not block quote acceptance.
					this.log.debug(
						`acceptQuote review=${reviewId}: confirmed online quote appointment without succeeded intent row yet`
					)
				}
			}
			await tryReserveEnbEntriesForPaidQuote(quoteAppointmentId)
		}

		return this.completePaidQuoteAcceptance(row, {
			scheduledAt,
			selectedSlot: input.selectedSlot ?? null,
			feeTotal,
			enpUserId,
			primaryNotarizationType,
			quoteDurationMinutes,
		})
	}

	/**
	 * Everything after a quote is paid (or needs no payment): schedule the meeting and start
	 * QuickSign / the REN session. Split from acceptQuote so a Certified True Copy can resume
	 * here once the ENP approves (RON-125).
	 */
	private async completePaidQuoteAcceptance(
		row: DocumentReviewRequestRow,
		args: {
			scheduledAt: Date
			selectedSlot: string | null
			feeTotal: number
			enpUserId: string
			primaryNotarizationType: NonNullable<DocumentReviewRequestRow["notarizationType"]>
			quoteDurationMinutes: number
		}
	): Promise<AcceptDocumentReviewQuoteResponse> {
		const reviewId = row.id
		const { scheduledAt, feeTotal, enpUserId, primaryNotarizationType, quoteDurationMinutes } = args
		const input = { selectedSlot: args.selectedSlot ?? undefined }

		if (feeTotal > 0) {
			const quoteAppointmentId = await this.ensureQuoteAppointmentForRow(row, input.selectedSlot)
			if (sessionUsesVideoMeeting(row.sessionMode)) {
				const now = new Date()
				await db
					.update(appointments)
					.set({
						scheduledAt,
						canStart: true,
						updatedAt: now,
					})
					.where(eq(appointments.id, quoteAppointmentId))
			}
			this.enqueueCalendarSync(quoteAppointmentId)
		}

		// Consultation (REN or IEN): view-only meeting — no QuickSign / DocOnChain.
		if ((row.appointmentPurpose ?? "notarization") === "consultation") {
			return this.finalizeConsultationQuoteAcceptance(row, reviewId, {
				scheduledAt,
				selectedSlot: input.selectedSlot,
				feeTotal,
				enpUserId,
			})
		}

		if (sessionUsesVideoMeeting(row.sessionMode)) {
			// Always promote the send-quote shell (paid or ₱0). Creating a second meeting and
			// deleting the shell 404s anyone still on /appointments/{quoteShellId}.
			const quoteAppointmentId = await this.ensureQuoteAppointmentForRow(
				row,
				input.selectedSlot,
				feeTotal <= 0 ? { allowZeroFee: true } : undefined
			)
			let [apt] = await db
				.select()
				.from(appointments)
				.where(eq(appointments.id, quoteAppointmentId))
				.limit(1)
			if (feeTotal <= 0 && apt && apt.status !== "confirmed") {
				const confirmedAt = new Date()
				;[apt] = await db
					.update(appointments)
					.set({
						status: "confirmed",
						canStart: true,
						scheduledAt,
						confirmedAt,
						bookingPaymentMethod: "waived",
						quotePaymentChannel: "waived",
						updatedAt: confirmedAt,
					})
					.where(eq(appointments.id, quoteAppointmentId))
					.returning()
			}
			if (!apt || apt.status !== "confirmed") {
				throw new ORPCError("BAD_REQUEST", {
					message: "Complete payment before accepting this quote",
				})
			}
			await this.ensureConsultationDocumentsLinkedToAppointment(row, quoteAppointmentId)
			this.enqueueCalendarSync(quoteAppointmentId)
			const enpCtx = await this.buildEnpSessionContext(enpUserId)
			const bootstrapTargets = [quoteAppointmentId]
			let activeQuicksignProjectId: string | null = null
			for (const targetId of bootstrapTargets) {
				const projectId = await this.bootstrapRenMeetingQuicksignForAppointment(
					enpCtx,
					row,
					targetId,
					primaryNotarizationType
				)
				if (!activeQuicksignProjectId && projectId) activeQuicksignProjectId = projectId
				if (projectId) await pruneOrphanAppointmentDocumentLinks(targetId)
			}
			const now = new Date()
			await db
				.update(documentReviewRequests)
				.set({
					status: "approved",
					approvedPath: "meeting",
					approvedAppointmentId: apt.id,
					activeQuicksignProjectId,
					respondedAt: now,
					...this.hybridSetupLockPatch(row, now),
					updatedAt: now,
				})
				.where(eq(documentReviewRequests.id, reviewId))
			// Paid but the finalize hook never moved the review off quote_sent, so it will not run
			// again: invite the hybrid participants here (idempotent, never throws).
			if (row.sessionMode === "hybrid") {
				await this.provisionHybridParticipantsAfterFinalize({
					reviewId,
					parentAppointmentId: apt.id,
				})
			}
			await this.provisionWitnessInvitesFromSigningDetails({
				reviewId,
				appointmentId: apt.id,
			})
			const [approved] = await db
				.select()
				.from(documentReviewRequests)
				.where(eq(documentReviewRequests.id, reviewId))
				.limit(1)
			if (!approved) {
				throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to approve review" })
			}
			this.events.emitToUser(enpUserId, "document-review:updated", {
				reviewRequestId: row.id,
				status: "approved",
				appointmentId: apt.id,
			})
			this.notifySecretaryUsersForEnp(enpUserId, "document-review:updated", {
				reviewRequestId: row.id,
				status: "approved",
				appointmentId: apt.id,
			})
			return this.buildAcceptQuoteResponseForApproved(approved)
		}

		const enpCtx = await this.buildEnpSessionContext(enpUserId)
		const now = new Date()

		let paidQuoteAppointmentId: string | null = null
		if (feeTotal > 0) {
			paidQuoteAppointmentId = await this.ensureQuoteAppointmentForRow(row, input.selectedSlot)
			await db
				.update(appointments)
				.set({
					scheduledAt,
					canStart: true,
					updatedAt: now,
				})
				.where(eq(appointments.id, paidQuoteAppointmentId))
		}

		await db
			.update(documentReviewRequests)
			.set({ quoteScheduledAt: scheduledAt, updatedAt: now })
			.where(eq(documentReviewRequests.id, row.id))

		const result = await this.approveForQuicksign(enpCtx, {
			id: row.id,
			approvalPath: "quicksign",
			notarizationType: primaryNotarizationType,
		})

		if (paidQuoteAppointmentId) {
			await db
				.update(documentReviewRequests)
				.set({
					approvedAppointmentId: paidQuoteAppointmentId,
					updatedAt: now,
				})
				.where(eq(documentReviewRequests.id, row.id))

			this.events.emitToUser(row.clientUserId, "appointments:updated", {
				appointmentId: paidQuoteAppointmentId,
				status: "confirmed",
			})
			this.events.emitToUser(enpUserId, "appointments:updated", {
				appointmentId: paidQuoteAppointmentId,
				status: "confirmed",
			})
			if (row.enpUserId) {
				this.notifySecretaryUsersForEnp(row.enpUserId, "appointments:updated", {
					appointmentId: paidQuoteAppointmentId,
					status: "confirmed",
				})
			}
			await this.provisionWitnessInvitesFromSigningDetails({
				reviewId: row.id,
				appointmentId: paidQuoteAppointmentId,
			})
		}

		this.events.emitToUser(enpUserId, "document-review:updated", {
			reviewRequestId: row.id,
			status: "approved",
			quicksignProjectId: result.quicksign?.quicksignProjectId,
			...(paidQuoteAppointmentId ? { appointmentId: paidQuoteAppointmentId } : {}),
		})
		this.notifySecretaryUsersForEnp(enpUserId, "document-review:updated", {
			reviewRequestId: row.id,
			status: "approved",
			quicksignProjectId: result.quicksign?.quicksignProjectId,
			...(paidQuoteAppointmentId ? { appointmentId: paidQuoteAppointmentId } : {}),
		})

		if (paidQuoteAppointmentId) {
			const [approvedRow] = await db
				.select()
				.from(documentReviewRequests)
				.where(eq(documentReviewRequests.id, row.id))
				.limit(1)
			if (approvedRow) {
				const response = await this.buildAcceptQuoteResponseForApproved(approvedRow)
				return { ...response, quicksign: result.quicksign }
			}
		}

		return {
			reviewRequest: result.reviewRequest,
			appointment: null,
			quicksign: result.quicksign,
		}
	}

	/**
	 * RON-126: the payment for an approved Certified True Copy is confirmed (the ENP confirmed the
	 * principal's proof, or AltPayNet settled). Status becomes Paid / Ready for Certification.
	 * Certification itself (RON-129) is allowed only from here.
	 * RON-188: refuses cash/billed/waived and any path without a succeeded confirmed/settled intent.
	 */
	private async markCtcPaidReady(
		review: DocumentReviewRequestRow,
		opts?: { caller?: string }
	): Promise<boolean> {
		if (review.ctcStage !== "approved_awaiting_payment") return false
		const caller = opts?.caller ?? "markCtcPaidReady"
		if (!review.quoteAppointmentId) {
			this.log.warn(
				JSON.stringify({
					event: "ctc_paid_ready_refused",
					reason: "missing_quote_appointment",
					caller,
					reviewId: review.id,
				})
			)
			return false
		}
		const [intent] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, review.quoteAppointmentId),
					eq(paymentIntents.purpose, "meeting_session"),
					eq(paymentIntents.status, "succeeded")
				)
			)
			.orderBy(desc(paymentIntents.paidAt))
			.limit(1)
		if (!ctcPaidReadyIntentIsValid(intent)) {
			this.log.warn(
				JSON.stringify({
					event: "ctc_paid_ready_refused",
					reason: "no_succeeded_confirmed_intent",
					caller,
					reviewId: review.id,
					quoteAppointmentId: review.quoteAppointmentId,
					intentId: intent?.id ?? null,
					intentProvider: intent?.provider ?? null,
					intentStatus: intent?.status ?? null,
				})
			)
			return false
		}
		this.log.log(
			JSON.stringify({
				event: "ctc_paid_ready",
				caller,
				reviewId: review.id,
				quoteAppointmentId: review.quoteAppointmentId,
				intentId: intent.id,
				intentProvider: intent.provider,
			})
		)
		const now = new Date()
		const [paid] = await db
			.update(documentReviewRequests)
			.set({ ctcStage: "paid_ready", updatedAt: now })
			.where(
				and(
					eq(documentReviewRequests.id, review.id),
					eq(documentReviewRequests.ctcStage, "approved_awaiting_payment")
				)
			)
			.returning()
		if (!paid) return false
		this.emitCtcStatus(paid, paid.status)
		// RON-153: only the call that moved the stage emails the ENP, so it is sent once.
		await this.sendCtcStepEmails("paid_ready", paid.id)
		return true
	}

	private emitCtcStatus(row: DocumentReviewRequestRow, status: DocumentReviewRequestRow["status"]) {
		const payload = { reviewRequestId: row.id, status }
		this.events.emitToUser(row.clientUserId, "document-review:updated", payload)
		if (row.enpUserId) {
			this.events.emitToUser(row.enpUserId, "document-review:updated", payload)
			this.notifySecretaryUsersForEnp(row.enpUserId, "document-review:updated", payload)
		}
	}

	/**
	 * RON-125: only the originating ENP decides a Certified True Copy, while it is Received or
	 * Under Review and before any fee is quoted. Secretaries and every other account are refused.
	 */
	private async loadCtcReviewForDecision(
		ctx: QlegalSessionContext | null,
		id: string
	): Promise<DocumentReviewRequestRow> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const [row] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, id))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Review request ${id} not found` })
		if (!row.ctcStage) {
			throw new ORPCError("BAD_REQUEST", { message: "This is not a Certified True Copy request" })
		}
		if (row.enpUserId !== ctx.userId) {
			throw new ORPCError("FORBIDDEN", {
				message:
					"Only the notary who notarized the record can approve or deny this Certified True Copy request",
			})
		}
		if (!isCtcDecisionOpen(row)) {
			throw new ORPCError("CONFLICT", { message: "This request was already decided" })
		}
		const enpKyc = await assertProfileKycVerified(ctx.userId, "enp")
		if (!enpKyc.ok) throw new ORPCError("FORBIDDEN", { message: enpKyc.detail })
		return row
	}

	/**
	 * RON-125: the originating ENP opening a Received request moves it to Under Review. Returns
	 * the updated row (or the same row when nothing changed). Never throws.
	 */
	private async markCtcUnderReviewIfOpenedByEnp(
		row: DocumentReviewRequestRow,
		viewerUserId: string
	): Promise<DocumentReviewRequestRow> {
		if (row.ctcStage !== "received" || row.enpUserId !== viewerUserId) return row
		try {
			const [updated] = await db
				.update(documentReviewRequests)
				.set({ ctcStage: "under_review", updatedAt: new Date() })
				.where(
					and(
						eq(documentReviewRequests.id, row.id),
						eq(documentReviewRequests.ctcStage, "received")
					)
				)
				.returning()
			if (!updated) return row
			this.emitCtcStatus(updated, updated.status)
			return updated
		} catch (error) {
			this.log.warn(
				`CTC under-review stamp failed for review=${row.id}: ${
					error instanceof Error ? error.message : String(error)
				}`.slice(0, 280)
			)
			return row
		}
	}

	async approveCtc(
		ctx: QlegalSessionContext | null,
		input: ApproveCtcReview
	): Promise<DocumentReviewRequest> {
		const row = await this.loadCtcReviewForDecision(ctx, input.id)
		const now = new Date()
		const approval = normalizeCtcApproval(input)
		const letterContext = await this.loadCtcLetterContext(row, now)
		const letter = buildCtcApprovalLetter({
			...letterContext,
			approval: { ...approval, additionalAttachments: approval.additionalAttachments },
		})
		const [approved] = await db
			.update(documentReviewRequests)
			.set({
				ctcStage: "approved_awaiting_payment",
				ctcDecision: "approved",
				ctcDecidedAt: now,
				ctcDecidedByUserId: ctx!.userId,
				ctcApprovalDetails: approval,
				ctcLetter: letter,
				respondedAt: now,
				updatedAt: now,
			})
			.where(
				and(
					eq(documentReviewRequests.id, row.id),
					inArray(documentReviewRequests.ctcStage, [...CTC_DECISION_OPEN_STAGES]),
					isNull(documentReviewRequests.ctcDecision)
				)
			)
			.returning()
		if (!approved) {
			throw new ORPCError("CONFLICT", { message: "This request was already decided" })
		}
		this.emitCtcStatus(approved, approved.status)
		await this.sendCtcLetter(approved, letter)
		return (await this.shapeMany([approved], { viewerUserId: ctx!.userId }))[0]!
	}

	async denyCtc(
		ctx: QlegalSessionContext | null,
		input: DenyCtcReview
	): Promise<DocumentReviewRequest> {
		const row = await this.loadCtcReviewForDecision(ctx, input.id)
		const reasons = [...new Set(input.reasons)]
		const otherReason = reasons.includes("other") ? input.otherReason?.trim() || null : null
		const explanation = input.explanation.trim()
		const requirements = (input.additionalRequirements ?? [])
			.map(item => item.trim())
			.filter(Boolean)
		const now = new Date()
		const letterContext = await this.loadCtcLetterContext(row, now)
		const letter = buildCtcDenialLetter({
			...letterContext,
			denial: { reasons, otherReason, explanation, requirements },
		})
		const [denied] = await db
			.update(documentReviewRequests)
			.set({
				// Denial ends the request: read-only, no quote, no payment.
				status: "rejected",
				ctcStage: "denied",
				rejectionReason: explanation,
				ctcDecision: "denied",
				ctcDecidedAt: now,
				ctcDecidedByUserId: ctx!.userId,
				ctcDenialReasons: reasons,
				ctcDenialOtherReason: otherReason,
				ctcDenialExplanation: explanation,
				ctcDenialRequirements: requirements,
				ctcLetter: letter,
				respondedAt: now,
				updatedAt: now,
			})
			.where(
				and(
					eq(documentReviewRequests.id, row.id),
					inArray(documentReviewRequests.ctcStage, [...CTC_DECISION_OPEN_STAGES]),
					isNull(documentReviewRequests.ctcDecision)
				)
			)
			.returning()
		if (!denied) {
			throw new ORPCError("CONFLICT", { message: "This request was already decided" })
		}
		this.emitCtcStatus(denied, denied.status)
		await this.sendCtcLetter(denied, letter)
		return (await this.shapeMany([denied], { viewerUserId: ctx!.userId }))[0]!
	}

	/**
	 * Everything a CTC letter needs from the request, the Copy Request letter, the ENB record and
	 * the originating ENP's profile. The ENP signs every letter; the facility is only the ENF line.
	 */
	private async loadCtcLetterContext(row: DocumentReviewRequestRow, issuedAt: Date) {
		const enpUserId = requireAssignedEnpUserId(row)
		const [files, [clientUser], [enp], act] = await Promise.all([
			db
				.select({
					letter: documentReviewRequestFiles.ctcRequestLetter,
					displayName: documentReviewRequestFiles.displayName,
				})
				.from(documentReviewRequestFiles)
				.where(and(eq(documentReviewRequestFiles.reviewRequestId, row.id), activeReviewFileSql())),
			db.select({ email: users.email }).from(users).where(eq(users.id, row.clientUserId)).limit(1),
			db
				.select({
					prefix: enpProfiles.prefix,
					firstName: enpProfiles.firstName,
					middleName: enpProfiles.middleName,
					lastName: enpProfiles.lastName,
					suffix: enpProfiles.suffix,
					commissionNo: enpProfiles.npnCommissionNo,
					notaryAddress: enpProfiles.notaryAddress,
					homeStreet: enpProfiles.homeStreet,
					barangay: enpProfiles.barangay,
					cityProvince: enpProfiles.cityProvince,
					email: users.email,
				})
				.from(users)
				.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
				.where(eq(users.id, enpUserId))
				.limit(1),
			row.ctcRegistryActId
				? db
						.select()
						.from(registryActs)
						.where(eq(registryActs.id, row.ctcRegistryActId))
						.limit(1)
						.then(rows => rows[0] ?? null)
				: Promise.resolve(null),
		])
		const letter = files.find(file => file.letter)?.letter ?? null
		const enpName = enp
			? [enp.prefix, enp.firstName, enp.middleName, enp.lastName, enp.suffix]
					.map(part => part?.trim())
					.filter(Boolean)
					.join(" ")
			: ""
		const enpAddress =
			enp?.notaryAddress?.trim() ||
			[enp?.homeStreet, enp?.barangay, enp?.cityProvince]
				.map(part => part?.trim())
				.filter(Boolean)
				.join(", ")
		return ctcLetterContext({
			issuedAt,
			referenceNo: row.ctcReferenceNo ?? `CTC-${row.id.slice(0, 8).toUpperCase()}`,
			requestLetter: letter,
			clientEmail: clientUser?.email ?? "",
			clientName: await this.loadDisplayName(row.clientUserId),
			act,
			enp: {
				name: enpName || (await this.loadDisplayName(enpUserId)),
				commissionNo: enp?.commissionNo ?? null,
				address: enpAddress,
				email: enp?.email ?? "",
			},
		})
	}

	/** Email the issued letter, PDF attached. Never throws: the decision is already saved. */
	private async sendCtcLetter(row: DocumentReviewRequestRow, letter: CtcLetterSnapshot) {
		try {
			const to = letter.to.email.trim()
			if (!to) return
			const pdf = await renderLetterPdf(ctcLetterDocument(letter))
			await this.email.sendTransactional(
				to,
				letter.kind === "approval" ? "ctc_request_approved" : "ctc_request_denied",
				{
					letter: JSON.stringify(letter),
					reviewUrl: `${publicAppUrl()}/upload-document/${row.id}`,
				},
				{
					attachments: [
						{
							filename: ctcLetterFilename(letter),
							content: pdf,
							contentType: "application/pdf",
						},
					],
				}
			)
		} catch (error) {
			this.log.warn(
				`CTC ${letter.kind} letter email failed for review=${row.id}: ${
					error instanceof Error ? error.message : String(error)
				}`.slice(0, 280)
			)
		}
	}

	/**
	 * RON-125: the issued Approval or Denial letter as a PDF, rendered from the stored snapshot
	 * (never rebuilt). Readable by the client, the originating ENP and that ENP's secretaries.
	 */
	async getCtcLetterPdf(
		ctx: QlegalSessionContext | null,
		input: { id: string }
	): Promise<{ filename: string; base64: string }> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const [row] = await db
			.select({
				clientUserId: documentReviewRequests.clientUserId,
				enpUserId: documentReviewRequests.enpUserId,
				ctcLetter: documentReviewRequests.ctcLetter,
			})
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, input.id))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Review request ${input.id} not found` })
		const allowed =
			row.clientUserId === ctx.userId ||
			row.enpUserId === ctx.userId ||
			(row.enpUserId ? await secretaryCanViewForEnp(ctx.userId, row.enpUserId) : false)
		if (!allowed) throw new ORPCError("FORBIDDEN", { message: "You cannot view this letter" })
		if (!row.ctcLetter) {
			throw new ORPCError("NOT_FOUND", {
				message: "No letter has been issued for this request yet",
			})
		}
		const pdf = await renderLetterPdf(ctcLetterDocument(row.ctcLetter))
		return { filename: ctcLetterFilename(row.ctcLetter), base64: pdf.toString("base64") }
	}

	/**
	 * RON-129: set a CTC-only review up for the ENP to certify alone.
	 *
	 * Every document becomes "Signed" (pre_signed): the principal already e-signed the Copy Request
	 * letter, so the ENP is the only live signer. Remote / hybrid requests move to the in-person
	 * QuickSign path, which needs no meeting — the ENP plots and seals from their own session.
	 */
	private async prepareCtcEnpAloneSigning(
		row: DocumentReviewRequestRow
	): Promise<DocumentReviewRequestRow> {
		const now = new Date()
		await db
			.update(documentReviewRequestFiles)
			.set({ signingMode: "pre_signed" })
			.where(eq(documentReviewRequestFiles.reviewRequestId, row.id))
		const movesOffMeeting = row.sessionMode !== "in_person"
		if (movesOffMeeting && row.quoteAppointmentId) {
			await db
				.update(appointments)
				.set({ sessionMode: "in_person", updatedAt: now })
				.where(eq(appointments.id, row.quoteAppointmentId))
		}
		const [updated] = await db
			.update(documentReviewRequests)
			.set({
				signingMode: "pre_signed",
				...(movesOffMeeting ? { sessionMode: "in_person" as const } : {}),
				updatedAt: now,
			})
			.where(eq(documentReviewRequests.id, row.id))
			.returning()
		return updated ?? row
	}

	/**
	 * RON-127: store a Certified True Copy request made from an existing ENB record. The caller
	 * (SignedService) has already checked the principal, the record and the supporting files, and
	 * made the fresh server-side copy of the original notarized PDF.
	 *
	 * The request is assigned to the act's ENP only: status `pending`, stage `received`, no claim
	 * token, no pool fan-out, no quote window. Only that ENP and their secretaries are notified.
	 */
	async createCtcRequest(args: {
		clientUserId: string
		workspaceSubOrgId: string | null
		enpUserId: string
		registryActId: string
		title: string
		copyFileObjectId: string
		copyDisplayName: string | null
		letter: CtcRequestLetterInput
		supportingFiles: NonNullable<DocumentReviewRequestRow["ctcSupportingFiles"]>
	}): Promise<{ reviewRequestId: string; referenceNo: string; stage: "received" }> {
		const now = new Date()
		const referenceNo = newCtcReferenceNo(now)
		const reviewRequestId = await db.transaction(async tx => {
			// RON-150: pin the server-made ENB copy (id + sha256) so only it can be certified.
			const [source] = await tx
				.select({ sha256: fileObjects.sha256 })
				.from(fileObjects)
				.where(eq(fileObjects.id, args.copyFileObjectId))
				.limit(1)
			if (!source?.sha256) {
				throw new ORPCError("INTERNAL_SERVER_ERROR", {
					message: "The copy of the ENB record could not be verified",
				})
			}
			const [inserted] = await tx
				.insert(documentReviewRequests)
				.values({
					clientUserId: args.clientUserId,
					enpUserId: args.enpUserId,
					workspaceSubOrgId: args.workspaceSubOrgId,
					title: args.title,
					notarizationType: CTC_NOTARIZATION_TYPE,
					// The ENP certifies alone; there is no live session for a CTC (RON-129).
					sessionMode: "in_person",
					signingMode: "pre_signed",
					appointmentPurpose: "notarization",
					status: "pending",
					ctcStage: "received",
					ctcRegistryActId: args.registryActId,
					ctcReferenceNo: referenceNo,
					ctcSourceFileObjectId: args.copyFileObjectId,
					ctcSourceSha256: source.sha256,
					ctcSupportingFiles: args.supportingFiles,
					// Routed to the record's ENP: no acceptance step, never claimable from the pool.
					clientAcceptedEnpAt: now,
					directEnpUserId: args.enpUserId,
					claimToken: null,
					// The quote comes after approval (RON-126), so there is no quote-send window.
					offersOpenUntil: null,
					createdAt: now,
					updatedAt: now,
				})
				.returning({ id: documentReviewRequests.id })
			if (!inserted) throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Create failed" })
			await tx.insert(documentReviewRequestFiles).values({
				reviewRequestId: inserted.id,
				fileObjectId: args.copyFileObjectId,
				displayName: args.copyDisplayName,
				notarizationType: CTC_NOTARIZATION_TYPE,
				signingMode: "pre_signed",
				ctcRequestLetter: toStoredCtcRequestLetter(args.letter, now),
				sortOrder: 0,
				createdAt: now,
			})
			return inserted.id
		})

		await this.messages.ensureDirectContact(args.clientUserId, args.enpUserId)
		const payload = { reviewRequestId, clientId: args.clientUserId, ctcStage: "received" }
		this.events.emitToUser(args.enpUserId, "document-review:pending", payload)
		this.notifySecretaryUsersForEnp(args.enpUserId, "document-review:pending", payload)
		// RON-153: email the originating ENP and send the principal a receipt.
		await this.sendCtcStepEmails("submitted", reviewRequestId)
		return { reviewRequestId, referenceNo, stage: "received" }
	}

	/**
	 * RON-127: the principal's e-signed Copy Request letter as a PDF. Readable by the client,
	 * the assigned ENP, and any secretary who may view that ENP's reviews.
	 */
	async getCtcRequestLetterPdf(
		ctx: QlegalSessionContext | null,
		input: { id: string; fileObjectId: string }
	): Promise<{ filename: string; base64: string }> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const [row] = await db
			.select({
				clientUserId: documentReviewRequests.clientUserId,
				enpUserId: documentReviewRequests.enpUserId,
			})
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, input.id))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Review request ${input.id} not found` })
		const allowed =
			row.clientUserId === ctx.userId ||
			row.enpUserId === ctx.userId ||
			(row.enpUserId ? await secretaryCanViewForEnp(ctx.userId, row.enpUserId) : false)
		if (!allowed) {
			throw new ORPCError("FORBIDDEN", { message: "You cannot view this Copy Request letter" })
		}
		const [file] = await db
			.select({
				ctcRequestLetter: documentReviewRequestFiles.ctcRequestLetter,
				displayName: documentReviewRequestFiles.displayName,
			})
			.from(documentReviewRequestFiles)
			.where(
				and(
					eq(documentReviewRequestFiles.reviewRequestId, input.id),
					eq(documentReviewRequestFiles.fileObjectId, input.fileObjectId)
				)
			)
			.limit(1)
		if (!file?.ctcRequestLetter) {
			throw new ORPCError("NOT_FOUND", { message: "This document has no Copy Request letter" })
		}
		const pdf = await renderCtcRequestLetterPdf(file.ctcRequestLetter)
		const base = (file.displayName?.trim() || "document").replace(/\.pdf$/i, "")
		return { filename: `Copy-Request-Letter-${base}.pdf`, base64: pdf.toString("base64") }
	}

	async declineQuote(
		ctx: QlegalSessionContext | null,
		input: DeclineDocumentReviewQuote
	): Promise<DocumentReviewRequest> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, input.id))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Review request ${input.id} not found` })
		if (row.clientUserId !== ctx.userId) {
			throw new ORPCError("FORBIDDEN", { message: "Only the client can decline a review quote" })
		}
		if (row.status !== "quote_sent") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Only review requests with a sent quote can be declined",
			})
		}
		const ctcDeclineBlocked = ctcClientCloseBlockedReason(row.ctcStage)
		if (ctcDeclineBlocked) throw new ORPCError("BAD_REQUEST", { message: ctcDeclineBlocked })

		const closed = await this.closeOrPoolUpload(row, {
			previousEnpUserId: row.enpUserId,
			clientNotice: input.declineReason.trim(),
			enpInitiated: {
				status: "declined",
				declineReason: input.declineReason.trim(),
			},
		})

		if (closed.kind === "pooled" && row.enpUserId) {
			this.events.emitToUser(row.enpUserId, "document-review:updated", {
				reviewRequestId: row.id,
				status: "open",
			})
			this.notifySecretaryUsersForEnp(row.enpUserId, "document-review:updated", {
				reviewRequestId: row.id,
				status: "open",
			})
		} else if (closed.kind === "cancelled_pool" && row.enpUserId) {
			this.notifySecretaryUsersForEnp(row.enpUserId, "document-review:updated", {
				reviewRequestId: row.id,
				status: "cancelled",
			})
		}

		return (await this.shapeMany([closed.row], { viewerUserId: ctx.userId }))[0]!
	}

	async advanceQuicksign(
		ctx: QlegalSessionContext | null,
		reviewId: string
	): Promise<AdvanceDocumentReviewQuicksignResponse> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, reviewId))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Review request ${reviewId} not found` })
		if (row.enpUserId !== ctx.userId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the assigned ENP can advance this QuickSign queue",
			})
		}
		if (row.status !== "approved" || row.approvedPath !== "quicksign") {
			throw new ORPCError("BAD_REQUEST", {
				message: "This review request is not an active IEN QuickSign queue",
			})
		}

		const fileLinks = await this.loadOrderedReviewFiles(row.id)
		if (!fileLinks.length) {
			throw new ORPCError("BAD_REQUEST", { message: "This review has no documents" })
		}

		await this.assertActiveQuicksignDocComplete(ctx, fileLinks, row.activeQuicksignProjectId)

		const orderedLinks = [...fileLinks].sort((a, b) => a.sortOrder - b.sortOrder)
		const activeIndex = this.resolveActiveQuicksignFileIndex(
			orderedLinks,
			row.activeQuicksignProjectId
		)
		const nextLink = orderedLinks[activeIndex]
		const notarizationType = row.notarizationType ?? ("acknowledgment" as const)

		if (!nextLink) {
			const shaped = (await this.shapeMany([row]))[0]!
			return { reviewRequest: shaped, quicksign: null }
		}

		if (nextLink.quicksignProjectId) {
			const bootstrap = await this.buildQuicksignBootstrapForExistingReviewFile(ctx, {
				review: row,
				fileLink: nextLink,
				projectId: nextLink.quicksignProjectId,
				notarizationType,
				fileIndex: activeIndex + 1,
				totalDocuments: orderedLinks.length,
			})
			const now = new Date()
			const [updated] = await db
				.update(documentReviewRequests)
				.set({ activeQuicksignProjectId: nextLink.quicksignProjectId, updatedAt: now })
				.where(eq(documentReviewRequests.id, row.id))
				.returning()
			return {
				reviewRequest: (await this.shapeMany([updated!]))[0]!,
				quicksign: bootstrap,
			}
		}

		const bootstrap = await this.bootstrapQuicksignForReviewFile(ctx, {
			review: row,
			fileLink: nextLink,
			notarizationType,
			fileIndex: activeIndex + 1,
			totalDocuments: orderedLinks.length,
			setAsActive: true,
		})

		const [updated] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, row.id))
			.limit(1)

		return {
			reviewRequest: (await this.shapeMany([updated!]))[0]!,
			quicksign: bootstrap,
		}
	}

	async prepareQuicksignSigning(
		ctx: QlegalSessionContext | null,
		reviewId: string,
		input: { scope: "current" | "all"; projectId?: string }
	): Promise<{
		bootstrappedCount: number
		initiatedCount: number
		totalDocuments: number
		allReady: boolean
	}> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, reviewId))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Review request ${reviewId} not found` })
		if (row.enpUserId !== ctx.userId) {
			this.log.warn(
				`Denied QuickSign prepare on review ${reviewId}: user ${ctx.userId} is not the assigned ENP`
			)
			throw new ORPCError("FORBIDDEN", {
				message: "Only the assigned ENP can prepare QuickSign signing projects",
			})
		}
		if (row.status !== "approved" || row.approvedPath !== "quicksign") {
			throw new ORPCError("BAD_REQUEST", {
				message: "This review request is not an active IEN QuickSign queue",
			})
		}
		// SE-1: View Details (eDST receipts) must be saved before the IEN session starts.
		// RON-234: a Certified True Copy is eDST exempt, so it is never gated — not even one whose
		// file still carries the eDST quoted while RON-223 was live.
		const stampedFiles = row.ctcStage
			? []
			: await db
					.select({
						edstTransactionNo: documentReviewRequestFiles.edstTransactionNo,
						edstPaidAt: documentReviewRequestFiles.edstPaidAt,
						edstAtcCode: documentReviewRequestFiles.edstAtcCode,
					})
					.from(documentReviewRequestFiles)
					.where(
						and(
							eq(documentReviewRequestFiles.reviewRequestId, row.id),
							gt(documentReviewRequestFiles.edstCount, 0),
							isNull(documentReviewRequestFiles.removedAt)
						)
					)
		if (sessionStartBlockedByUnreviewedDetails(stampedFiles, row.detailsReviewedAt)) {
			this.log.warn(
				`Blocked IEN start on review ${reviewId}: View Details not reviewed (user ${ctx.userId})`
			)
			throw new ORPCError("UNPROCESSABLE_CONTENT", {
				message: DETAILS_REVIEW_REQUIRED_MESSAGE,
			})
		}

		const notarizationType = row.notarizationType ?? ("acknowledgment" as const)
		let bootstrappedCount = 0
		let initiatedCount = 0

		if (input.scope === "all") {
			let fileLinks = await this.loadOrderedReviewFiles(row.id)
			const totalDocuments = fileLinks.length
			for (let i = 0; i < fileLinks.length; i++) {
				const fileLink = fileLinks[i]!
				if (fileLink.quicksignProjectId) continue
				await this.bootstrapQuicksignForReviewFile(ctx, {
					review: row,
					fileLink,
					notarizationType,
					fileIndex: i + 1,
					totalDocuments,
					setAsActive: false,
				})
				bootstrappedCount += 1
			}

			fileLinks = await this.loadOrderedReviewFiles(row.id)
			for (const fileLink of fileLinks) {
				if (!fileLink.quicksignProjectId) continue
				const initiated = await this.tryInitiateQuicksignProjectForPlotting(
					ctx,
					fileLink.quicksignProjectId
				)
				if (initiated) initiatedCount += 1
			}

			const allReady = await this.areAllReviewQuicksignProjectsReadyForPlotting(fileLinks)
			return { bootstrappedCount, initiatedCount, totalDocuments, allReady }
		}

		const projectId = input.projectId?.trim()
		if (!projectId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "projectId is required when scope is current",
			})
		}

		const initiated = await this.tryInitiateQuicksignProjectForPlotting(ctx, projectId)
		if (initiated) initiatedCount = 1
		const fileLinks = await this.loadOrderedReviewFiles(row.id)
		const allReady = await this.areAllReviewQuicksignProjectsReadyForPlotting(fileLinks)
		return {
			bootstrappedCount: 0,
			initiatedCount,
			totalDocuments: Math.max(1, fileLinks.length),
			allReady,
		}
	}

	private async areAllReviewQuicksignProjectsReadyForPlotting(
		fileLinks: { quicksignProjectId: string | null }[]
	): Promise<boolean> {
		if (!fileLinks.length) return false
		for (const fileLink of fileLinks) {
			if (!fileLink.quicksignProjectId) return false
			const [project] = await db
				.select({
					status: quicksignProjects.status,
					plotCompletedAt: quicksignProjects.plotCompletedAt,
					appointmentId: quicksignProjects.appointmentId,
					doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
				})
				.from(quicksignProjects)
				.where(eq(quicksignProjects.id, fileLink.quicksignProjectId))
				.limit(1)
			if (!project) return false
			if (project.appointmentId || project.plotCompletedAt) continue
			if (!project.doconchainProjectUuid?.trim()) return false
			if (project.status !== "draft") return false
		}
		return true
	}

	private async tryInitiateQuicksignProjectForPlotting(
		ctx: QlegalSessionContext,
		projectId: string
	): Promise<boolean> {
		const [project] = await db
			.select({
				id: quicksignProjects.id,
				status: quicksignProjects.status,
				plotCompletedAt: quicksignProjects.plotCompletedAt,
				appointmentId: quicksignProjects.appointmentId,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, projectId))
			.limit(1)
		if (!project) return false
		if (project.appointmentId || project.plotCompletedAt) return false
		if (project.status !== "pending_signatures" && project.status !== "draft") return false

		try {
			await this.quicksign.initiateSigningProject(ctx, projectId)
			return true
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			if (msg.includes("Plotting is already complete") || msg.includes("signing links are sent")) {
				return false
			}
			throw e
		}
	}

	/**
	 * `sendQuote` creates a `quote_sent` appointment for the payment routes. A quote accepted
	 * without paying gets a new appointment instead, and the unused one used to stay until the
	 * expiry job cancelled it, so the client saw a Cancelled copy beside the live session. Any
	 * payment history keeps it. Failing here must not fail the acceptance: the job still runs.
	 */
	private async removeUnusedQuoteShell(shellId: string | null): Promise<void> {
		if (!shellId) return
		try {
			const [intent] = await db
				.select({ id: paymentIntents.id })
				.from(paymentIntents)
				.where(eq(paymentIntents.appointmentId, shellId))
				.limit(1)
			if (intent) return
			await db
				.delete(appointments)
				.where(and(eq(appointments.id, shellId), eq(appointments.status, "quote_sent")))
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`Unused quote appointment ${shellId} not removed: ${msg.slice(0, 120)}`)
		}
	}

	private async createRenMeetingFromReview(
		row: DocumentReviewRequestRow,
		input: {
			scheduledAt: Date
			durationMinutes: number
			notarizationType: ApproveDocumentReviewRequest["notarizationType"]
			notes?: string | null
		}
	): Promise<AcceptDocumentReviewQuoteResponse> {
		const fileLinks = await this.loadOrderedReviewFiles(row.id)
		const now = new Date()

		const enpUserId = requireAssignedEnpUserId(row)
		// sendQuote always creates a quote shell; promote it in place so the ENP/client URL
		// (/appointments/{quoteAppointmentId}) does not 404 after acceptance.
		if (row.quoteAppointmentId) {
			const quoteAppointmentId = row.quoteAppointmentId
			const [existing] = await db
				.select()
				.from(appointments)
				.where(eq(appointments.id, quoteAppointmentId))
				.limit(1)
			if (existing) {
				if ((row.appointmentPurpose ?? "notarization") === "notarization") {
					await assertNotarizationSlotsOpen({
						enpId: enpUserId,
						starts: [input.scheduledAt.toISOString()],
						holdMinutes: input.durationMinutes,
						sessionMode: row.sessionMode,
						excludeReviewId: row.id,
						excludeAppointmentId: quoteAppointmentId,
					})
				}
				if (existing.status !== "confirmed") {
					await db
						.update(appointments)
						.set({
							status: "confirmed",
							canStart: true,
							scheduledAt: input.scheduledAt,
							durationMinutes: input.durationMinutes,
							notes: input.notes ?? existing.notes,
							notarizationType: input.notarizationType,
							confirmedAt: now,
							bookingPaymentMethod: existing.bookingPaymentMethod ?? "waived",
							quotePaymentChannel: existing.quotePaymentChannel ?? "waived",
							updatedAt: now,
						})
						.where(eq(appointments.id, quoteAppointmentId))
				} else {
					await db
						.update(appointments)
						.set({
							scheduledAt: input.scheduledAt,
							durationMinutes: input.durationMinutes,
							canStart: true,
							notes: input.notes ?? existing.notes,
							updatedAt: now,
						})
						.where(eq(appointments.id, quoteAppointmentId))
				}
				await this.ensureConsultationDocumentsLinkedToAppointment(row, quoteAppointmentId)
				this.enqueueCalendarSync(quoteAppointmentId)
				const enpCtx = await this.buildEnpSessionContext(enpUserId)
				const activeQuicksignProjectId = await this.bootstrapRenMeetingQuicksignForAppointment(
					enpCtx,
					row,
					quoteAppointmentId,
					input.notarizationType
				)
				if (activeQuicksignProjectId) {
					await pruneOrphanAppointmentDocumentLinks(quoteAppointmentId)
				}
				await tryReserveEnbEntriesForPaidQuote(quoteAppointmentId)
				const [updated] = await db
					.update(documentReviewRequests)
					.set({
						status: "approved",
						approvedPath: "meeting",
						approvedAppointmentId: quoteAppointmentId,
						activeQuicksignProjectId,
						quoteScheduledAt: input.scheduledAt,
						respondedAt: now,
						...this.hybridSetupLockPatch(row, now),
						updatedAt: now,
					})
					.where(eq(documentReviewRequests.id, row.id))
					.returning()
				if (!updated) {
					throw new ORPCError("INTERNAL_SERVER_ERROR", {
						message: "Failed to update review request",
					})
				}
				if (row.sessionMode === "hybrid") {
					await this.provisionHybridParticipantsAfterFinalize({
						reviewId: row.id,
						parentAppointmentId: quoteAppointmentId,
					})
				}
				await this.provisionWitnessInvitesFromSigningDetails({
					reviewId: row.id,
					appointmentId: quoteAppointmentId,
				})
				return this.buildAcceptQuoteResponseForApproved(updated)
			}
		}

		if ((row.appointmentPurpose ?? "notarization") === "notarization") {
			await assertNotarizationSlotsOpen({
				enpId: enpUserId,
				starts: [input.scheduledAt.toISOString()],
				holdMinutes: input.durationMinutes,
				sessionMode: row.sessionMode,
				excludeReviewId: row.id,
				excludeAppointmentId: row.quoteAppointmentId ?? undefined,
			})
		}
		const subOrgId = await this.resolveEnpSubOrgId(enpUserId)

		const meetingFileLinks = await Promise.all(
			fileLinks.map(async f => {
				const reviewSourceFileId = f.fileObjectId
				const s3Key = (
					await db
						.select({ s3Key: fileObjects.s3Key })
						.from(fileObjects)
						.where(eq(fileObjects.id, reviewSourceFileId))
						.limit(1)
				)[0]?.s3Key
				const displayName =
					f.displayName?.trim() || (s3Key ? fileNameFromS3Key(s3Key) : "document.pdf")
				const { fileObjectId } = await this.files.copyReviewAttachmentToMeetingDocument({
					sourceFileId: reviewSourceFileId,
					enpUserId,
					subOrgId,
					displayName,
				})
				return { ...f, reviewSourceFileId, fileObjectId, displayName }
			})
		)

		const reviewDocTypes = await db
			.select({
				enpDocumentTypeId: documentReviewRequestDocumentTypes.enpDocumentTypeId,
				pricePhpSnapshot: documentReviewRequestDocumentTypes.pricePhpSnapshot,
			})
			.from(documentReviewRequestDocumentTypes)
			.where(eq(documentReviewRequestDocumentTypes.reviewRequestId, row.id))

		const [createdAppt] = await db
			.insert(appointments)
			.values({
				clientUserId: row.clientUserId,
				enpUserId,
				workspaceSubOrgId: row.workspaceSubOrgId ?? null,
				// T-014: the meeting inherits the review's pool pairing for the same ENP.
				enpFirmSubOrgId: enpUserId === row.enpUserId ? (row.enpFirmSubOrgId ?? null) : null,
				pairingBasis: enpUserId === row.enpUserId ? (row.pairingBasis ?? null) : null,
				title: row.title,
				description: row.note,
				status: "confirmed",
				kind: "standard",
				scheduledAt: input.scheduledAt,
				durationMinutes: input.durationMinutes,
				quoteSentAt: row.quoteSentAt ?? now,
				quoteVatApplied: row.quoteVatApplied,
				quoteExternalPaidFeePhp:
					typeof row.quoteExternalPaidFeePhp === "number" && row.quoteExternalPaidFeePhp > 0
						? row.quoteExternalPaidFeePhp
						: null,
				quoteBillingCompanyId: row.quoteBillingCompanyId ?? null,
				quotePaymentChannel:
					row.quotePaymentChannel === "billing_arrangement"
						? "billing_arrangement"
						: row.quotePaymentChannel === "waived"
							? "waived"
							: row.quotePaymentChannel === "cash"
								? "cash"
								: "altpaynet",
				bookingPaymentMethod:
					row.quotePaymentChannel === "cash"
						? "cash"
						: row.quotePaymentChannel === "billing_arrangement"
							? "billed"
							: null,
				notes: input.notes ?? null,
				notarizationType: input.notarizationType,
				sessionMode: row.sessionMode,
				appointmentPurpose: row.appointmentPurpose ?? "notarization",
				clientAppearanceMode: resolveClientAppearanceModeForSession({
					sessionMode: row.sessionMode,
					preferred: row.clientAppearanceMode,
				}),
				clientRecordingRequested: row.clientRecordingRequested ?? false,
				enpRecordingRequested: row.enpRecordingRequested ?? false,
				confirmedAt: now,
				canStart: true,
				expectedSessionSignerCount: row.expectedSessionSignerCount ?? 2,
				sessionSignerRoles: row.sessionSignerRoles ?? defaultSessionSignerRoles(),
				sessionSignerSlots: resolveReviewSessionSignerSlots({
					sessionSignerSlots: row.sessionSignerSlots,
					sessionSignerRoles: row.sessionSignerRoles,
					fallbackScheduledAt: input.scheduledAt.toISOString(),
				}),
				signerAdmissionMode: row.signerAdmissionMode ?? DEFAULT_SIGNER_ADMISSION_MODE,
				createdAt: now,
				updatedAt: now,
			})
			.returning()

		if (!createdAppt) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Appointment create failed" })
		}
		if (meetingFileLinks.length) {
			await db.insert(appointmentDocuments).values(
				meetingFileLinks.map(f => ({
					appointmentId: createdAppt.id,
					fileObjectId: f.fileObjectId,
					displayName: f.displayName,
					documentType: this.resolveReviewFileDocumentType(f, row.title),
					notarizationType: f.notarizationType ?? input.notarizationType,
					feePhp: f.feePhp ?? null,
					feeRemarks: f.feeRemarks ?? null,
					edstCount: normalizeEdstCount(f.edstCount),
					edstAmountCentavos: f.edstAmountCentavos ?? null,
					edstAtcCode: f.edstAtcCode ?? null,
					edstTransactionNo: f.edstTransactionNo?.trim() || null,
					edstPaidAt: f.edstPaidAt ?? null,
					edstEntryNumber: f.edstEntryNumber?.trim() || null,
					enpDocumentTypeId: f.enpDocumentTypeId ?? null,
					expectedSessionSignerCount:
						f.expectedSessionSignerCount ?? row.expectedSessionSignerCount ?? 2,
					sessionSignerRoles:
						f.sessionSignerRoles ??
						row.sessionSignerRoles ??
						defaultSessionSignerRoles(f.expectedSessionSignerCount ?? 2),
					sessionSignerSlots: resolveReviewSessionSignerSlots({
						sessionSignerSlots: f.sessionSignerSlots,
						sessionSignerRoles: f.sessionSignerRoles ?? row.sessionSignerRoles,
						fallbackScheduledAt: input.scheduledAt.toISOString(),
					}),
					createdAt: now,
				}))
			)
		}

		await tryReserveEnbEntriesForPaidQuote(createdAppt.id)

		await this.ensureConsultationDocumentsLinkedToAppointment(row, createdAppt.id)

		if (reviewDocTypes.length) {
			await db.insert(appointmentDocumentTypes).values(
				reviewDocTypes.map(t => ({
					appointmentId: createdAppt.id,
					enpDocumentTypeId: t.enpDocumentTypeId,
					pricePhpSnapshot: t.pricePhpSnapshot,
					createdAt: now,
				}))
			)
		}

		const enpCtx = await this.buildEnpSessionContext(enpUserId)
		const activeQuicksignProjectId = await this.bootstrapRenMeetingQuicksignProjects(
			enpCtx,
			row,
			meetingFileLinks,
			input.notarizationType,
			createdAppt.id
		)
		if (activeQuicksignProjectId) {
			await pruneOrphanAppointmentDocumentLinks(createdAppt.id, {
				keepFileObjectIds: meetingFileLinks.map(file => file.fileObjectId),
			})
		}

		const [updated] = await db
			.update(documentReviewRequests)
			.set({
				status: "approved",
				approvedPath: "meeting",
				approvedAppointmentId: createdAppt.id,
				activeQuicksignProjectId,
				quoteScheduledAt: input.scheduledAt,
				respondedAt: now,
				...this.hybridSetupLockPatch(row, now),
				updatedAt: now,
			})
			.where(eq(documentReviewRequests.id, row.id))
			.returning()

		if (!updated) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to update review request" })
		}
		await this.removeUnusedQuoteShell(row.quoteAppointmentId)
		// A free (or otherwise directly approved) hybrid quote skips the payment finalize, which is
		// where the setup is locked and the participants are invited; do both here.
		if (row.sessionMode === "hybrid") {
			await this.provisionHybridParticipantsAfterFinalize({
				reviewId: row.id,
				parentAppointmentId: createdAppt.id,
			})
		}
		await this.provisionWitnessInvitesFromSigningDetails({
			reviewId: row.id,
			appointmentId: createdAppt.id,
		})

		const [clientUser] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, row.clientUserId))
			.limit(1)
		const enpName = await this.loadDisplayName(enpUserId)
		if (clientUser?.email) {
			try {
				const clientName = await this.loadDisplayName(row.clientUserId)
				const appBase = publicAppUrl()
				const lobbyUrl = `${appBase}/appointments/${createdAppt.id}/lobby`
				const primaryDocumentTitle = meetingFileLinks[0]?.displayName?.trim() || row.title
				const invite = buildQuicksignSessionInviteEmail({
					recipientName: clientName,
					enpName,
					documentTitle: primaryDocumentTitle,
					notarizationTypeLabel: formatNotarizationLabel(createdAppt.notarizationType),
					joinSessionUrl: lobbyUrl,
					signDocumentUrl: lobbyUrl,
				})
				await this.email.sendQuicksignSessionInvite(clientUser.email, invite)
			} catch (e) {
				this.log.warn(
					`approval email failed: ${e instanceof Error ? e.message : String(e)}`.slice(0, 280)
				)
			}
		}

		const shapedReview = (await this.shapeMany([updated]))[0]!

		return {
			reviewRequest: shapedReview,
			appointment: {
				id: createdAppt.id,
				clientId: createdAppt.clientUserId,
				clientName: await this.loadDisplayName(createdAppt.clientUserId),
				enpId: createdAppt.enpUserId,
				enpName,
				title: createdAppt.title,
				description: createdAppt.description,
				status: createdAppt.status,
				scheduledAt: createdAppt.scheduledAt.toISOString(),
				durationMinutes: createdAppt.durationMinutes,
				location: createdAppt.location,
				isVirtual: true,
				meetingUrl: createdAppt.meetingUrl,
				notes: createdAppt.notes,
				notarizationType: createdAppt.notarizationType,
				sessionMode: createdAppt.sessionMode,
				appointmentPurpose: createdAppt.appointmentPurpose ?? "notarization",
				clientAppearanceMode: resolveClientAppearanceModeForSession({
					sessionMode: createdAppt.sessionMode,
					preferred: createdAppt.clientAppearanceMode,
				}),
				enpAppearanceMode:
					createdAppt.sessionMode === "hybrid" ? (createdAppt.enpAppearanceMode ?? null) : null,
				clientRecordingRequested: createdAppt.clientRecordingRequested ?? false,
				enpRecordingRequested: createdAppt.enpRecordingRequested ?? false,
				kind: createdAppt.kind,
				declineReason: createdAppt.declineReason,
				documentsCount: fileLinks.length,
				canStart: false,
				canRejoin: false,
				enbSigningStatus: createdAppt.enbSigningStatus,
				enbSigningStartedAt: createdAppt.enbSigningStartedAt?.toISOString() ?? null,
				enbSigningCompletedAt: createdAppt.enbSigningCompletedAt?.toISOString() ?? null,
				expectedSessionSignerCount: createdAppt.expectedSessionSignerCount ?? 2,
				sessionSignerRoles: createdAppt.sessionSignerRoles ?? ["enp", "principal"],
				sessionSignerSlots: createdAppt.sessionSignerSlots ?? [],
				sessionSignerSlotSigned: [],
				viewerIsGuestInvitee: false,
				viewerInviteRole: null,
				viewerAppearanceMode: null,
				signerAdmissionMode: createdAppt.signerAdmissionMode ?? DEFAULT_SIGNER_ADMISSION_MODE,
				parentAppointmentId: createdAppt.parentAppointmentId ?? null,
				childAppointmentIds: [],
				createdAt: createdAppt.createdAt,
				updatedAt: createdAppt.updatedAt,
			},
		}
	}

	private async approveForQuicksign(
		ctx: QlegalSessionContext,
		input: ApproveDocumentReviewRequest
	): Promise<ApproveDocumentReviewRequestResponse> {
		const [row] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, input.id))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Review request ${input.id} not found` })
		if ((row.appointmentPurpose ?? "notarization") === "consultation") {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Consultation sessions do not use QuickSign or DocOnChain. Documents stay view-only on the appointment.",
			})
		}

		// RON-129: a Certified True Copy reaches QuickSign only once its payment is confirmed.
		if (row.ctcStage && !ctcStageAllowsCertification(row.ctcStage)) {
			throw new ORPCError("BAD_REQUEST", { message: CTC_CERTIFY_BEFORE_PAYMENT_MESSAGE })
		}

		const fileLinks = await this.loadOrderedReviewFiles(row.id)
		if (!fileLinks.length) {
			throw new ORPCError("BAD_REQUEST", { message: "This review has no documents to notarize" })
		}

		const notarizationType = input.notarizationType
		const firstFile = fileLinks[0]!
		await this.ienAttestation.assertSelectedTemplatesReady(
			requireAssignedEnpUserId(row),
			// RON-208: a Certified True Copy needs only the ENP's text (the ENP certifies alone).
			attestationTemplateRolesFor(row.ctcStage ? CTC_NOTARIZATION_TYPE : notarizationType, [
				"enp",
				"principal",
				"witness",
			] as const).map(role => ({
				notarizationType,
				sessionMode: row.sessionMode,
				signingMode: resolveQuicksignSigningModeFromReview(
					firstFile.signingMode ?? row.signingMode,
					notarizationType
				),
				role,
				signerCount: "individual" as const,
				principalCapacity: "individual" as const,
			}))
		)
		const bootstrap = await this.bootstrapQuicksignForReviewFile(ctx, {
			review: row,
			fileLink: firstFile,
			notarizationType,
			fileIndex: 1,
			totalDocuments: fileLinks.length,
			setAsActive: true,
		})

		const now = new Date()
		const [updated] = await db
			.update(documentReviewRequests)
			.set({
				status: "approved",
				approvedPath: "quicksign",
				approvedAppointmentId: null,
				activeQuicksignProjectId: bootstrap.quicksignProjectId,
				respondedAt: now,
				updatedAt: now,
			})
			.where(eq(documentReviewRequests.id, row.id))
			.returning()

		if (!updated) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to update review request" })
		}

		this.events.emitToUser(row.clientUserId, "document-review:updated", {
			reviewRequestId: row.id,
			status: "approved",
			quicksignProjectId: bootstrap.quicksignProjectId,
		})
		if (row.enpUserId) {
			this.notifySecretaryUsersForEnp(row.enpUserId, "document-review:updated", {
				reviewRequestId: row.id,
				status: "approved",
				quicksignProjectId: bootstrap.quicksignProjectId,
			})
		}

		return {
			reviewRequest: (await this.shapeMany([updated]))[0]!,
			appointment: null,
			quicksign: bootstrap,
		}
	}

	async reject(
		ctx: QlegalSessionContext | null,
		id: string,
		rejectionReason: string
	): Promise<DocumentReviewRequest> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, id))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Review request ${id} not found` })
		const isAssignedEnp = row.enpUserId === ctx.userId
		if (!isAssignedEnp) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the assigned ENP can reject this request",
			})
		}
		if (row.status !== "open" && row.status !== "pending" && row.status !== "quote_sent") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Only open, pending, or quoted requests can be rejected",
			})
		}
		// RON-149: a CTC is denied only through denyCtc (official Denial letter).
		const ctcRejectBlocked = ctcRejectBlockedReason(row.ctcStage)
		if (ctcRejectBlocked) throw new ORPCError("BAD_REQUEST", { message: ctcRejectBlocked })

		const enpKyc = await assertProfileKycVerified(ctx.userId, "enp")
		if (!enpKyc.ok) throw new ORPCError("FORBIDDEN", { message: enpKyc.detail })

		const actingEnpUserId = row.enpUserId ?? ctx.userId
		const closed = await this.closeOrPoolUpload(row, {
			previousEnpUserId: actingEnpUserId,
			clientNotice: rejectionReason.trim(),
			enpInitiated: {
				status: "rejected",
				rejectionReason: rejectionReason.trim(),
			},
		})

		if (closed.kind === "pooled") {
			this.events.emitToUser(row.clientUserId, "document-review:updated", {
				reviewRequestId: row.id,
				status: "open",
			})
			this.notifySecretaryUsersForEnp(actingEnpUserId, "document-review:updated", {
				reviewRequestId: row.id,
				status: "open",
			})

			await this.notifyClientUploadNotAccepted({
				clientUserId: row.clientUserId,
				enpUserId: actingEnpUserId,
				title: row.title,
				reviewId: row.id,
				reason: rejectionReason.trim(),
				appointmentPurpose: row.appointmentPurpose,
			})
		} else if (closed.kind === "cancelled_pool") {
			// cancelOpenPoolUpload already emailed + emitted cancelled to the client.
			this.notifySecretaryUsersForEnp(actingEnpUserId, "document-review:updated", {
				reviewRequestId: row.id,
				status: "cancelled",
			})
		}

		return (await this.shapeMany([closed.row], { viewerUserId: ctx.userId }))[0]!
	}

	async cancel(
		ctx: QlegalSessionContext | null,
		id: string,
		poolAction?: CancelDocumentReviewRequest["poolAction"]
	): Promise<DocumentReviewRequest> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, id))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Review request ${id} not found` })
		if (row.clientUserId !== ctx.userId) {
			throw new ORPCError("FORBIDDEN", { message: "Only the client can cancel this request" })
		}
		if (row.status !== "pending" && row.status !== "quote_sent" && row.status !== "open") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Only open, pending, or quote-sent requests can be cancelled",
			})
		}
		const ctcCancelBlocked = ctcClientCloseBlockedReason(row.ctcStage)
		if (ctcCancelBlocked) throw new ORPCError("BAD_REQUEST", { message: ctcCancelBlocked })

		const isOpenPoolUpload = row.initiatedBy !== "enp" && !row.directEnpUserId
		if (isOpenPoolUpload && poolAction === "return_to_pool") {
			if (row.status === "open" && !row.enpUserId) {
				return (await this.shapeMany([row], { viewerUserId: ctx.userId }))[0]!
			}

			const returned = await this.releaseUploadToOpenPool(row, {
				previousEnpUserId: row.enpUserId,
				clientNotice: null,
			})
			return (await this.shapeMany([returned], { viewerUserId: ctx.userId }))[0]!
		}

		if (isOpenPoolUpload && poolAction === "cancel_completely") {
			const cancelled = await this.cancelOpenPoolUpload(row, {
				notice: "Upload cancelled by the client",
				notifyClientToReupload: false,
				recordAssignedEnpApproval: true,
			})
			return (await this.shapeMany([cancelled], { viewerUserId: ctx.userId }))[0]!
		}

		// Unassigned open upload: client withdraws permanently.
		if (row.status === "open" && !row.enpUserId) {
			const now = new Date()
			const [updated] = await db
				.update(documentReviewRequests)
				.set({ status: "cancelled", respondedAt: now, updatedAt: now })
				.where(eq(documentReviewRequests.id, id))
				.returning()

			if (!updated) {
				throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to cancel review request" })
			}

			await db
				.update(documentReviewOffers)
				.set({ status: "withdrawn", updatedAt: now })
				.where(
					and(
						eq(documentReviewOffers.reviewRequestId, id),
						eq(documentReviewOffers.status, "active")
					)
				)

			return (await this.shapeMany([updated], { viewerUserId: ctx.userId }))[0]!
		}

		const closed = await this.closeOrPoolUpload(row, {
			previousEnpUserId: row.enpUserId,
			clientNotice: null,
			enpInitiated: { status: "cancelled" },
		})

		if (closed.kind === "pooled" && row.enpUserId) {
			this.events.emitToUser(row.enpUserId, "document-review:updated", {
				reviewRequestId: row.id,
				status: "open",
			})
			this.notifySecretaryUsersForEnp(row.enpUserId, "document-review:updated", {
				reviewRequestId: row.id,
				status: "open",
			})
		}

		return (await this.shapeMany([closed.row], { viewerUserId: ctx.userId }))[0]!
	}

	async replaceFile(
		ctx: QlegalSessionContext | null,
		input: ReplaceDocumentReviewFile
	): Promise<DocumentReviewRequest> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, input.id))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Review request ${input.id} not found` })
		if (row.clientUserId !== ctx.userId) {
			throw new ORPCError("FORBIDDEN", { message: "Only the client can change these documents" })
		}
		// RON-150: the CTC copy is the server-made ENB copy and is never replaced.
		assertNotCtcSourceCopy(row)
		if (row.status !== "open" && row.status !== "pending") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Documents can only be changed before the notary sends a quote",
			})
		}

		const previousFileObjectId = input.previousFileObjectId.trim()
		const nextFileObjectId = input.fileObjectId.trim()
		if (previousFileObjectId === nextFileObjectId) {
			throw new ORPCError("BAD_REQUEST", { message: "Choose a different file to replace this one" })
		}

		const files = await this.loadOrderedReviewFiles(row.id)
		const target = files.find(f => f.fileObjectId === previousFileObjectId)
		if (!target) {
			throw new ORPCError("NOT_FOUND", { message: "That document is not part of this upload" })
		}
		if (files.some(f => f.fileObjectId === nextFileObjectId)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "That file is already attached to this upload",
			})
		}

		await this.assertClientUploadFiles(
			ctx.userId,
			[...files.filter(f => f !== target).map(f => f.fileObjectId), nextFileObjectId],
			{
				skipTotalSizeLimit: (row.appointmentPurpose ?? "notarization") === "consultation",
				maxBytes: requestMaxBytesForLimitMb(normalizeDocumentUploadLimitMb(row.uploadLimitMb)),
			}
		)

		const signing = this.resolveReplacementSigning(target, input.signerStatuses)
		// QUA-266: seats follow the confirmed statuses, on the file and on the request.
		const nextSigning = signing
			? {
					signingMode: signing.mode,
					expectedSessionSignerCount: target.expectedSessionSignerCount,
					clientSigningDetails: signing,
				}
			: null
		const fileSeats = nextSigning ? persistedSignerFields(nextSigning) : null
		const requestSeats = nextSigning
			? persistedRequestSignerFields(
					files.map(f =>
						f === target
							? nextSigning
							: {
									signingMode: f.signingMode,
									expectedSessionSignerCount: f.expectedSessionSignerCount,
									clientSigningDetails: f.clientSigningDetails ?? null,
								}
					)
				)
			: null
		const requestSigningMode = nextSigning
			? files.some(f => (f === target ? nextSigning.signingMode : f.signingMode) === "pre_signed")
				? ("pre_signed" as const)
				: ("live" as const)
			: null

		const now = new Date()
		await db
			.update(documentReviewRequestFiles)
			.set({
				fileObjectId: nextFileObjectId,
				displayName: input.displayName?.trim() || target.displayName,
				// QUA-266: the new file carries only the statuses confirmed for it.
				...(signing && fileSeats
					? {
							clientSigningDetails: signing,
							signingMode: signing.mode,
							clientSigningMode: signing.mode,
							signingStatusConfirmedAt: now,
							expectedSessionSignerCount: fileSeats.expectedSessionSignerCount,
							sessionSignerRoles: fileSeats.sessionSignerRoles,
						}
					: {}),
				notarizationType: null,
				feePhp: null,
				edstCount: 0,
				edstAmountCentavos: null,
				edstAtcCode: null,
				quicksignProjectId: null,
			})
			.where(
				and(
					eq(documentReviewRequestFiles.reviewRequestId, row.id),
					eq(documentReviewRequestFiles.fileObjectId, previousFileObjectId)
				)
			)

		// Marketplace offers priced the old document; drop them so ENPs re-quote the new file.
		const withdrawnOffers = await db
			.update(documentReviewOffers)
			.set({ status: "withdrawn", updatedAt: now })
			.where(
				and(
					eq(documentReviewOffers.reviewRequestId, row.id),
					eq(documentReviewOffers.status, "active")
				)
			)
			.returning({ enpUserId: documentReviewOffers.enpUserId })

		const [updated] = await db
			.update(documentReviewRequests)
			.set({
				updatedAt: now,
				...(withdrawnOffers.length > 0
					? {
							offersOpenUntil:
								row.status === "open" && !row.enpUserId
									? documentReviewOpenPoolExpiresAt(row.createdAt)
									: row.directEnpUserId
										? null
										: documentReviewQuoteSendExpiresAt(now),
						}
					: {}),
				...(requestSeats && requestSigningMode
					? {
							signingMode: requestSigningMode,
							expectedSessionSignerCount: requestSeats.expectedSessionSignerCount,
							sessionSignerRoles: requestSeats.sessionSignerRoles,
						}
					: {}),
			})
			.where(eq(documentReviewRequests.id, row.id))
			.returning()

		const notifyEnpIds = new Set(withdrawnOffers.map(o => o.enpUserId))
		if (row.enpUserId) notifyEnpIds.add(row.enpUserId)
		for (const enpUserId of notifyEnpIds) {
			this.events.emitToUser(enpUserId, "document-review:updated", {
				reviewRequestId: row.id,
				status: row.status,
			})
		}
		if (row.enpUserId) {
			this.notifySecretaryUsersForEnp(row.enpUserId, "document-review:updated", {
				reviewRequestId: row.id,
				status: row.status,
			})
		}

		return (await this.shapeMany([updated ?? row], { viewerUserId: ctx.userId }))[0]!
	}

	/**
	 * Removes one document without deleting the stored file (soft remove, audited on the file row).
	 * - Assigned ENP: while the request is open, pending, or quoted.
	 * - Client: only before the notary sends a quote (open or pending), the same window as replaceFile.
	 * At least one non-removed document must remain.
	 */
	async removeFile(
		ctx: QlegalSessionContext | null,
		input: RemoveDocumentReviewFile
	): Promise<DocumentReviewRequest> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, input.id))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Review request ${input.id} not found` })
		const isAssignedEnp = Boolean(row.enpUserId) && row.enpUserId === ctx.userId
		const isClientRemoval = !isAssignedEnp && row.clientUserId === ctx.userId
		if (!isAssignedEnp && !isClientRemoval) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the client or the assigned ENP can remove a document from this request",
			})
		}
		// RON-150: the CTC copy is the server-made ENB copy and is never removed.
		assertNotCtcSourceCopy(row)
		if (isClientRemoval) {
			if (row.status !== "open" && row.status !== "pending") {
				throw new ORPCError("BAD_REQUEST", {
					message: "Documents can only be removed before the notary sends a quote",
				})
			}
		} else if (row.status !== "open" && row.status !== "pending" && row.status !== "quote_sent") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Documents can only be removed while the request is open, pending, or quoted",
			})
		}

		const fileObjectId = input.fileObjectId.trim()
		const files = await this.loadOrderedReviewFiles(row.id)
		const target = files.find(file => file.fileObjectId === fileObjectId)
		if (!target) {
			throw new ORPCError("NOT_FOUND", { message: "That document is not part of this upload" })
		}
		if (files.length < 2) {
			throw new ORPCError("BAD_REQUEST", {
				message: "A notarization needs at least one document",
			})
		}

		const now = new Date()
		const reason = input.reason.trim()
		await db
			.update(documentReviewRequestFiles)
			.set({
				removedAt: now,
				removedByUserId: ctx.userId,
				removedReason: reason,
			})
			.where(
				and(
					eq(documentReviewRequestFiles.reviewRequestId, row.id),
					eq(documentReviewRequestFiles.fileObjectId, fileObjectId),
					activeReviewFileSql()
				)
			)

		const remaining = await this.loadOrderedReviewFiles(row.id)
		// Client removal: offers priced the old document set, and the signer seats follow the
		// documents that remain (same rules as replaceFile).
		let withdrawnOfferEnpIds: string[] = []
		let remainingSeats: ReturnType<typeof persistedRequestSignerFields> | null = null
		if (isClientRemoval) {
			withdrawnOfferEnpIds = (
				await db
					.update(documentReviewOffers)
					.set({ status: "withdrawn", updatedAt: now })
					.where(
						and(
							eq(documentReviewOffers.reviewRequestId, row.id),
							eq(documentReviewOffers.status, "active")
						)
					)
					.returning({ enpUserId: documentReviewOffers.enpUserId })
			).map(offer => offer.enpUserId)
			remainingSeats = persistedRequestSignerFields(
				remaining.map(f => ({
					signingMode: f.signingMode,
					expectedSessionSignerCount: f.expectedSessionSignerCount,
					clientSigningDetails: f.clientSigningDetails ?? null,
				}))
			)
		}
		if (row.quoteAppointmentId && row.sessionMode !== "in_person") {
			await this.restageQuoteShellDocuments(row, remaining)
		} else if (row.quoteAppointmentId) {
			await db
				.delete(appointmentDocuments)
				.where(
					and(
						eq(appointmentDocuments.appointmentId, row.quoteAppointmentId),
						eq(appointmentDocuments.fileObjectId, fileObjectId)
					)
				)
		}

		const quoteTotalPhp = this.resolveReviewQuoteFeeTotalPhp(row, remaining)
		if (row.status === "quote_sent" && row.quoteAppointmentId) {
			await this.withdrawQuotePayment(row.quoteAppointmentId, "Document removed from quote")
			if (quoteTotalPhp > 0) {
				const channel = row.quotePaymentChannel
				await this.issueQuotePayment(
					row.quoteAppointmentId,
					channel === "external" ||
						channel === "billing_arrangement" ||
						channel === "waived" ||
						channel === "cash"
						? channel
						: "altpaynet"
				)
			}
		}

		const [updated] = await db
			.update(documentReviewRequests)
			.set({
				updatedAt: now,
				...(isClientRemoval && withdrawnOfferEnpIds.length > 0
					? {
							offersOpenUntil:
								row.status === "open" && !row.enpUserId
									? documentReviewOpenPoolExpiresAt(row.createdAt)
									: row.directEnpUserId
										? null
										: documentReviewQuoteSendExpiresAt(now),
						}
					: {}),
				...(remainingSeats
					? {
							signingMode: remaining.some(f => f.signingMode === "pre_signed")
								? ("pre_signed" as const)
								: ("live" as const),
							expectedSessionSignerCount: remainingSeats.expectedSessionSignerCount,
							sessionSignerRoles: remainingSeats.sessionSignerRoles,
						}
					: {}),
			})
			.where(eq(documentReviewRequests.id, row.id))
			.returning()

		const payload = { reviewRequestId: row.id, status: row.status }
		this.events.emitToUser(row.clientUserId, "document-review:updated", payload)
		const notifyEnpIds = new Set(withdrawnOfferEnpIds)
		if (row.enpUserId) notifyEnpIds.add(row.enpUserId)
		for (const enpUserId of notifyEnpIds) {
			this.events.emitToUser(enpUserId, "document-review:updated", payload)
		}
		if (row.enpUserId) {
			this.notifySecretaryUsersForEnp(row.enpUserId, "document-review:updated", payload)
		}

		return (await this.shapeMany([updated ?? row], { viewerUserId: ctx.userId }))[0]!
	}

	/**
	 * Remote and hybrid quote shells price `appointment_attachment` copies, not the
	 * review file id. Rebuild those copies from the documents still on the quote
	 * so the reissued invoice cannot charge a removed file.
	 */
	private async restageQuoteShellDocuments(
		row: typeof documentReviewRequests.$inferSelect,
		remaining: Awaited<ReturnType<DocumentReviewRequestsService["loadOrderedReviewFiles"]>>
	): Promise<void> {
		const appointmentId = row.quoteAppointmentId
		const enpUserId = row.enpUserId
		if (!appointmentId || !enpUserId) return

		await db
			.delete(appointmentDocuments)
			.where(eq(appointmentDocuments.appointmentId, appointmentId))

		if (remaining.length === 0) return

		const subOrgId = await this.resolveEnpSubOrgId(enpUserId)
		const now = new Date()
		const scheduledAt = new Date().toISOString()
		const staged = await Promise.all(
			remaining.map(async file => {
				const displayName = file.displayName?.trim() || "document.pdf"
				const copied = await this.files.copyReviewAttachmentToMeetingDocument({
					sourceFileId: file.fileObjectId,
					enpUserId,
					subOrgId,
					displayName,
				})
				return { ...file, fileObjectId: copied.fileObjectId, displayName }
			})
		)

		await db.insert(appointmentDocuments).values(
			staged.map(file => ({
				appointmentId,
				fileObjectId: file.fileObjectId,
				displayName: file.displayName,
				documentType: this.resolveReviewFileDocumentType(file, row.title),
				notarizationType: file.notarizationType ?? row.notarizationType,
				feePhp: file.feePhp ?? null,
				feeRemarks: file.feeRemarks ?? null,
				edstCount: normalizeEdstCount(file.edstCount),
				edstAmountCentavos: file.edstAmountCentavos ?? null,
				edstAtcCode: file.edstAtcCode ?? null,
				edstTransactionNo: file.edstTransactionNo?.trim() || null,
				edstPaidAt: file.edstPaidAt ?? null,
				edstEntryNumber: file.edstEntryNumber?.trim() || null,
				enpDocumentTypeId: file.enpDocumentTypeId ?? null,
				expectedSessionSignerCount:
					file.expectedSessionSignerCount ?? row.expectedSessionSignerCount ?? 2,
				sessionSignerRoles:
					file.sessionSignerRoles ??
					row.sessionSignerRoles ??
					defaultSessionSignerRoles(file.expectedSessionSignerCount ?? 2),
				sessionSignerSlots: resolveReviewSessionSignerSlots({
					sessionSignerSlots: file.sessionSignerSlots,
					sessionSignerRoles: file.sessionSignerRoles ?? row.sessionSignerRoles,
					fallbackScheduledAt: scheduledAt,
				}),
				createdAt: now,
			}))
		)
	}

	/**
	 * Client or assigned ENP adds a new version of one document. Both sides see it live;
	 * the review file row (and the meeting/QuickSign links) always point at the newest
	 * version, so the signing provider only ever receives that one.
	 */
	async uploadFileVersion(
		ctx: QlegalSessionContext | null,
		input: UploadDocumentReviewFileVersion
	): Promise<DocumentReviewRequest> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const nextFileObjectId = input.fileObjectId.trim()
		// RON-150: refuse a CTC before any signing copies are prepared.
		const [ctcProbe] = await db
			.select({ ctcStage: documentReviewRequests.ctcStage })
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, input.id))
			.limit(1)
		if (ctcProbe) assertNotCtcSourceCopy(ctcProbe)
		const refreshedCopies = await this.prepareSigningCopiesForNewVersion(input, nextFileObjectId)
		const result = await db.transaction(async tx => {
			const [row] = await tx
				.select()
				.from(documentReviewRequests)
				.where(eq(documentReviewRequests.id, input.id))
				.limit(1)
				.for("update")
			if (!row)
				throw new ORPCError("NOT_FOUND", { message: `Review request ${input.id} not found` })

			const isClient = row.clientUserId === ctx.userId
			const isAssignedEnp = Boolean(row.enpUserId) && row.enpUserId === ctx.userId
			if (!isClient && !isAssignedEnp) {
				throw new ORPCError("FORBIDDEN", {
					message: "Only the client or the assigned ENP can upload a new version",
				})
			}
			assertNotCtcSourceCopy(row)
			// Versions open once the client has paid the quote (approved) and stay open through the session.
			if (row.status !== "approved") {
				throw new ORPCError("BAD_REQUEST", {
					message: "New versions can be uploaded after the client has paid the quote",
				})
			}

			const fileRows = await tx
				.select()
				.from(documentReviewRequestFiles)
				.where(and(eq(documentReviewRequestFiles.reviewRequestId, row.id), activeReviewFileSql()))
			const requestedKey = input.documentKey.trim()
			const target = fileRows.find(
				f => (f.documentKey ?? f.fileObjectId) === requestedKey || f.fileObjectId === requestedKey
			)
			if (!target) {
				throw new ORPCError("NOT_FOUND", { message: "That document is not part of this upload" })
			}
			const documentKey = target.documentKey ?? target.fileObjectId
			if (fileRows.some(f => f.fileObjectId === nextFileObjectId)) {
				throw new ORPCError("BAD_REQUEST", {
					message: "That file is already attached to this upload",
				})
			}
			const [reused] = await tx
				.select({ fileObjectId: documentReviewFileVersions.fileObjectId })
				.from(documentReviewFileVersions)
				.where(
					and(
						eq(documentReviewFileVersions.reviewRequestId, row.id),
						eq(documentReviewFileVersions.fileObjectId, nextFileObjectId)
					)
				)
				.limit(1)
			if (reused) {
				throw new ORPCError("BAD_REQUEST", {
					message: "That file was already uploaded as a version",
				})
			}

			const linkedAppointmentIds = await this.listLinkedAppointmentIds(tx, row)
			const linkedStatuses = linkedAppointmentIds.length
				? await tx
						.select({ status: appointments.status })
						.from(appointments)
						.where(inArray(appointments.id, linkedAppointmentIds))
				: []
			if (linkedStatuses.some(a => a.status === "ended" || a.status === "cancelled")) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"The session has finished or been cancelled, so the document can no longer be changed",
				})
			}
			// The signing provider already holds this file — the review copy or the notary's copy
			// of it in the meeting or QuickSign queue: a new version would never reach it.
			const signingCopies = await this.findSigningCopiesOfReviewFile(tx, {
				reviewFileObjectId: target.fileObjectId,
				appointmentIds: linkedAppointmentIds,
				quicksignProjectIds: [target.quicksignProjectId, row.activeQuicksignProjectId],
			})
			if (signingCopies.projects.some(project => project.atProvider)) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Signing has already started for this document, so it can no longer be changed",
				})
			}

			const signing = this.resolvePaidVersionSigning(target, input.signerStatuses)

			const otherIds = fileRows.filter(f => f !== target).map(f => f.fileObjectId)
			await this.assertClientUploadFiles(row.clientUserId, [...otherIds, nextFileObjectId], {
				skipTotalSizeLimit: (row.appointmentPurpose ?? "notarization") === "consultation",
				maxBytes: requestMaxBytesForLimitMb(normalizeDocumentUploadLimitMb(row.uploadLimitMb)),
			})

			const now = new Date()
			const nextVersion = (target.version ?? 1) + 1
			// QUA-298: label follows the newly uploaded file name (not the prior stem + `_vN`).
			const displayName = await this.resolveNewVersionDisplayName(
				input,
				nextFileObjectId,
				target.displayName,
				nextVersion
			)
			const baseName =
				displayName.replace(/\.[A-Za-z0-9]{1,5}$/, "").replace(/_v\d+$/i, "") || "Document"

			if (!target.documentKey) {
				// First re-upload: record the original as v1 so the history is complete.
				await tx.insert(documentReviewFileVersions).values({
					reviewRequestId: row.id,
					documentKey,
					version: 1,
					fileObjectId: target.fileObjectId,
					displayName: target.displayName,
					uploadedByUserId: row.clientUserId,
					uploadedByRole: "client",
					createdAt: target.createdAt,
				})
			}
			await tx.insert(documentReviewFileVersions).values({
				reviewRequestId: row.id,
				documentKey,
				version: nextVersion,
				fileObjectId: nextFileObjectId,
				displayName,
				uploadedByUserId: ctx.userId,
				uploadedByRole: isClient ? "client" : "enp",
				createdAt: now,
			})

			await tx
				.update(documentReviewRequestFiles)
				.set({
					fileObjectId: nextFileObjectId,
					displayName,
					documentKey,
					version: nextVersion,
					// QUA-266: statuses from the old version do not carry over.
					...(signing ? { clientSigningDetails: signing, signingStatusConfirmedAt: now } : {}),
				})
				.where(
					and(
						eq(documentReviewRequestFiles.reviewRequestId, row.id),
						eq(documentReviewRequestFiles.fileObjectId, target.fileObjectId)
					)
				)

			// Everything the signers see and the signing provider reads from must point at the
			// newest version. Meetings and the QuickSign queue usually hold the notary's own copy of
			// the review file (copied when the booking was approved), so each copy is swapped for a
			// fresh copy of the new version; a row that held the review file itself gets it directly.
			const replacementFor = (fileObjectId: string): string => {
				if (fileObjectId === target.fileObjectId) return nextFileObjectId
				const purpose = signingCopies.purposeByFileId.get(fileObjectId)
				const copy =
					purpose === "qs_original"
						? refreshedCopies?.qsOriginalFileObjectId
						: refreshedCopies?.meetingFileObjectId
				return copy ?? nextFileObjectId
			}
			for (const doc of signingCopies.appointmentDocuments) {
				await tx
					.update(appointmentDocuments)
					.set({
						fileObjectId: replacementFor(doc.fileObjectId),
						displayName,
					})
					.where(
						and(
							eq(appointmentDocuments.appointmentId, doc.appointmentId),
							eq(appointmentDocuments.fileObjectId, doc.fileObjectId)
						)
					)
			}
			for (const project of signingCopies.projects) {
				await tx
					.update(quicksignProjects)
					.set({
						documentFileObjectId: replacementFor(project.documentFileObjectId),
						updatedAt: now,
					})
					.where(eq(quicksignProjects.id, project.id))
			}

			// Keep reserved ENB shells pointed at the newest file id so session-end populate
			// updates the same Doc No instead of inserting a duplicate entry.
			const fileIdReplacements = new Map<string, string>()
			fileIdReplacements.set(target.fileObjectId, nextFileObjectId)
			for (const doc of signingCopies.appointmentDocuments) {
				const nextId = replacementFor(doc.fileObjectId)
				if (nextId !== doc.fileObjectId) fileIdReplacements.set(doc.fileObjectId, nextId)
			}
			for (const project of signingCopies.projects) {
				const nextId = replacementFor(project.documentFileObjectId)
				if (nextId !== project.documentFileObjectId) {
					fileIdReplacements.set(project.documentFileObjectId, nextId)
				}
			}
			if (linkedAppointmentIds.length > 0 && fileIdReplacements.size > 0) {
				const reservedActs = await tx
					.select()
					.from(registryActs)
					.where(inArray(registryActs.appointmentId, linkedAppointmentIds))
				for (const act of reservedActs) {
					if (act.completionStatus === "void") continue
					const markedFile = parseDocumentFileObjectId(act.description)
					if (!markedFile) continue
					const toFileId = fileIdReplacements.get(markedFile)
					if (!toFileId || toFileId === markedFile) continue
					const reason = act.incompleteReason?.trim() ?? ""
					const retitleIncompleteShell =
						act.completionStatus === "incomplete" &&
						(reason === AWAITING_NOTARIZATION_REASON || reason === MID_SESSION_INCOMPLETE_REASON)
					await tx
						.update(registryActs)
						.set({
							description: rewriteRegistryActFileMarker(act.description, markedFile, toFileId),
							...(retitleIncompleteShell ? { title: displayName } : {}),
							updatedAt: now,
						})
						.where(eq(registryActs.id, act.id))
				}
			}

			const [updated] = await tx
				.update(documentReviewRequests)
				.set({ updatedAt: now })
				.where(eq(documentReviewRequests.id, row.id))
				.returning()

			return {
				row,
				updated: updated ?? row,
				linkedAppointmentIds,
				uploaderIsClient: isClient,
				documentName: baseName,
				version: nextVersion,
			}
		})

		const { row, updated, linkedAppointmentIds, uploaderIsClient, documentName, version } = result
		const payload = { reviewRequestId: row.id, status: row.status }
		this.events.emitToUser(row.clientUserId, "document-review:updated", payload)
		if (row.enpUserId) {
			this.events.emitToUser(row.enpUserId, "document-review:updated", payload)
			this.notifySecretaryUsersForEnp(row.enpUserId, "document-review:updated", payload)
		}
		for (const appointmentId of linkedAppointmentIds) {
			this.events.emitToUser(row.clientUserId, "appointments:updated", { appointmentId })
			if (row.enpUserId) {
				this.events.emitToUser(row.enpUserId, "appointments:updated", { appointmentId })
			}
		}

		// Tell the other side in QChat, sent by the uploader; the bell derives its notice from this.
		const peerUserId = uploaderIsClient ? row.enpUserId : row.clientUserId
		if (peerUserId) {
			try {
				const conversation = await this.messages.openConversation(ctx.userId, peerUserId)
				await this.messages.sendMessage(ctx.userId, {
					conversationId: conversation.id,
					content: `${uploaderIsClient ? "Client" : "ENP"} uploaded a new version of ${documentName} - Version ${version}`,
				})
			} catch (error) {
				this.log.warn(
					`Version upload QChat message failed for review ${row.id}: ${error instanceof Error ? error.message : String(error)}`
				)
			}
		}

		return (await this.shapeMany([updated], { viewerUserId: ctx.userId }))[0]!
	}

	/**
	 * QUA-298: visible version label from the uploaded file's name (input or storage),
	 * falling back to the previous label only when neither is available.
	 */
	private async resolveNewVersionDisplayName(
		input: Pick<UploadDocumentReviewFileVersion, "displayName">,
		nextFileObjectId: string,
		previousDisplayName: string | null | undefined,
		nextVersion: number
	): Promise<string> {
		let storageName: string | null = null
		if (!input.displayName?.trim()) {
			const [uploadedFile] = await db
				.select({ s3Key: fileObjects.s3Key })
				.from(fileObjects)
				.where(eq(fileObjects.id, nextFileObjectId))
				.limit(1)
			storageName = uploadedFile?.s3Key ? fileNameFromS3Key(uploadedFile.s3Key) : null
		}
		return versionedReviewDisplayName(
			preferredUploadedReviewFileName({
				inputDisplayName: input.displayName,
				uploadedFileNameFromStorage: storageName,
				previousDisplayName,
			}),
			nextVersion
		)
	}

	/**
	 * Where a review document is used for signing: meeting documents and QuickSign projects
	 * that hold either the review file itself or the notary's copy of it.
	 *
	 * Copies are made by reusing the stored bytes, so a copy shares the review file's sha256;
	 * that is how they are found, limited to this review's own meetings and projects.
	 */
	private async findSigningCopiesOfReviewFile(
		executor: Pick<typeof db, "select">,
		args: {
			reviewFileObjectId: string
			appointmentIds: string[]
			quicksignProjectIds: (string | null | undefined)[]
		}
	): Promise<{
		appointmentDocuments: { appointmentId: string; fileObjectId: string }[]
		projects: { id: string; documentFileObjectId: string; atProvider: boolean }[]
		purposeByFileId: Map<string, string>
	}> {
		const [source] = await executor
			.select({ sha256: fileObjects.sha256 })
			.from(fileObjects)
			.where(eq(fileObjects.id, args.reviewFileObjectId))
			.limit(1)
		const sameBytes = source?.sha256
			? await executor
					.select({ id: fileObjects.id, purpose: fileObjects.purpose })
					.from(fileObjects)
					.where(and(eq(fileObjects.sha256, source.sha256), isNull(fileObjects.deletedAt)))
			: []
		const purposeByFileId = new Map<string, string>(sameBytes.map(f => [f.id, f.purpose]))
		const fileIds = [...new Set([args.reviewFileObjectId, ...purposeByFileId.keys()])]

		const appointmentDocs = args.appointmentIds.length
			? await executor
					.select({
						appointmentId: appointmentDocuments.appointmentId,
						fileObjectId: appointmentDocuments.fileObjectId,
					})
					.from(appointmentDocuments)
					.where(
						and(
							inArray(appointmentDocuments.appointmentId, args.appointmentIds),
							inArray(appointmentDocuments.fileObjectId, fileIds)
						)
					)
			: []

		const projectIds = args.quicksignProjectIds.filter((id): id is string => Boolean(id))
		const scope = [
			...(args.appointmentIds.length
				? [inArray(quicksignProjects.appointmentId, args.appointmentIds)]
				: []),
			...(projectIds.length ? [inArray(quicksignProjects.id, projectIds)] : []),
		]
		const projectRows = scope.length
			? await executor
					.select({
						id: quicksignProjects.id,
						documentFileObjectId: quicksignProjects.documentFileObjectId,
						doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
					})
					.from(quicksignProjects)
					.where(and(inArray(quicksignProjects.documentFileObjectId, fileIds), or(...scope)))
			: []

		return {
			appointmentDocuments: appointmentDocs,
			projects: projectRows.map(project => ({
				id: project.id,
				documentFileObjectId: project.documentFileObjectId,
				atProvider: Boolean(project.doconchainProjectUuid),
			})),
			purposeByFileId,
		}
	}

	/**
	 * Copy a new version into the notary's own space before it replaces their copies, the same
	 * way the originals were copied at approval: one meeting copy, one QuickSign-queue copy,
	 * each only when something will use it.
	 *
	 * Runs before the version transaction because it touches storage. A copy that ends up
	 * unused (the transaction refuses the upload) is an orphan file, nothing worse.
	 */
	private async prepareSigningCopiesForNewVersion(
		input: UploadDocumentReviewFileVersion,
		nextFileObjectId: string
	): Promise<{ meetingFileObjectId?: string; qsOriginalFileObjectId?: string } | null> {
		const [row] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, input.id))
			.limit(1)
		if (!row?.enpUserId || row.status !== "approved") return null

		const fileRows = await db
			.select()
			.from(documentReviewRequestFiles)
			.where(and(eq(documentReviewRequestFiles.reviewRequestId, row.id), activeReviewFileSql()))
		const requestedKey = input.documentKey.trim()
		const target = fileRows.find(
			f => (f.documentKey ?? f.fileObjectId) === requestedKey || f.fileObjectId === requestedKey
		)
		if (!target) return null
		// QUA-266: validate the signer answers before any signing copy is written.
		this.resolvePaidVersionSigning(target, input.signerStatuses)

		const copies = await this.findSigningCopiesOfReviewFile(db, {
			reviewFileObjectId: target.fileObjectId,
			appointmentIds: await this.listLinkedAppointmentIds(db, row),
			quicksignProjectIds: [target.quicksignProjectId, row.activeQuicksignProjectId],
		})
		const usedPurposes = new Set(
			[
				...copies.appointmentDocuments.map(d => d.fileObjectId),
				...copies.projects.map(p => p.documentFileObjectId),
			]
				.filter(id => id !== target.fileObjectId)
				.map(id => copies.purposeByFileId.get(id))
		)
		if (usedPurposes.size === 0) return null

		const enpUserId = row.enpUserId
		const subOrgId = await this.resolveEnpSubOrgId(enpUserId)
		// QUA-298: meeting/QS copies use the same new-file label as the review row.
		const displayName = await this.resolveNewVersionDisplayName(
			input,
			nextFileObjectId,
			target.displayName,
			(target.version ?? 1) + 1
		)

		const result: { meetingFileObjectId?: string; qsOriginalFileObjectId?: string } = {}
		if ([...usedPurposes].some(purpose => purpose !== "qs_original")) {
			result.meetingFileObjectId = (
				await this.files.copyReviewAttachmentToMeetingDocument({
					sourceFileId: nextFileObjectId,
					enpUserId,
					subOrgId,
					displayName,
				})
			).fileObjectId
		}
		if (usedPurposes.has("qs_original")) {
			result.qsOriginalFileObjectId = (
				await this.files.copyReviewAttachmentToQsOriginal({
					sourceFileId: nextFileObjectId,
					enpUserId,
					subOrgId,
					displayName,
				})
			).fileObjectId
		}
		return result
	}

	/** The quote shell, the approved meeting, and any split-REN child meetings of this review. */
	private async listLinkedAppointmentIds(
		executor: Pick<typeof db, "select">,
		row: typeof documentReviewRequests.$inferSelect
	): Promise<string[]> {
		const ids = new Set<string>()
		if (row.quoteAppointmentId) ids.add(row.quoteAppointmentId)
		if (row.approvedAppointmentId) {
			ids.add(row.approvedAppointmentId)
			const children = await executor
				.select({ id: appointments.id })
				.from(appointments)
				.where(eq(appointments.parentAppointmentId, row.approvedAppointmentId))
			for (const child of children) ids.add(child.id)
		}
		return [...ids]
	}

	private async assertEnpCanRespondToReview(
		ctx: QlegalSessionContext,
		reviewId: string,
		opts?: { allowedStatuses?: Array<"pending" | "quote_sent"> }
	): Promise<typeof documentReviewRequests.$inferSelect> {
		const allowedStatuses = opts?.allowedStatuses ?? ["pending"]
		const [row] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, reviewId))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Review request ${reviewId} not found` })
		if (!row.enpUserId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the assigned ENP can approve this request",
			})
		}
		const isAssignedEnp = row.enpUserId === ctx.userId
		const isSecretaryForEnp = isAssignedEnp
			? false
			: await secretaryCanActForEnp(ctx.userId, row.enpUserId)
		if (!isAssignedEnp && !isSecretaryForEnp) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the assigned ENP can approve this request",
			})
		}
		if (!allowedStatuses.includes(row.status as "pending" | "quote_sent")) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					allowedStatuses.includes("quote_sent") && allowedStatuses.includes("pending")
						? "Only pending or quote-sent requests can receive a quote"
						: "Only pending requests can be approved",
			})
		}

		const enpUserId = row.enpUserId
		const enpKyc = await assertProfileKycVerified(enpUserId, "enp")
		if (!enpKyc.ok) throw new ORPCError("FORBIDDEN", { message: enpKyc.detail })
		const enpGovId = await assertGovernmentIdAllowsNotarialActs(enpUserId)
		if (!enpGovId.ok) throw new ORPCError("FORBIDDEN", { message: enpGovId.detail })
		const isConsultation = (row.appointmentPurpose ?? "notarization") === "consultation"
		if (!isConsultation) {
			const enpCommission = await assertEnpCommissionAllowsNotarialActs(enpUserId)
			if (!enpCommission.ok) throw new ORPCError("FORBIDDEN", { message: enpCommission.detail })
		}

		return row
	}

	/**
	 * QUA-266: a replaced document needs Pre-signed or Unsigned for every stored signer.
	 * Returns the new signing details, or null when the file has no stored signers.
	 */
	private resolveReplacementSigning(
		target: {
			clientSigningDetails: unknown
			notarizationType?: string | null
		},
		statuses: ReplacementSignerStatus[] | undefined
	): DocumentSigningDetails | null {
		const result = applyReplacementSignerStatuses(
			(target.clientSigningDetails as DocumentSigningDetails | null) ?? null,
			statuses ?? [],
			{
				requireUnsigned: notarialActRequiresUnsigned(target.notarizationType),
			}
		)
		if (!result.ok) throw new ORPCError("BAD_REQUEST", { message: result.message })
		return result.details
	}

	/**
	 * QUA-266: a new version after payment. The paid quote fixed who signs in the session,
	 * so the confirmed statuses must keep the quoted signing mode.
	 */
	private resolvePaidVersionSigning(
		target: Parameters<DocumentReviewRequestsService["resolveReplacementSigning"]>[0] & {
			signingMode: "live" | "pre_signed"
			clientSigningMode: "live" | "pre_signed" | null
		},
		statuses: ReplacementSignerStatus[] | undefined
	): DocumentSigningDetails | null {
		const signing = this.resolveReplacementSigning(target, statuses)
		if (signing && signing.mode !== (target.clientSigningMode ?? target.signingMode)) {
			throw new ORPCError("BAD_REQUEST", {
				message: REPLACEMENT_CHANGES_SESSION_SIGNERS,
				data: { code: REPLACEMENT_CHANGES_SESSION_SIGNERS_CODE },
			})
		}
		return signing
	}

	private async loadOrderedReviewFiles(reviewId: string) {
		return db
			.select({
				fileObjectId: documentReviewRequestFiles.fileObjectId,
				displayName: documentReviewRequestFiles.displayName,
				documentType: documentReviewRequestFiles.documentType,
				phDocumentType: documentReviewRequestFiles.phDocumentType,
				documentTypeOther: documentReviewRequestFiles.documentTypeOther,
				clientDocumentType: documentReviewRequestFiles.clientDocumentType,
				purposeOfNotarization: documentReviewRequestFiles.purposeOfNotarization,
				sortOrder: documentReviewRequestFiles.sortOrder,
				notarizationType: documentReviewRequestFiles.notarizationType,
				feePhp: documentReviewRequestFiles.feePhp,
				feeRemarks: documentReviewRequestFiles.feeRemarks,
				edstCount: documentReviewRequestFiles.edstCount,
				edstAmountCentavos: documentReviewRequestFiles.edstAmountCentavos,
				edstAtcCode: documentReviewRequestFiles.edstAtcCode,
				edstTransactionNo: documentReviewRequestFiles.edstTransactionNo,
				edstPaidAt: documentReviewRequestFiles.edstPaidAt,
				edstEntryNumber: documentReviewRequestFiles.edstEntryNumber,
				signingMode: documentReviewRequestFiles.signingMode,
				clientSigningMode: documentReviewRequestFiles.clientSigningMode,
				clientSigningDetails: documentReviewRequestFiles.clientSigningDetails,
				documentTypeConfirmedAt: documentReviewRequestFiles.documentTypeConfirmedAt,
				signingStatusConfirmedAt: documentReviewRequestFiles.signingStatusConfirmedAt,
				expectedSessionSignerCount: documentReviewRequestFiles.expectedSessionSignerCount,
				sessionSignerRoles: documentReviewRequestFiles.sessionSignerRoles,
				sessionSignerSlots: documentReviewRequestFiles.sessionSignerSlots,
				enpDocumentTypeId: documentReviewRequestFiles.enpDocumentTypeId,
				quicksignProjectId: documentReviewRequestFiles.quicksignProjectId,
			})
			.from(documentReviewRequestFiles)
			.where(and(eq(documentReviewRequestFiles.reviewRequestId, reviewId), activeReviewFileSql()))
			.orderBy(asc(documentReviewRequestFiles.sortOrder), asc(documentReviewRequestFiles.createdAt))
	}

	/** File fees win; consultation-only quotes fall back to `quoteFeePhp`. */
	/** Issue the e-Snapped e-invoice for a review quote shell; provider failures are retried by cron. */
	private async issueQuoteEinvoiceSafe(appointmentId: string): Promise<void> {
		if (!this.quoteEinvoice.isEnabled()) return
		try {
			await this.quoteEinvoice.issueForAppointment(appointmentId)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.error(
				`e-Snapped review quote e-invoice failed for appointment ${appointmentId}: ${msg}`
			)
		}
	}

	/** Issue a platform PayMongo payment link for a review quote shell. */
	private async issueQuotePaymongoSafe(appointmentId: string): Promise<void> {
		if (!this.quotePaymongo.isEnabled()) {
			this.log.warn(`PayMongo not configured; skipped quote payment for ${appointmentId}`)
			return
		}
		try {
			await this.quotePaymongo.issueForAppointment(appointmentId)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.error(
				`PayMongo review quote payment failed for appointment ${appointmentId}: ${msg}`
			)
		}
	}

	private resolveReviewQuoteFeeTotalPhp(
		row: Pick<DocumentReviewRequestRow, "quoteFeePhp">,
		fileLinks: { feePhp: number | null }[]
	): number {
		const fromFiles = fileLinks.reduce(
			(sum, f) => sum + (typeof f.feePhp === "number" && f.feePhp > 0 ? Math.floor(f.feePhp) : 0),
			0
		)
		if (fromFiles > 0) return fromFiles
		return typeof row.quoteFeePhp === "number" && row.quoteFeePhp > 0
			? Math.floor(row.quoteFeePhp)
			: 0
	}

	/** Prefer per-file instrument title; fall back to the review request title. */
	private resolveReviewFileDocumentType(
		file: { documentType?: string | null; displayName?: string | null },
		reviewTitle: string
	): string {
		return resolveInstrumentDocumentType({
			documentType: file.documentType,
			reviewRequestTitle: reviewTitle,
			fallbackTitle: file.displayName,
		})
	}

	private async loadClientSignerInfo(clientUserId: string) {
		const [client] = await db
			.select({
				email: users.email,
				firstName: clientProfiles.firstName,
				lastName: clientProfiles.lastName,
				userName: users.name,
			})
			.from(users)
			.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
			.where(eq(users.id, clientUserId))
			.limit(1)
		if (!client?.email) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Client account email is required for QuickSign",
			})
		}
		let firstName = client.firstName?.trim() ?? ""
		let lastName = client.lastName?.trim() ?? ""
		if (!firstName && !lastName && client.userName) {
			const split = splitDisplayName(client.userName)
			firstName = split.firstName
			lastName = split.lastName
		}
		return {
			email: client.email.trim(),
			firstName: firstName || "Client",
			lastName: lastName || ".",
		}
	}

	private buildQuicksignQueueMeta(
		reviewId: string,
		fileLinks: { quicksignProjectId: string | null; sortOrder?: number }[],
		activeQuicksignProjectId: string | null | undefined
	): DocumentReviewQuicksignQueue {
		const ordered = [...fileLinks].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
		const totalDocuments = ordered.length
		const currentIndex = this.resolveActiveQuicksignFileIndex(ordered, activeQuicksignProjectId)
		const completedCount = Math.max(0, currentIndex - 1)
		return {
			reviewRequestId: reviewId,
			totalDocuments,
			currentIndex,
			completedCount,
			hasMore: currentIndex < totalDocuments,
		}
	}

	private resolveActiveQuicksignFileIndex(
		orderedLinks: { quicksignProjectId: string | null }[],
		activeQuicksignProjectId: string | null | undefined
	): number {
		if (activeQuicksignProjectId?.trim()) {
			const idx = orderedLinks.findIndex(
				link => link.quicksignProjectId === activeQuicksignProjectId
			)
			if (idx >= 0) return idx + 1
		}
		const firstWithoutProject = orderedLinks.findIndex(link => !link.quicksignProjectId)
		if (firstWithoutProject >= 0) return firstWithoutProject + 1
		return Math.max(1, orderedLinks.length)
	}

	private async buildQuicksignBootstrapForExistingReviewFile(
		ctx: QlegalSessionContext,
		args: {
			review: typeof documentReviewRequests.$inferSelect
			fileLink: {
				fileObjectId: string
				displayName: string | null
				quicksignProjectId: string | null
			}
			projectId: string
			notarizationType: ApproveDocumentReviewRequest["notarizationType"]
			fileIndex: number
			totalDocuments: number
		}
	): Promise<ApproveDocumentReviewQuicksignBootstrap> {
		const project = await this.quicksign.getOne(ctx, args.projectId)
		const clientSigner = await this.loadClientSignerInfo(args.review.clientUserId)
		const documentTitle =
			args.fileLink.displayName?.trim() ||
			(args.totalDocuments > 1
				? `${args.review.title} (${args.fileIndex}/${args.totalDocuments})`
				: args.review.title)
		const fileLinks = await this.loadOrderedReviewFiles(args.review.id)

		return {
			quicksignProjectId: args.projectId,
			documentFileId: project.documentFileId,
			documentTitle,
			queue: this.buildQuicksignQueueMeta(args.review.id, fileLinks, args.projectId),
			clientEmail: clientSigner.email,
			clientFirstName: clientSigner.firstName,
			clientLastName: clientSigner.lastName,
			notarizationType: args.notarizationType,
			signingMode: project.signingMode,
		}
	}

	private async buildEnpSessionContext(enpUserId: string): Promise<QlegalSessionContext> {
		const subOrgId = await this.resolveEnpSubOrgId(enpUserId)
		return {
			userId: enpUserId,
			sessionId: "document-review-quote-accept",
			role: "enp",
			subOrgIds: [subOrgId],
			complianceAuditAccess: false,
			activeContext: "personal" as const,
			activeSubOrgId: null,
			availableContexts: { personal: true, firm: null },
		}
	}

	private async resolveEnpSubOrgId(enpUserId: string): Promise<string> {
		const [enp] = await db
			.select({ subOrgId: enpProfiles.subOrgId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)
		if (!enp?.subOrgId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "ENP sub-organization is required for QuickSign",
			})
		}
		return enp.subOrgId
	}

	private async bootstrapRenMeetingQuicksignProjects(
		ctx: QlegalSessionContext,
		row: DocumentReviewRequestRow,
		meetingFileLinks: {
			reviewSourceFileId: string
			fileObjectId: string
			displayName: string | null
			notarizationType?: ApproveDocumentReviewRequest["notarizationType"] | null
			signingMode?: "live" | "pre_signed" | null
		}[],
		defaultNotarizationType: ApproveDocumentReviewRequest["notarizationType"],
		appointmentId?: string | null
	): Promise<string | null> {
		if ((row.appointmentPurpose ?? "notarization") === "consultation") return null

		let firstProjectId: string | null = null
		for (const link of meetingFileLinks) {
			const notarizationType = link.notarizationType ?? defaultNotarizationType
			const signingMode = resolveQuicksignSigningModeFromReview(
				link.signingMode ?? row.signingMode,
				notarizationType
			)

			const documentTitle = link.displayName?.trim() || row.title
			const { projectId } = await this.quicksign.bootstrapMeetingDocumentProject(ctx, {
				meetingFileObjectId: link.fileObjectId,
				title: documentTitle,
				notarizationType,
				sessionMode: row.sessionMode,
				signingMode,
				appointmentId: appointmentId ?? undefined,
			})

			if (!firstProjectId) firstProjectId = projectId

			await db
				.update(documentReviewRequestFiles)
				.set({ quicksignProjectId: projectId })
				.where(
					and(
						eq(documentReviewRequestFiles.reviewRequestId, row.id),
						eq(documentReviewRequestFiles.fileObjectId, link.reviewSourceFileId)
					)
				)
		}

		return firstProjectId
	}

	private async bootstrapRenMeetingQuicksignForAppointment(
		ctx: QlegalSessionContext,
		row: DocumentReviewRequestRow,
		appointmentId: string,
		defaultNotarizationType: ApproveDocumentReviewRequest["notarizationType"]
	): Promise<string | null> {
		if ((row.appointmentPurpose ?? "notarization") === "consultation") return null

		const reviewFiles = await this.loadOrderedReviewFiles(row.id)
		const apptDocs = await db
			.select({
				fileObjectId: appointmentDocuments.fileObjectId,
				displayName: appointmentDocuments.displayName,
				documentType: appointmentDocuments.documentType,
			})
			.from(appointmentDocuments)
			.where(eq(appointmentDocuments.appointmentId, appointmentId))
			.orderBy(asc(appointmentDocuments.createdAt))

		// Never pair by list index alone: shell rows often share the same createdAt, and
		// sortOrder can diverge from insert order — that swaps pre_signed/live onto the
		// wrong PDF. Match copies by sha256 (then displayName) instead.
		const shaIds = [
			...new Set([
				...reviewFiles.map(file => file.fileObjectId),
				...apptDocs.map(doc => doc.fileObjectId),
			]),
		]
		const shaRows =
			shaIds.length > 0
				? await db
						.select({ id: fileObjects.id, sha256: fileObjects.sha256 })
						.from(fileObjects)
						.where(inArray(fileObjects.id, shaIds))
				: []
		const shaByFileId = new Map(shaRows.map(file => [file.id, file.sha256]))
		const paired = pairReviewFilesWithAppointmentDocuments({
			reviewFiles,
			appointmentDocs: apptDocs,
			shaByFileId,
		})

		const meetingFileLinks = paired.map(({ review: reviewFile, appointmentDoc: apptDoc }) => ({
			reviewSourceFileId: reviewFile.fileObjectId,
			fileObjectId: apptDoc?.fileObjectId ?? reviewFile.fileObjectId,
			displayName: apptDoc?.displayName ?? reviewFile.displayName,
			notarizationType: (reviewFile.notarizationType ??
				apptDoc?.documentType ??
				defaultNotarizationType) as ApproveDocumentReviewRequest["notarizationType"],
			signingMode: reviewFile.signingMode ?? row.signingMode,
		}))

		return this.bootstrapRenMeetingQuicksignProjects(
			ctx,
			row,
			meetingFileLinks,
			defaultNotarizationType,
			appointmentId
		)
	}

	private async bootstrapQuicksignForReviewFile(
		ctx: QlegalSessionContext,
		args: {
			review: typeof documentReviewRequests.$inferSelect
			fileLink: {
				fileObjectId: string
				displayName: string | null
				signingMode?: "live" | "pre_signed" | null
			}
			notarizationType: ApproveDocumentReviewRequest["notarizationType"]
			fileIndex: number
			totalDocuments: number
			setAsActive?: boolean
		}
	): Promise<ApproveDocumentReviewQuicksignBootstrap> {
		const subOrgId = await this.resolveEnpSubOrgId(ctx.userId)
		const documentTitle =
			args.fileLink.displayName?.trim() ||
			(args.totalDocuments > 1
				? `${args.review.title} (${args.fileIndex}/${args.totalDocuments})`
				: args.review.title)

		const { fileObjectId: qsFileId } = await this.files.copyReviewAttachmentToQsOriginal({
			sourceFileId: args.fileLink.fileObjectId,
			enpUserId: ctx.userId,
			subOrgId,
			displayName: documentTitle,
		})
		const clientSigner = await this.loadClientSignerInfo(args.review.clientUserId)
		const signingMode = resolveQuicksignSigningModeFromReview(
			args.fileLink.signingMode ?? args.review.signingMode,
			args.notarizationType
		)
		// "I'm not a signer": the uploader (party 0) is only the requester, so do not seed them.
		const [signingRow] = await db
			.select({ details: documentReviewRequestFiles.clientSigningDetails })
			.from(documentReviewRequestFiles)
			.where(
				and(
					eq(documentReviewRequestFiles.reviewRequestId, args.review.id),
					eq(documentReviewRequestFiles.fileObjectId, args.fileLink.fileObjectId)
				)
			)
			.limit(1)
		const requesterOnly = signingRow?.details?.parties?.[0]?.requesterOnly === true

		const project = await this.quicksign.create(
			ctx,
			{
				title: documentTitle,
				description: `QuickSign · ${args.notarizationType}`,
				documentFileId: qsFileId,
				...(signingMode === "pre_signed" || requesterOnly ? {} : { signer: clientSigner }),
				signingMode,
			},
			{ sessionMode: "in_person", deferDoconchainProject: true }
		)

		const now = new Date()
		await db
			.update(documentReviewRequestFiles)
			.set({ quicksignProjectId: project.id })
			.where(
				and(
					eq(documentReviewRequestFiles.reviewRequestId, args.review.id),
					eq(documentReviewRequestFiles.fileObjectId, args.fileLink.fileObjectId)
				)
			)

		const setAsActive = args.setAsActive !== false
		if (setAsActive) {
			await db
				.update(documentReviewRequests)
				.set({ activeQuicksignProjectId: project.id, updatedAt: now })
				.where(eq(documentReviewRequests.id, args.review.id))
		}

		const fileLinks = await this.loadOrderedReviewFiles(args.review.id)
		const activeProjectId = setAsActive ? project.id : args.review.activeQuicksignProjectId

		return {
			quicksignProjectId: project.id,
			documentFileId: qsFileId,
			documentTitle,
			queue: this.buildQuicksignQueueMeta(args.review.id, fileLinks, activeProjectId),
			clientEmail: clientSigner.email,
			clientFirstName: clientSigner.firstName,
			clientLastName: clientSigner.lastName,
			notarizationType: args.notarizationType,
			signingMode: project.signingMode,
		}
	}

	private async assertActiveQuicksignDocComplete(
		ctx: QlegalSessionContext,
		fileLinks: { quicksignProjectId: string | null; sortOrder?: number }[],
		activeQuicksignProjectId: string | null | undefined
	): Promise<void> {
		const ordered = [...fileLinks].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
		const activeIndex = this.resolveActiveQuicksignFileIndex(ordered, activeQuicksignProjectId)
		const currentLink = ordered[activeIndex - 1]
		if (!currentLink?.quicksignProjectId) return

		const project = await this.quicksign.getOne(ctx, currentLink.quicksignProjectId)
		if (!project.signingComplete && project.status !== "completed") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Finish signing the current document before starting the next one",
			})
		}
	}

	private async buildQuicksignQueueForReview(
		row: typeof documentReviewRequests.$inferSelect,
		fileLinks: { quicksignProjectId: string | null; sortOrder: number }[]
	): Promise<DocumentReviewQuicksignQueue | null> {
		if (row.approvedPath !== "quicksign" || row.status !== "approved") return null
		if (!fileLinks.length) return null

		const activeProjectId = await this.reconcileActiveQuicksignProjectId(
			row.id,
			row.activeQuicksignProjectId,
			fileLinks
		)
		return this.buildQuicksignQueueMeta(row.id, fileLinks, activeProjectId)
	}

	/** Pull the active document back when it was advanced ahead of signing progress. */
	private async reconcileActiveQuicksignProjectId(
		reviewId: string,
		activeQuicksignProjectId: string | null | undefined,
		fileLinks: { quicksignProjectId: string | null; sortOrder: number }[]
	): Promise<string | null> {
		const ordered = [...fileLinks].sort((a, b) => a.sortOrder - b.sortOrder)
		const projectIds = ordered
			.map(link => link.quicksignProjectId?.trim())
			.filter((id): id is string => Boolean(id))
		if (!projectIds.length) return activeQuicksignProjectId ?? null

		const rows = await db
			.select({ id: quicksignProjects.id, status: quicksignProjects.status })
			.from(quicksignProjects)
			.where(inArray(quicksignProjects.id, projectIds))

		const statusById = new Map(rows.map(row => [row.id, row.status]))
		let firstIncompleteProjectId: string | null = null
		for (const link of ordered) {
			const projectId = link.quicksignProjectId?.trim()
			if (!projectId) break
			if (statusById.get(projectId) !== "completed") {
				firstIncompleteProjectId = projectId
				break
			}
		}

		if (!firstIncompleteProjectId) {
			return activeQuicksignProjectId ?? projectIds[projectIds.length - 1] ?? null
		}

		const activeIndex = this.resolveActiveQuicksignFileIndex(ordered, activeQuicksignProjectId)
		const expectedIndex = this.resolveActiveQuicksignFileIndex(ordered, firstIncompleteProjectId)
		if (activeIndex <= expectedIndex) {
			return activeQuicksignProjectId ?? firstIncompleteProjectId
		}

		await db
			.update(documentReviewRequests)
			.set({ activeQuicksignProjectId: firstIncompleteProjectId, updatedAt: new Date() })
			.where(eq(documentReviewRequests.id, reviewId))

		return firstIncompleteProjectId
	}

	private async userIsCertifiedEnp(userId: string): Promise<boolean> {
		const [enp] = await db
			.select({ certificateStatus: enpProfiles.certificateStatus })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		return enp?.certificateStatus === "certified"
	}

	private async enpAlreadyApprovedReview(
		reviewRequestId: string,
		enpUserId: string
	): Promise<boolean> {
		const [row] = await db
			.select({ clientDeniedAt: documentReviewEnpApprovals.clientDeniedAt })
			.from(documentReviewEnpApprovals)
			.where(
				and(
					eq(documentReviewEnpApprovals.reviewRequestId, reviewRequestId),
					eq(documentReviewEnpApprovals.enpUserId, enpUserId)
				)
			)
			.limit(1)
		const now = new Date()
		const block = classifyEnpApproval(row ?? null, now)
		if (block.kind === "cooldown") {
			throw new ORPCError("FORBIDDEN", {
				message: denialCooldownMessage(block.reclaimAvailableAt, now),
			})
		}
		return block.kind === "permanent"
	}

	/** A cooled-down client denial is cleared when that ENP approves the upload again. */
	private async clearExpiredEnpDenial(reviewRequestId: string, enpUserId: string): Promise<void> {
		await db
			.update(documentReviewEnpApprovals)
			.set({ clientDeniedAt: null, approvedAt: new Date() })
			.where(
				and(
					eq(documentReviewEnpApprovals.reviewRequestId, reviewRequestId),
					eq(documentReviewEnpApprovals.enpUserId, enpUserId),
					isNotNull(documentReviewEnpApprovals.clientDeniedAt)
				)
			)
	}

	/**
	 * Anti-spam: an ENP may hold up to N exclusive open-pool engagements at a time.
	 * Counts pending / quote_sent, plus approved work that is not finished.
	 */
	private async countActiveExclusiveUploads(enpUserId: string): Promise<number> {
		const rows = await db
			.select()
			.from(documentReviewRequests)
			.where(
				and(
					eq(documentReviewRequests.enpUserId, enpUserId),
					inArray(documentReviewRequests.status, [
						"pending",
						"quote_sent",
						"awaiting_enp_approval",
						"approved",
					])
				)
			)
		if (rows.length === 0) return 0

		const preApprovalCount = rows.filter(
			row =>
				row.status === "pending" ||
				row.status === "quote_sent" ||
				row.status === "awaiting_enp_approval"
		).length

		const approvedRows = rows.filter(row => row.status === "approved")
		if (approvedRows.length === 0) return preApprovalCount

		const fileRows = await db
			.select({
				reviewRequestId: documentReviewRequestFiles.reviewRequestId,
				quicksignProjectId: documentReviewRequestFiles.quicksignProjectId,
				sortOrder: documentReviewRequestFiles.sortOrder,
				notarizationType: documentReviewRequestFiles.notarizationType,
			})
			.from(documentReviewRequestFiles)
			.where(
				and(
					inArray(
						documentReviewRequestFiles.reviewRequestId,
						approvedRows.map(row => row.id)
					),
					activeReviewFileSql()
				)
			)
		const rawFilesByRequest = new Map<
			string,
			{ quicksignProjectId: string | null; sortOrder: number; notarizationType: string | null }[]
		>()
		for (const file of fileRows) {
			const list = rawFilesByRequest.get(file.reviewRequestId) ?? []
			list.push({
				quicksignProjectId: file.quicksignProjectId ?? null,
				sortOrder: file.sortOrder ?? 0,
				notarizationType: file.notarizationType ?? null,
			})
			rawFilesByRequest.set(file.reviewRequestId, list)
		}
		const completeById = await this.resolveNotarizationCompleteByReviewId(
			approvedRows,
			rawFilesByRequest
		)
		const activeApprovedCount = approvedRows.filter(
			row => !(completeById.get(row.id) ?? false)
		).length
		return preApprovalCount + activeApprovedCount
	}

	private async enpAtExclusiveUploadLimit(enpUserId: string): Promise<boolean> {
		const activeCount = await this.countActiveExclusiveUploads(enpUserId)
		return activeCount >= DOCUMENT_REVIEW_ENP_MAX_ACTIVE_EXCLUSIVE_UPLOADS
	}

	private async loadAlreadyApprovedReviewIds(
		enpUserId: string,
		reviewIds?: string[]
	): Promise<{
		blockedIds: Set<string>
		permanentIds: Set<string>
		reclaimAvailableAtById: Map<string, string>
		declinedIds: Set<string>
		declineReasonById: Map<string, string>
	}> {
		const empty = {
			blockedIds: new Set<string>(),
			permanentIds: new Set<string>(),
			reclaimAvailableAtById: new Map<string, string>(),
			declinedIds: new Set<string>(),
			declineReasonById: new Map<string, string>(),
		}
		const conditions = [eq(documentReviewEnpApprovals.enpUserId, enpUserId)]
		if (reviewIds && reviewIds.length > 0) {
			conditions.push(inArray(documentReviewEnpApprovals.reviewRequestId, reviewIds))
		} else if (reviewIds && reviewIds.length === 0) {
			return empty
		}
		const rows = await db
			.select({
				reviewRequestId: documentReviewEnpApprovals.reviewRequestId,
				clientDeniedAt: documentReviewEnpApprovals.clientDeniedAt,
				enpDeclinedAt: documentReviewEnpApprovals.enpDeclinedAt,
				enpDeclineReason: documentReviewEnpApprovals.enpDeclineReason,
			})
			.from(documentReviewEnpApprovals)
			.where(and(...conditions))
		const now = new Date()
		for (const row of rows) {
			if (row.enpDeclinedAt) {
				empty.declinedIds.add(row.reviewRequestId)
				const reason = row.enpDeclineReason?.trim()
				if (reason) empty.declineReasonById.set(row.reviewRequestId, reason)
			}
			const block = classifyEnpApproval(row, now)
			if (block.kind === "permanent") {
				empty.blockedIds.add(row.reviewRequestId)
				empty.permanentIds.add(row.reviewRequestId)
			} else if (block.kind === "cooldown") {
				empty.blockedIds.add(row.reviewRequestId)
				empty.reclaimAvailableAtById.set(
					row.reviewRequestId,
					block.reclaimAvailableAt.toISOString()
				)
			}
		}
		return empty
	}

	private async recordEnpApproval(reviewRequestId: string, enpUserId: string): Promise<void> {
		await db
			.insert(documentReviewEnpApprovals)
			.values({
				reviewRequestId,
				enpUserId,
				approvedAt: new Date(),
			})
			.onConflictDoNothing({
				target: [documentReviewEnpApprovals.reviewRequestId, documentReviewEnpApprovals.enpUserId],
			})
	}

	/** Persist Declined history for an ENP who releases a claimed open-pool upload. */
	private async recordEnpDecline(
		reviewRequestId: string,
		enpUserId: string,
		reason: string
	): Promise<void> {
		const now = new Date()
		const trimmed = reason.trim()
		await db
			.insert(documentReviewEnpApprovals)
			.values({
				reviewRequestId,
				enpUserId,
				approvedAt: now,
				enpDeclinedAt: now,
				enpDeclineReason: trimmed || null,
			})
			.onConflictDoUpdate({
				target: [documentReviewEnpApprovals.reviewRequestId, documentReviewEnpApprovals.enpUserId],
				set: {
					enpDeclinedAt: now,
					enpDeclineReason: trimmed || null,
				},
			})
	}

	/**
	 * ENP-initiated reviews close in place. A booking created for one ENP is
	 * closed and kept out of the open pool. Only a true open-pool upload is released.
	 */
	private async closeOrPoolUpload(
		row: typeof documentReviewRequests.$inferSelect,
		opts: {
			previousEnpUserId: string | null
			clientNotice: string | null
			enpInitiated: {
				status: "rejected" | "declined" | "cancelled"
				declineReason?: string
				rejectionReason?: string
			}
		}
	): Promise<{
		kind: "enp_closed" | "direct_cancelled" | "pooled" | "cancelled_pool"
		row: typeof documentReviewRequests.$inferSelect
	}> {
		if (row.initiatedBy === "enp") {
			const closed = await this.closeEnpInitiatedReview(row, opts.enpInitiated)
			return { kind: "enp_closed", row: closed }
		}
		if (row.directEnpUserId) {
			const closed = await this.cancelDirectEnpBooking(row, {
				status: opts.enpInitiated.status,
				clientNotice: opts.clientNotice,
				declineReason: opts.enpInitiated.declineReason,
				rejectionReason: opts.enpInitiated.rejectionReason,
			})
			return { kind: "direct_cancelled", row: closed }
		}
		const released = await this.releaseUploadToOpenPool(row, {
			previousEnpUserId: opts.previousEnpUserId,
			clientNotice: opts.clientNotice,
			enpDeclineReason:
				opts.enpInitiated.status === "rejected"
					? (opts.enpInitiated.rejectionReason ?? opts.clientNotice)
					: null,
		})
		// Decline/expiry may cancel instead of recirculating — do not treat as re-pooled.
		if (released.status === "cancelled") {
			return { kind: "cancelled_pool", row: released }
		}
		return { kind: "pooled", row: released }
	}

	/**
	 * Direct bookings never re-enter the open pool. `directEnpUserId` and `enpUserId`
	 * stay set so the upload cannot appear in another ENP's Available list.
	 *
	 * Terminal status depends on who closed it: ENP decline → `rejected`, client quote
	 * decline → `declined`, client withdraw → `cancelled`.
	 */
	private async cancelDirectEnpBooking(
		row: typeof documentReviewRequests.$inferSelect,
		opts: {
			status: "rejected" | "declined" | "cancelled"
			clientNotice: string | null
			declineReason?: string
			rejectionReason?: string
		}
	): Promise<typeof documentReviewRequests.$inferSelect> {
		const now = new Date()
		const reason =
			opts.clientNotice?.trim() ||
			opts.declineReason?.trim() ||
			opts.rejectionReason?.trim() ||
			"This notary did not proceed with your request."

		if (row.quoteAppointmentId) {
			await db
				.update(appointments)
				.set({ status: "cancelled", declineReason: reason, updatedAt: now })
				.where(
					and(
						eq(appointments.id, row.quoteAppointmentId),
						inArray(appointments.status, ["quote_sent", "confirmed"])
					)
				)
			await this.quoteEinvoice.supersedeOpen({ appointmentId: row.quoteAppointmentId }, reason)
			await this.quoteExternalPayment.supersedeOpen(row.quoteAppointmentId, reason)
		}

		const [updated] = await db
			.update(documentReviewRequests)
			.set({
				status: opts.status,
				...(opts.status === "declined"
					? { declineReason: reason, rejectionReason: null }
					: { rejectionReason: reason }),
				// RON-149: a closed CTC leaves its open stage, so a new request is allowed.
				...(row.ctcStage ? { ctcStage: ctcStageAfterClose(row.ctcStage) } : {}),
				respondedAt: now,
				updatedAt: now,
			})
			.where(eq(documentReviewRequests.id, row.id))
			.returning()
		if (!updated) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to cancel review request" })
		}

		const payload = { reviewRequestId: row.id, status: opts.status }
		this.events.emitToUser(row.clientUserId, "document-review:updated", payload)
		if (row.enpUserId) {
			this.events.emitToUser(row.enpUserId, "document-review:updated", payload)
			this.notifySecretaryUsersForEnp(row.enpUserId, "document-review:updated", payload)
		}
		await this.notifyClientDirectBookingClosed(row, reason)
		return updated
	}

	/** Tell the client the direct booking is closed and where to book another notary. */
	private async notifyClientDirectBookingClosed(
		row: typeof documentReviewRequests.$inferSelect,
		reason: string
	): Promise<void> {
		try {
			const [clientUser] = await db
				.select({ email: users.email })
				.from(users)
				.where(eq(users.id, row.clientUserId))
				.limit(1)
			if (!clientUser?.email) return
			const enpName = row.enpUserId ? await this.loadDisplayName(row.enpUserId) : "Your notary"
			if (row.ctcStage) {
				// RON-149: Certified True Copy wording, not booking wording.
				await this.email.sendTransactional(clientUser.email, "appointment_declined", {
					appointmentTitle: row.title,
					scheduledAt: new Date().toISOString(),
					enpName,
					declineReason: `Your Certified True Copy request${
						row.ctcReferenceNo ? ` ${row.ctcReferenceNo}` : ""
					} was cancelled. ${reason} You can submit a new Certified True Copy request for this document from your Notarized documents.`,
					appointmentUrl: `${publicAppUrl()}/upload-document/${row.id}`,
					ctaLabel: "View request",
				})
				return
			}
			const rebookUrl = `${publicAppUrl()}/book-appointments?tab=find-notary`
			await this.email.sendTransactional(clientUser.email, "appointment_declined", {
				appointmentTitle: row.title,
				scheduledAt: new Date().toISOString(),
				enpName,
				declineReason: `${reason} You can book another notary from Find a Notary.`,
				appointmentUrl: rebookUrl,
				ctaLabel: "Find a Notary",
			})
		} catch (error) {
			this.log.warn(
				`direct booking cancel email failed for review=${row.id}: ${
					error instanceof Error ? error.message : String(error)
				}`.slice(0, 280)
			)
		}
	}

	/**
	 * ENP-initiated uploads belong to that ENP's engagement with the client, so they are
	 * closed (never released to the open pool) when the quote is declined or withdrawn.
	 */
	private async closeEnpInitiatedReview(
		row: typeof documentReviewRequests.$inferSelect,
		opts: {
			status: "rejected" | "declined" | "cancelled"
			declineReason?: string
			rejectionReason?: string
		}
	): Promise<typeof documentReviewRequests.$inferSelect> {
		const now = new Date()
		const reason = opts.declineReason ?? opts.rejectionReason ?? "Quote closed"

		if (row.quoteAppointmentId) {
			await db
				.update(appointments)
				.set({ status: "cancelled", declineReason: reason, updatedAt: now })
				.where(
					and(
						eq(appointments.id, row.quoteAppointmentId),
						inArray(appointments.status, ["quote_sent", "confirmed"])
					)
				)
			await this.quoteEinvoice.supersedeOpen({ appointmentId: row.quoteAppointmentId }, reason)
			await this.quoteExternalPayment.supersedeOpen(row.quoteAppointmentId, reason)
		}

		const [updated] = await db
			.update(documentReviewRequests)
			.set({
				status: opts.status,
				...(opts.declineReason ? { declineReason: opts.declineReason } : {}),
				...(opts.rejectionReason ? { rejectionReason: opts.rejectionReason } : {}),
				respondedAt: now,
				updatedAt: now,
			})
			.where(eq(documentReviewRequests.id, row.id))
			.returning()
		if (!updated) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to close review request" })
		}

		const payload = { reviewRequestId: row.id, status: opts.status }
		this.events.emitToUser(row.clientUserId, "document-review:updated", payload)
		if (row.enpUserId) {
			this.events.emitToUser(row.enpUserId, "document-review:updated", payload)
			this.notifySecretaryUsersForEnp(row.enpUserId, "document-review:updated", payload)
		}
		return updated
	}

	private async countOpenPoolEnpDeclines(reviewRequestId: string): Promise<number> {
		const rows = await db
			.select({ enpUserId: documentReviewEnpApprovals.enpUserId })
			.from(documentReviewEnpApprovals)
			.where(
				and(
					eq(documentReviewEnpApprovals.reviewRequestId, reviewRequestId),
					isNotNull(documentReviewEnpApprovals.enpDeclinedAt)
				)
			)
		return rows.length
	}

	/**
	 * Cancel an open-pool upload in place (no recirculation / no Available Documents row).
	 * Used when retention ends, the client's proposed time is past, too many ENPs declined,
	 * or the client withdraws completely.
	 */
	private async cancelOpenPoolUpload(
		row: typeof documentReviewRequests.$inferSelect,
		opts: {
			notice: string
			now?: Date
			/** Email + in-app WS so the client knows to re-upload. Default true. */
			notifyClientToReupload?: boolean
			/** Client withdraw while an ENP still holds the upload. */
			recordAssignedEnpApproval?: boolean
		}
	): Promise<typeof documentReviewRequests.$inferSelect> {
		const now = opts.now ?? new Date()
		const reason = opts.notice.trim() || openPoolCancelInsteadOfReleaseNotice("retention_expired")
		const notifyClientToReupload = opts.notifyClientToReupload !== false

		if (opts.recordAssignedEnpApproval && row.enpUserId) {
			await this.recordEnpApproval(row.id, row.enpUserId)
		}

		const [updated] = await db
			.update(documentReviewRequests)
			.set({
				status: "cancelled",
				enpUserId: null,
				rejectionReason: reason,
				respondedAt: now,
				offersOpenUntil: null,
				clientAcceptedEnpAt: null,
				updatedAt: now,
			})
			.where(eq(documentReviewRequests.id, row.id))
			.returning()
		if (!updated) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Failed to cancel open-pool upload",
			})
		}

		await db
			.update(documentReviewOffers)
			.set({ status: "withdrawn", updatedAt: now })
			.where(
				and(
					eq(documentReviewOffers.reviewRequestId, row.id),
					eq(documentReviewOffers.status, "active")
				)
			)

		if (row.quoteAppointmentId) {
			await db
				.update(appointments)
				.set({
					status: "cancelled",
					declineReason: reason,
					updatedAt: now,
				})
				.where(
					and(
						eq(appointments.id, row.quoteAppointmentId),
						inArray(appointments.status, ["quote_sent", "confirmed"])
					)
				)
			await this.quoteEinvoice.supersedeOpen({ appointmentId: row.quoteAppointmentId }, reason)
			await this.quoteExternalPayment.supersedeOpen(row.quoteAppointmentId, reason)
		}

		const payload = {
			reviewRequestId: row.id,
			status: "cancelled" as const,
			...(notifyClientToReupload ? { clientNotice: reason, reuploadRequired: true as const } : {}),
		}
		this.events.emitToUser(row.clientUserId, "document-review:updated", payload)
		if (row.enpUserId) {
			this.events.emitToUser(row.enpUserId, "document-review:updated", payload)
			this.notifySecretaryUsersForEnp(row.enpUserId, "document-review:updated", payload)
		} else {
			void this.notifyCertifiedEnpsOfExpiredOpenUpload(row.id, row.clientUserId).catch(() => {})
		}

		if (notifyClientToReupload) {
			await this.notifyClientOpenPoolUploadExpired({
				clientUserId: row.clientUserId,
				title: row.title,
				reviewId: row.id,
				reason,
			})
		}
		return updated
	}

	private async releaseUploadToOpenPool(
		row: typeof documentReviewRequests.$inferSelect,
		opts: {
			previousEnpUserId: string | null
			clientNotice: string | null
			/** When set, the releasing ENP keeps a Declined history row with this reason. */
			enpDeclineReason?: string | null
		}
	): Promise<typeof documentReviewRequests.$inferSelect> {
		const now = new Date()
		const previousEnpUserId = opts.previousEnpUserId ?? row.enpUserId
		const enpDeclineReason = opts.enpDeclineReason?.trim() || null

		if (previousEnpUserId) {
			if (enpDeclineReason) {
				await this.recordEnpDecline(row.id, previousEnpUserId, enpDeclineReason)
			} else {
				await this.recordEnpApproval(row.id, previousEnpUserId)
			}
		}

		const declineCount = await this.countOpenPoolEnpDeclines(row.id)
		const cancelReason = openPoolCancelInsteadOfReleaseReason({
			createdAt: row.createdAt,
			proposedSlots: row.proposedSlots,
			sessionSignerSlots: row.sessionSignerSlots,
			enpDeclineCount: declineCount,
			nowMs: now.getTime(),
		})
		if (cancelReason) {
			return this.cancelOpenPoolUpload(row, {
				notice: openPoolCancelInsteadOfReleaseNotice(cancelReason),
				now,
			})
		}

		if (row.quoteAppointmentId) {
			await db
				.update(appointments)
				.set({
					status: "cancelled",
					declineReason: "Document review returned to the open pool",
					updatedAt: now,
				})
				.where(
					and(
						eq(appointments.id, row.quoteAppointmentId),
						inArray(appointments.status, ["quote_sent", "confirmed"])
					)
				)
			await this.quoteEinvoice.supersedeOpen(
				{ appointmentId: row.quoteAppointmentId },
				"Document review returned to the open pool"
			)
			await this.quoteExternalPayment.supersedeOpen(
				row.quoteAppointmentId,
				"Document review returned to the open pool"
			)
		}

		await db
			.update(documentReviewOffers)
			.set({ status: "withdrawn", updatedAt: now })
			.where(
				and(
					eq(documentReviewOffers.reviewRequestId, row.id),
					eq(documentReviewOffers.status, "active")
				)
			)

		await db
			.delete(documentReviewRequestDocumentTypes)
			.where(eq(documentReviewRequestDocumentTypes.reviewRequestId, row.id))

		const isConsultation = (row.appointmentPurpose ?? "notarization") === "consultation"
		await db
			.update(documentReviewRequestFiles)
			.set({
				notarizationType: null,
				feePhp: null,
				edstCount: 0,
				edstAmountCentavos: null,
				edstAtcCode: null,
				signingMode: "live",
				expectedSessionSignerCount: 2,
				sessionSignerRoles: defaultSessionSignerRoles(2),
				sessionSignerSlots: [],
				enpDocumentTypeId: null,
			})
			.where(eq(documentReviewRequestFiles.reviewRequestId, row.id))

		const [updated] = await db
			.update(documentReviewRequests)
			.set({
				status: "open",
				enpUserId: null,
				/** Remaining open-pool window from the original upload time (24h retention). */
				offersOpenUntil: documentReviewOpenPoolExpiresAt(row.createdAt),
				rejectionReason: opts.clientNotice,
				declineReason: null,
				quoteSentAt: null,
				quoteExpiresAt: null,
				quoteNotes: null,
				quoteSecretaryName: null,
				quoteSecretaryPhone: null,
				quoteExternalPaidFeePhp: null,
				quoteProposedSlots: [],
				quoteScheduledAt: null,
				quoteAppointmentId: null,
				...(isConsultation
					? {}
					: {
							quoteFeePhp: null,
							quoteDurationMinutes: null,
						}),
				enpRecordingRequested: false,
				clientAcceptedEnpAt: null,
				respondedAt: null,
				updatedAt: now,
			})
			.where(eq(documentReviewRequests.id, row.id))
			.returning()

		if (!updated) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Failed to return upload to the open pool",
			})
		}

		this.events.emitToUser(row.clientUserId, "document-review:updated", {
			reviewRequestId: row.id,
			status: "open",
		})
		void this.notifyCertifiedEnpsOfOpenUpload(row.id, row.clientUserId, {
			excludeEnpUserIds: previousEnpUserId ? [previousEnpUserId] : [],
		}).catch(() => {})

		return updated
	}

	async expireQuotedRequests(): Promise<number> {
		const now = new Date()
		const rows = await db
			.select()
			.from(documentReviewRequests)
			.where(
				and(
					eq(documentReviewRequests.status, "quote_sent"),
					isNotNull(documentReviewRequests.quoteExpiresAt),
					lt(documentReviewRequests.quoteExpiresAt, now)
				)
			)
		let expired = 0
		for (const row of rows) {
			try {
				// A submitted GCash/bank proof (or a checkout still in flight) freezes the payment
				// window; a paid quote is finished by the appointment quote-expiry sweep instead.
				if (row.quoteAppointmentId) {
					const hold = await this.quoteExternalPayment.quoteExpiryHold(row.quoteAppointmentId)
					if (hold) continue
				}
				await this.releaseUploadToOpenPool(row, {
					previousEnpUserId: row.enpUserId,
					clientNotice: `The quote expired because it was not paid within ${formatQuotePaymentWindow(QUOTE_PAYMENT_WINDOW_MINUTES)}.`,
				})
				expired++
			} catch (error) {
				this.log.error(`Failed to expire quoted request ${row.id}`, error as Error)
			}
		}
		return expired
	}

	/**
	 * Mid-window follow-up: ask the client to complete / update the open-pool upload
	 * so an ENP can review a finished document before the 24-hour retention ends.
	 */
	async sendOpenPoolCompletenessReminders(now = new Date()): Promise<number> {
		const reminderBefore = new Date(
			now.getTime() - DOCUMENT_REVIEW_OPEN_POOL_COMPLETENESS_REMINDER_MS
		)
		const retentionCutoff = new Date(now.getTime() - DOCUMENT_REVIEW_OPEN_POOL_RETENTION_MS)
		const rows = await db
			.select()
			.from(documentReviewRequests)
			.where(
				and(
					eq(documentReviewRequests.status, "open"),
					isNull(documentReviewRequests.enpUserId),
					isNull(documentReviewRequests.openPoolCompletenessReminderSentAt),
					lte(documentReviewRequests.createdAt, reminderBefore),
					gt(documentReviewRequests.createdAt, retentionCutoff)
				)
			)

		let sent = 0
		for (const row of rows) {
			try {
				const [updated] = await db
					.update(documentReviewRequests)
					.set({
						openPoolCompletenessReminderSentAt: now,
						updatedAt: now,
					})
					.where(
						and(
							eq(documentReviewRequests.id, row.id),
							eq(documentReviewRequests.status, "open"),
							isNull(documentReviewRequests.enpUserId),
							isNull(documentReviewRequests.openPoolCompletenessReminderSentAt)
						)
					)
					.returning()
				if (!updated) continue

				const hoursLeft = Math.max(
					1,
					Math.ceil(
						(row.createdAt.getTime() + DOCUMENT_REVIEW_OPEN_POOL_RETENTION_MS - now.getTime()) /
							(60 * 60 * 1000)
					)
				)
				await this.notifyClientOpenPoolCompletenessReminder({
					clientUserId: row.clientUserId,
					title: row.title,
					reviewId: row.id,
					hoursLeft,
				})
				sent++
			} catch (error) {
				this.log.error(
					`Failed to send open-pool completeness reminder for ${row.id}`,
					error as Error
				)
			}
		}
		return sent
	}

	/**
	 * Cancel unclaimed open-pool uploads that should no longer recirculate:
	 * older than 24 hours, or whose client-proposed meeting time has passed.
	 */
	async expireStaleOpenPoolUploads(now = new Date()): Promise<number> {
		const rows = await db
			.select()
			.from(documentReviewRequests)
			.where(
				and(eq(documentReviewRequests.status, "open"), isNull(documentReviewRequests.enpUserId))
			)

		let expired = 0
		const nowMs = now.getTime()
		for (const row of rows) {
			try {
				const reason = openPoolCancelInsteadOfReleaseReason({
					createdAt: row.createdAt,
					proposedSlots: row.proposedSlots,
					sessionSignerSlots: row.sessionSignerSlots,
					// Cron expiry is not decline-driven; only retention / schedule apply here.
					enpDeclineCount: 0,
					nowMs,
				})
				if (!reason) continue

				await this.cancelOpenPoolUpload(row, {
					notice: openPoolCancelInsteadOfReleaseNotice(reason),
					now,
				})
				expired++
			} catch (error) {
				this.log.error(`Failed to expire stale open-pool upload ${row.id}`, error as Error)
			}
		}
		return expired
	}

	private async notifyClientOpenPoolCompletenessReminder(input: {
		clientUserId: string
		title: string
		reviewId: string
		hoursLeft: number
	}): Promise<void> {
		try {
			const email = await this.emailForUser(input.clientUserId)
			if (!email) return
			const name = await this.loadDisplayName(input.clientUserId)
			await this.email.sendTransactional(email, "open_pool_upload_completeness_reminder", {
				name,
				title: input.title,
				hoursLeft: String(input.hoursLeft),
				reviewUrl: `${publicAppUrl()}/upload-document/${input.reviewId}`,
			})
		} catch (error) {
			this.log.warn(
				`open-pool completeness reminder email failed for review=${input.reviewId}: ${
					error instanceof Error ? error.message : String(error)
				}`.slice(0, 280)
			)
		}
	}

	private async notifyClientOpenPoolUploadExpired(input: {
		clientUserId: string
		title: string
		reviewId: string
		reason?: string | null
	}): Promise<void> {
		try {
			const email = await this.emailForUser(input.clientUserId)
			if (!email) return
			const name = await this.loadDisplayName(input.clientUserId)
			await this.email.sendTransactional(email, "open_pool_upload_expired", {
				name,
				title: input.title,
				reason: input.reason?.trim() ?? "",
				uploadUrl: `${publicAppUrl()}/upload-document`,
			})
		} catch (error) {
			this.log.warn(
				`open-pool expired email failed for review=${input.reviewId}: ${
					error instanceof Error ? error.message : String(error)
				}`.slice(0, 280)
			)
		}
	}

	/**
	 * Open-pool marketplace broadcasts skip firm / enterprise workspace notaries.
	 * Legacy firm-homed ENPs (`subOrg.kind === "firm"`) never browse the pool.
	 * Dual-workspace firm members only receive pool events while their preferred
	 * workspace is Personal — firm context hides Available Documents open-pool rows.
	 */
	private shouldSkipOpenPoolBroadcast(enp: {
		userId: string
		kind: string
		firmSubOrgId: string | null
		activeWorkspace: "personal" | "firm" | null
	}): boolean {
		if (enp.kind === "firm") return true
		if (enp.firmSubOrgId && enp.activeWorkspace !== "personal") return true
		return false
	}

	private async notifyCertifiedEnpsOfExpiredOpenUpload(
		reviewRequestId: string,
		clientId: string
	): Promise<void> {
		const enpRows = await db
			.select({
				userId: enpProfiles.userId,
				kind: subOrgs.kind,
				firmSubOrgId: enpProfiles.firmSubOrgId,
				activeWorkspace: users.activeWorkspace,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.innerJoin(subOrgs, eq(subOrgs.id, enpProfiles.subOrgId))
			.where(
				and(
					eq(enpProfiles.certificateStatus, "certified"),
					isNull(users.deletedAt),
					isNull(subOrgs.deletedAt)
				)
			)

		for (const enp of enpRows) {
			if (enp.userId === clientId || this.shouldSkipOpenPoolBroadcast(enp)) continue
			this.events.emitToUser(enp.userId, "document-review:updated", {
				reviewRequestId,
				status: "cancelled",
			})
			this.notifySecretaryUsersForEnp(enp.userId, "document-review:updated", {
				reviewRequestId,
				status: "cancelled",
			})
		}
	}

	/**
	 * Pending uploads whose ENP missed the 30-minute quote-send window.
	 * Direct / ENP-initiated bookings cancel; open-pool uploads return to Available.
	 */
	async expireMissedQuoteSends(now = new Date()): Promise<number> {
		const rows = await db
			.select()
			.from(documentReviewRequests)
			.where(
				and(
					eq(documentReviewRequests.status, "pending"),
					isNotNull(documentReviewRequests.enpUserId),
					isNull(documentReviewRequests.quoteSentAt),
					isNotNull(documentReviewRequests.offersOpenUntil),
					lte(documentReviewRequests.offersOpenUntil, now)
				)
			)
		let expired = 0
		const notice =
			"The notary did not send a quote within the 30-minute window, so this request was closed."
		for (const row of rows) {
			try {
				await this.closeOrPoolUpload(row, {
					previousEnpUserId: row.enpUserId,
					clientNotice: notice,
					enpInitiated: {
						status: "cancelled",
						rejectionReason: notice,
					},
				})
				expired++
			} catch (error) {
				this.log.error(`Failed to expire missed quote-send ${row.id}`, error as Error)
			}
		}
		return expired
	}

	/**
	 * When an open-pool window expires, roll it forward another marketplace window
	 * until the client accepts an offer (or cancels). Existing offers stay active.
	 * Kept for in-flight legacy marketplace rows; new uploads no longer set a window.
	 */
	private async extendExpiredMarketplaceWindows(
		rows: DocumentReviewRequestRow[]
	): Promise<DocumentReviewRequestRow[]> {
		const now = Date.now()
		const toExtend = rows.filter(
			row =>
				row.status === "open" &&
				!row.enpUserId &&
				row.offersOpenUntil !== null &&
				row.offersOpenUntil.getTime() <= now
		)
		if (toExtend.length === 0) return rows

		const nextUntil = new Date(now + DOCUMENT_REVIEW_MARKETPLACE_OFFER_WINDOW_MS)
		const updatedAt = new Date()
		const extendedById = new Map<string, DocumentReviewRequestRow>()
		for (const row of toExtend) {
			const [updated] = await db
				.update(documentReviewRequests)
				.set({ offersOpenUntil: nextUntil, updatedAt })
				.where(
					and(
						eq(documentReviewRequests.id, row.id),
						eq(documentReviewRequests.status, "open"),
						isNull(documentReviewRequests.enpUserId)
					)
				)
				.returning()
			if (updated) {
				extendedById.set(row.id, updated)
				this.events.emitToUser(row.clientUserId, "document-review:updated", {
					reviewRequestId: row.id,
					status: "open",
				})
				void this.notifyCertifiedEnpsOfOpenUpload(row.id, row.clientUserId).catch(() => {})
			}
		}

		if (extendedById.size === 0) return rows
		return rows.map(row => extendedById.get(row.id) ?? row)
	}

	private async notifyCertifiedEnpsOfOpenUpload(
		reviewRequestId: string,
		clientId: string,
		opts?: { excludeEnpUserIds?: string[] }
	): Promise<void> {
		const excluded = new Set(opts?.excludeEnpUserIds ?? [])
		const enpRows = await db
			.select({
				userId: enpProfiles.userId,
				kind: subOrgs.kind,
				firmSubOrgId: enpProfiles.firmSubOrgId,
				activeWorkspace: users.activeWorkspace,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.innerJoin(subOrgs, eq(subOrgs.id, enpProfiles.subOrgId))
			.where(
				and(
					eq(enpProfiles.certificateStatus, "certified"),
					isNull(users.deletedAt),
					isNull(subOrgs.deletedAt)
				)
			)

		for (const enp of enpRows) {
			if (enp.userId === clientId || this.shouldSkipOpenPoolBroadcast(enp)) continue
			if (excluded.has(enp.userId)) continue
			this.events.emitToUser(enp.userId, "document-review:open", {
				reviewRequestId,
				clientId,
			})
			this.notifySecretaryUsersForEnp(enp.userId, "document-review:open", {
				reviewRequestId,
				clientId,
			})
		}
	}

	private async notifyCertifiedEnpsOfClaimedUpload(
		reviewRequestId: string,
		clientId: string,
		approvedByEnpUserId: string
	): Promise<void> {
		const enpRows = await db
			.select({
				userId: enpProfiles.userId,
				kind: subOrgs.kind,
				firmSubOrgId: enpProfiles.firmSubOrgId,
				activeWorkspace: users.activeWorkspace,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.innerJoin(subOrgs, eq(subOrgs.id, enpProfiles.subOrgId))
			.where(
				and(
					eq(enpProfiles.certificateStatus, "certified"),
					isNull(users.deletedAt),
					isNull(subOrgs.deletedAt)
				)
			)

		for (const enp of enpRows) {
			if (
				enp.userId === clientId ||
				enp.userId === approvedByEnpUserId ||
				this.shouldSkipOpenPoolBroadcast(enp)
			) {
				continue
			}
			this.events.emitToUser(enp.userId, "document-review:updated", {
				reviewRequestId,
				status: "pending",
				enpApprovalFinal: true,
				approvedByOtherEnp: true,
			})
		}
	}

	private notifySecretaryUsersForEnp(enpUserId: string, event: string, payload: unknown): void {
		void db
			.select({ secretaryUserId: secretarySubOrgMemberships.secretaryUserId })
			.from(secretarySubOrgMemberships)
			.innerJoin(enpProfiles, enpInSecretaryOrg())
			.where(eq(enpProfiles.userId, enpUserId))
			.then(rows => {
				for (const secretaryUserId of new Set(rows.map(row => row.secretaryUserId))) {
					this.events.emitToUser(secretaryUserId, event, payload)
				}
			})
			.catch(error => {
				const message = error instanceof Error ? error.message : String(error)
				this.log.warn(`Could not notify secretary users for ENP ${enpUserId}: ${message}`)
			})
	}

	private assertAccess(
		ctx: QlegalSessionContext,
		row: typeof documentReviewRequests.$inferSelect
	): void {
		if (ctx.userId === row.clientUserId) return
		if (row.enpUserId && ctx.userId === row.enpUserId) return
		throw new ORPCError("FORBIDDEN", { message: "You cannot access this review request" })
	}

	private async assertAccessOrOpenPool(
		ctx: QlegalSessionContext,
		row: typeof documentReviewRequests.$inferSelect
	): Promise<void> {
		if (ctx.userId === row.clientUserId) return
		if (row.enpUserId && ctx.userId === row.enpUserId) return
		if (row.enpUserId && (await secretaryCanViewForEnp(ctx.userId, row.enpUserId))) return
		// ENP who declined an open-pool claim keeps read access to their Declined history.
		const [viewerDecline] = await db
			.select({ enpDeclinedAt: documentReviewEnpApprovals.enpDeclinedAt })
			.from(documentReviewEnpApprovals)
			.where(
				and(
					eq(documentReviewEnpApprovals.reviewRequestId, row.id),
					eq(documentReviewEnpApprovals.enpUserId, ctx.userId),
					isNotNull(documentReviewEnpApprovals.enpDeclinedAt)
				)
			)
			.limit(1)
		if (viewerDecline?.enpDeclinedAt) return
		if (row.status === "open" && !row.enpUserId && (await this.userIsCertifiedEnp(ctx.userId))) {
			if (ctx.activeContext === "firm" && (await firmSubOrgIdForEnpUser(ctx.userId))) {
				throw new ORPCError("FORBIDDEN", { message: "You cannot access this review request" })
			}
			const firmId = await firmSubOrgIdForClientUser(row.clientUserId)
			if (firmId && row.workspaceSubOrgId === firmId) {
				throw new ORPCError("FORBIDDEN", { message: "You cannot access this review request" })
			}
			// A client denial hides the upload from that ENP until the cooldown ends.
			const [approval] = await db
				.select({ clientDeniedAt: documentReviewEnpApprovals.clientDeniedAt })
				.from(documentReviewEnpApprovals)
				.where(
					and(
						eq(documentReviewEnpApprovals.reviewRequestId, row.id),
						eq(documentReviewEnpApprovals.enpUserId, ctx.userId)
					)
				)
				.limit(1)
			const now = new Date()
			const block = classifyEnpApproval(approval ?? null, now)
			if (block.kind === "cooldown") {
				throw new ORPCError("FORBIDDEN", {
					message: denialCooldownMessage(block.reclaimAvailableAt, now),
				})
			}
			return
		}
		throw new ORPCError("FORBIDDEN", { message: "You cannot access this review request" })
	}

	private async signKycIdImage(
		fileId: string | null | undefined,
		clientUserId: string,
		expiresInSeconds: number
	): Promise<DocumentReviewClientKycImage | null> {
		if (!fileId) return null

		const [file] = await db
			.select({
				id: fileObjects.id,
				mime: fileObjects.mime,
				purpose: fileObjects.purpose,
				ownerUserId: fileObjects.ownerUserId,
			})
			.from(fileObjects)
			.where(and(eq(fileObjects.id, fileId), isNull(fileObjects.deletedAt)))
			.limit(1)

		if (!file || file.purpose !== "kyc_id" || file.ownerUserId !== clientUserId) {
			return null
		}

		const signed = await this.files.getSignedDownloadUrlById(file.id, expiresInSeconds)
		return {
			fileObjectId: file.id,
			contentType:
				typeof file.mime === "string" && file.mime.trim() ? file.mime.trim() : "image/jpeg",
			url: signed.url,
			expiresInSeconds: signed.expiresInSeconds,
		}
	}

	private async assertClientUploadFiles(
		clientUserId: string,
		fileIds: string[],
		options?: { skipTotalSizeLimit?: boolean; maxBytes?: number }
	): Promise<void> {
		if (fileIds.length === 0) return

		const rows = await db
			.select({ id: fileObjects.id, sizeBytes: fileObjects.sizeBytes })
			.from(fileObjects)
			.where(
				and(
					inArray(fileObjects.id, fileIds),
					eq(fileObjects.ownerUserId, clientUserId),
					eq(fileObjects.purpose, "appointment_attachment"),
					isNull(fileObjects.deletedAt)
				)
			)
		if (rows.length !== fileIds.length) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"One or more files are missing, not owned by you, or not marked as appointment attachments",
			})
		}

		if (options?.skipTotalSizeLimit) return

		const maxBytes = Math.max(
			1,
			Math.floor(options?.maxBytes ?? MEETING_DOCUMENT_REQUEST_MAX_BYTES)
		)
		const totalBytes = rows.reduce((sum, row) => {
			const size =
				typeof row.sizeBytes === "number" && Number.isFinite(row.sizeBytes) && row.sizeBytes >= 0
					? row.sizeBytes
					: 0
			return sum + size
		}, 0)
		try {
			assertMeetingDocumentRequestTotalBytes(totalBytes, maxBytes)
		} catch (err) {
			const message =
				err instanceof Error
					? err.message
					: `Total upload size cannot exceed ${Math.floor(maxBytes / (1024 * 1024))}MB per request`
			throw new ORPCError("BAD_REQUEST", { message })
		}
	}

	private async loadDisplayName(userId: string): Promise<string> {
		const names = await this.loadDisplayNames([userId])
		return names.get(userId) ?? "User"
	}

	private async loadDisplayNames(userIds: string[]): Promise<Map<string, string>> {
		const map = new Map<string, string>()
		if (!userIds.length) return map

		const [cRows, eRows, uRows] = await Promise.all([
			db
				.select({
					userId: clientProfiles.userId,
					firstName: clientProfiles.firstName,
					lastName: clientProfiles.lastName,
				})
				.from(clientProfiles)
				.where(inArray(clientProfiles.userId, userIds)),
			db
				.select({
					userId: enpProfiles.userId,
					prefix: enpProfiles.prefix,
					firstName: enpProfiles.firstName,
					lastName: enpProfiles.lastName,
					suffix: enpProfiles.suffix,
				})
				.from(enpProfiles)
				.where(inArray(enpProfiles.userId, userIds)),
			db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, userIds)),
		])

		for (const c of cRows) {
			map.set(c.userId, `${c.firstName} ${c.lastName}`.trim())
		}
		for (const e of eRows) {
			map.set(e.userId, formatEnpName(e))
		}
		for (const u of uRows) {
			if (!map.has(u.id) && u.name) map.set(u.id, u.name)
		}
		for (const id of userIds) {
			if (!map.has(id)) map.set(id, "User")
		}
		return map
	}

	/** Same phone GET /profile/me returns: ENP profile for ENPs, client profile otherwise. */
	private async loadClientUploadPhone(ctx: QlegalSessionContext): Promise<string | null> {
		if (!ctx.userId) return null
		if (ctx.role === "enp") {
			const [row] = await db
				.select({ phoneE164: enpProfiles.phoneE164 })
				.from(enpProfiles)
				.where(eq(enpProfiles.userId, ctx.userId))
				.limit(1)
			return row?.phoneE164 ?? null
		}
		const [row] = await db
			.select({ phoneE164: clientProfiles.phoneE164 })
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, ctx.userId))
			.limit(1)
		return row?.phoneE164 ?? null
	}

	private async loadClientEmails(clientUserIds: string[]): Promise<Map<string, string>> {
		const map = new Map<string, string>()
		const unique = [...new Set(clientUserIds.filter(Boolean))]
		if (!unique.length) return map

		const rows = await db
			.select({ id: users.id, email: users.email })
			.from(users)
			.where(inArray(users.id, unique))

		for (const row of rows) {
			const email = row.email?.trim()
			if (email) map.set(row.id, email)
		}
		return map
	}

	private async findSucceededMeetingPaymentIntent(appointmentId: string) {
		const [row] = await db
			.select({ id: paymentIntents.id })
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.purpose, "meeting_session"),
					eq(paymentIntents.status, "succeeded")
				)
			)
			.limit(1)
		return row ?? null
	}

	private async ensureQuoteAppointmentForRow(
		row: DocumentReviewRequestRow,
		selectedSlot?: string | null,
		opts?: { refreshFromQuote?: boolean; allowZeroFee?: boolean }
	): Promise<string> {
		const lockedScheduledAt = selectedSlot?.trim()
			? resolveAcceptedQuoteSlot(row, selectedSlot)
			: null

		if (row.quoteAppointmentId) {
			const [existing] = await db
				.select({ id: appointments.id, status: appointments.status })
				.from(appointments)
				.where(eq(appointments.id, row.quoteAppointmentId))
				.limit(1)
			/** Re-sent quote with different fees: the shell's copied documents carry stale fees, so recreate it. */
			const staleShellFees =
				opts?.refreshFromQuote === true &&
				existing?.status === "quote_sent" &&
				(await resolveMeetingSessionFeeTotal(existing.id)) !==
					this.resolveReviewQuoteFeeTotalPhp(row, await this.loadOrderedReviewFiles(row.id))
			if (
				existing &&
				!staleShellFees &&
				(existing.status === "quote_sent" || existing.status === "confirmed")
			) {
				// Notarization IEN: drop unused quote staging PDFs. Consultation keeps linked meeting docs.
				if (
					row.sessionMode === "in_person" &&
					(row.appointmentPurpose ?? "notarization") !== "consultation"
				) {
					await pruneOrphanAppointmentDocumentLinks(existing.id)
				}
				const now = new Date()
				const refresh = opts?.refreshFromQuote === true && existing.status === "quote_sent"
				await db
					.update(appointments)
					.set({
						clientAppearanceMode: resolveClientAppearanceModeForSession({
							sessionMode: row.sessionMode,
							preferred: row.clientAppearanceMode,
						}),
						clientRecordingRequested: row.clientRecordingRequested ?? false,
						enpRecordingRequested: row.enpRecordingRequested ?? false,
						...(lockedScheduledAt ? { scheduledAt: lockedScheduledAt } : {}),
						...(refresh
							? {
									expectedSessionSignerCount: row.expectedSessionSignerCount ?? 2,
									sessionSignerRoles: row.sessionSignerRoles ?? defaultSessionSignerRoles(),
									...(row.quoteDurationMinutes
										? { durationMinutes: row.quoteDurationMinutes }
										: {}),
									quoteNotes: row.quoteNotes,
									quoteSecretaryName: row.quoteSecretaryName,
									quoteSecretaryPhone: row.quoteSecretaryPhone,
									notes: row.quoteNotes ?? null,
									location: row.quoteMeetingAddress ?? null,
									...(row.quoteSentAt ? { quoteSentAt: row.quoteSentAt } : {}),
									...(row.quoteExpiresAt ? { quoteExpiresAt: row.quoteExpiresAt } : {}),
									quoteVatApplied: row.quoteVatApplied,
								}
							: {}),
						updatedAt: now,
					})
					.where(eq(appointments.id, existing.id))
				if (lockedScheduledAt) {
					await db
						.update(documentReviewRequests)
						.set({ quoteScheduledAt: lockedScheduledAt, updatedAt: now })
						.where(eq(documentReviewRequests.id, row.id))
				}
				await this.ensureConsultationDocumentsLinkedToAppointment(row, existing.id)
				return existing.id
			}
		}

		const fileLinks = await this.loadOrderedReviewFiles(row.id)
		const feeTotal = this.resolveReviewQuoteFeeTotalPhp(row, fileLinks)
		if (feeTotal <= 0 && !opts?.allowZeroFee) {
			throw new ORPCError("BAD_REQUEST", { message: "This quote has no fees to pay" })
		}

		const enpUserId = requireAssignedEnpUserId(row)
		const subOrgId = await this.resolveEnpSubOrgId(enpUserId)
		const primaryNotarizationType =
			row.notarizationType ??
			fileLinks.find(f => f.notarizationType)?.notarizationType ??
			"acknowledgment"
		const scheduledAt = lockedScheduledAt ?? resolveQuoteAppointmentPlaceholderSlot(row)
		const now = new Date()
		const isInPersonQuote = row.sessionMode === "in_person"

		/**
		 * Retire only this review's previous quote appointment shell when recreating.
		 * Never match on client/enp/title — that cancelled sibling bookings (and even
		 * unrelated direct quotes) that shared the same document title.
		 */
		let previousPaymentChannel:
			| "altpaynet"
			| "external"
			| "billing_arrangement"
			| "waived"
			| "cash" = "altpaynet"
		if (row.quoteAppointmentId) {
			const [previousShell] = await db
				.select({ quotePaymentChannel: appointments.quotePaymentChannel })
				.from(appointments)
				.where(eq(appointments.id, row.quoteAppointmentId))
				.limit(1)
			const channel = previousShell?.quotePaymentChannel
			previousPaymentChannel =
				channel === "external" ||
				channel === "billing_arrangement" ||
				channel === "waived" ||
				channel === "cash"
					? channel
					: "altpaynet"
			await db
				.update(appointments)
				.set({
					status: "cancelled",
					declineReason: "Replaced by updated quote checkout",
					updatedAt: now,
				})
				.where(
					and(eq(appointments.id, row.quoteAppointmentId), eq(appointments.status, "quote_sent"))
				)
			await this.quoteEinvoice.supersedeOpen(
				{ appointmentId: row.quoteAppointmentId },
				"Replaced by updated quote checkout"
			)
			await this.quoteExternalPayment.supersedeOpen(
				row.quoteAppointmentId,
				"Replaced by updated quote checkout"
			)
		}

		/** IEN quote appointments are payment shells; QuickSign attaches the signed PDF at session finalize. */
		const meetingFileLinks = isInPersonQuote
			? []
			: await Promise.all(
					fileLinks.map(async f => {
						const s3Key = (
							await db
								.select({ s3Key: fileObjects.s3Key })
								.from(fileObjects)
								.where(eq(fileObjects.id, f.fileObjectId))
								.limit(1)
						)[0]?.s3Key
						const displayName =
							f.displayName?.trim() || (s3Key ? fileNameFromS3Key(s3Key) : "document.pdf")
						const { fileObjectId } = await this.files.copyReviewAttachmentToMeetingDocument({
							sourceFileId: f.fileObjectId,
							enpUserId,
							subOrgId,
							displayName,
						})
						return { ...f, fileObjectId, displayName }
					})
				)

		const [createdAppt] = await db
			.insert(appointments)
			.values({
				clientUserId: row.clientUserId,
				enpUserId,
				workspaceSubOrgId: row.workspaceSubOrgId ?? null,
				// T-014: the meeting inherits the review's pool pairing for the same ENP.
				enpFirmSubOrgId: enpUserId === row.enpUserId ? (row.enpFirmSubOrgId ?? null) : null,
				pairingBasis: enpUserId === row.enpUserId ? (row.pairingBasis ?? null) : null,
				title: row.title,
				description: row.note,
				status: "quote_sent",
				kind: "standard",
				scheduledAt,
				durationMinutes:
					row.quoteDurationMinutes ??
					((row.appointmentPurpose ?? "notarization") === "consultation"
						? CONSULTATION_DEFAULT_DURATION_MINUTES
						: REN_DEFAULT_DURATION_MINUTES),
				notes: row.quoteNotes ?? null,
				location: row.quoteMeetingAddress ?? null,
				notarizationType: primaryNotarizationType,
				sessionMode: row.sessionMode,
				appointmentPurpose: row.appointmentPurpose ?? "notarization",
				clientAppearanceMode: resolveClientAppearanceModeForSession({
					sessionMode: row.sessionMode,
					preferred: row.clientAppearanceMode,
				}),
				clientRecordingRequested: row.clientRecordingRequested ?? false,
				enpRecordingRequested: row.enpRecordingRequested ?? false,
				quoteSentAt: row.quoteSentAt ?? now,
				quoteExpiresAt: row.quoteExpiresAt ?? null,
				quoteVatApplied: row.quoteVatApplied,
				quoteNotes: row.quoteNotes,
				quoteSecretaryName: row.quoteSecretaryName,
				quoteSecretaryPhone: row.quoteSecretaryPhone,
				quoteExternalPaidFeePhp:
					typeof row.quoteExternalPaidFeePhp === "number" && row.quoteExternalPaidFeePhp > 0
						? row.quoteExternalPaidFeePhp
						: null,
				quotePaymentChannel: previousPaymentChannel,
				expectedSessionSignerCount: row.expectedSessionSignerCount ?? 2,
				sessionSignerRoles: row.sessionSignerRoles ?? defaultSessionSignerRoles(),
				sessionSignerSlots: resolveReviewSessionSignerSlots({
					sessionSignerSlots: row.sessionSignerSlots,
					sessionSignerRoles: row.sessionSignerRoles,
					fallbackScheduledAt: scheduledAt.toISOString(),
				}),
				signerAdmissionMode: row.signerAdmissionMode ?? DEFAULT_SIGNER_ADMISSION_MODE,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!createdAppt) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Quote appointment create failed" })
		}

		if (meetingFileLinks.length) {
			await db.insert(appointmentDocuments).values(
				meetingFileLinks.map(f => ({
					appointmentId: createdAppt.id,
					fileObjectId: f.fileObjectId,
					displayName: f.displayName,
					documentType: this.resolveReviewFileDocumentType(f, row.title),
					notarizationType: f.notarizationType ?? primaryNotarizationType,
					feePhp: f.feePhp ?? null,
					feeRemarks: f.feeRemarks ?? null,
					edstCount: normalizeEdstCount(f.edstCount),
					edstAmountCentavos: f.edstAmountCentavos ?? null,
					edstAtcCode: f.edstAtcCode ?? null,
					edstTransactionNo: f.edstTransactionNo?.trim() || null,
					edstPaidAt: f.edstPaidAt ?? null,
					edstEntryNumber: f.edstEntryNumber?.trim() || null,
					enpDocumentTypeId: f.enpDocumentTypeId ?? null,
					expectedSessionSignerCount:
						f.expectedSessionSignerCount ?? row.expectedSessionSignerCount ?? 2,
					sessionSignerRoles:
						f.sessionSignerRoles ??
						row.sessionSignerRoles ??
						defaultSessionSignerRoles(f.expectedSessionSignerCount ?? 2),
					sessionSignerSlots: resolveReviewSessionSignerSlots({
						sessionSignerSlots: f.sessionSignerSlots,
						sessionSignerRoles: f.sessionSignerRoles ?? row.sessionSignerRoles,
						fallbackScheduledAt: scheduledAt.toISOString(),
					}),
					createdAt: now,
				}))
			)
		}

		await this.ensureConsultationDocumentsLinkedToAppointment(row, createdAppt.id)

		await db
			.update(documentReviewRequests)
			.set({
				quoteAppointmentId: createdAppt.id,
				...(lockedScheduledAt ? { quoteScheduledAt: lockedScheduledAt } : {}),
				updatedAt: now,
			})
			.where(eq(documentReviewRequests.id, row.id))

		const reviewDocTypes = await db
			.select({
				enpDocumentTypeId: documentReviewRequestDocumentTypes.enpDocumentTypeId,
				pricePhpSnapshot: documentReviewRequestDocumentTypes.pricePhpSnapshot,
			})
			.from(documentReviewRequestDocumentTypes)
			.where(eq(documentReviewRequestDocumentTypes.reviewRequestId, row.id))

		if (reviewDocTypes.length) {
			await db.insert(appointmentDocumentTypes).values(
				reviewDocTypes.map(t => ({
					appointmentId: createdAppt.id,
					enpDocumentTypeId: t.enpDocumentTypeId,
					pricePhpSnapshot: t.pricePhpSnapshot,
					createdAt: now,
				}))
			)
		}

		return createdAppt.id
	}

	/**
	 * Consultation quote acceptance (remote or in-person): ENP + client meeting with view-only docs.
	 */
	private async finalizeConsultationQuoteAcceptance(
		row: DocumentReviewRequestRow,
		reviewId: string,
		args: {
			scheduledAt: Date
			selectedSlot?: string | null
			feeTotal: number
			enpUserId: string
		}
	): Promise<AcceptDocumentReviewQuoteResponse> {
		const zeroFee = args.feeTotal <= 0
		const quoteAppointmentId = await this.ensureQuoteAppointmentForRow(
			row,
			args.selectedSlot,
			zeroFee ? { allowZeroFee: true } : undefined
		)
		let [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, quoteAppointmentId))
			.limit(1)
		if (zeroFee && apt && apt.status !== "confirmed") {
			// ₱0 consultation (fee waived): nothing is due, so confirm without a payment step.
			const confirmedAt = new Date()
			;[apt] = await db
				.update(appointments)
				.set({
					status: "confirmed",
					canStart: true,
					scheduledAt: args.scheduledAt,
					appointmentPurpose: "consultation",
					bookingPaymentMethod: "waived",
					quotePaymentChannel: "waived",
					confirmedAt,
					updatedAt: confirmedAt,
				})
				.where(eq(appointments.id, quoteAppointmentId))
				.returning()
		}
		if (!apt || apt.status !== "confirmed") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Complete payment before accepting this quote",
			})
		}
		const now = new Date()
		await db
			.update(appointments)
			.set({
				scheduledAt: args.scheduledAt,
				canStart: true,
				appointmentPurpose: "consultation",
				updatedAt: now,
			})
			.where(eq(appointments.id, quoteAppointmentId))
		this.enqueueCalendarSync(quoteAppointmentId)
		await this.ensureConsultationDocumentsLinkedToAppointment(row, quoteAppointmentId)
		await db
			.update(documentReviewRequests)
			.set({
				status: "approved",
				approvedPath: "meeting",
				approvedAppointmentId: apt.id,
				activeQuicksignProjectId: null,
				quoteScheduledAt: args.scheduledAt,
				respondedAt: now,
				updatedAt: now,
			})
			.where(eq(documentReviewRequests.id, reviewId))
		const [approved] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, reviewId))
			.limit(1)
		if (!approved) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to approve review" })
		}
		this.events.emitToUser(row.clientUserId, "appointments:updated", {
			appointmentId: quoteAppointmentId,
			status: "confirmed",
		})
		this.events.emitToUser(args.enpUserId, "appointments:updated", {
			appointmentId: quoteAppointmentId,
			status: "confirmed",
		})
		this.notifySecretaryUsersForEnp(args.enpUserId, "appointments:updated", {
			appointmentId: quoteAppointmentId,
			status: "confirmed",
		})
		this.events.emitToUser(args.enpUserId, "document-review:updated", {
			reviewRequestId: row.id,
			status: "approved",
			appointmentId: apt.id,
		})
		this.notifySecretaryUsersForEnp(args.enpUserId, "document-review:updated", {
			reviewRequestId: row.id,
			status: "approved",
			appointmentId: apt.id,
		})
		return this.buildAcceptQuoteResponseForApproved(approved)
	}

	/**
	 * Consultation (REN + IEN): attach reviewed PDFs onto the meeting appointment if missing.
	 * Dedupes by file id / content hash. No-op for notarization. Never creates DocOnChain projects.
	 */
	private async ensureConsultationDocumentsLinkedToAppointment(
		row: DocumentReviewRequestRow,
		appointmentId: string
	): Promise<void> {
		if ((row.appointmentPurpose ?? "notarization") !== "consultation") return
		if (!sessionUsesVideoMeeting(row.sessionMode) && row.sessionMode !== "in_person") return

		const now = new Date()
		await db
			.update(appointments)
			.set({ appointmentPurpose: "consultation", updatedAt: now })
			.where(
				and(eq(appointments.id, appointmentId), ne(appointments.appointmentPurpose, "consultation"))
			)

		const existing = await db
			.select({
				fileObjectId: appointmentDocuments.fileObjectId,
				sha256: fileObjects.sha256,
			})
			.from(appointmentDocuments)
			.innerJoin(fileObjects, eq(fileObjects.id, appointmentDocuments.fileObjectId))
			.where(
				and(eq(appointmentDocuments.appointmentId, appointmentId), isNull(fileObjects.deletedAt))
			)

		const existingIds = new Set(existing.map(e => e.fileObjectId))
		const existingSha = new Set(
			existing
				.map(e => e.sha256)
				.filter((sha): sha is string => typeof sha === "string" && sha.length > 0)
		)

		const fileLinks = await this.loadOrderedReviewFiles(row.id)
		if (fileLinks.length === 0) return

		const enpUserId = requireAssignedEnpUserId(row)
		const subOrgId = await this.resolveEnpSubOrgId(enpUserId)
		const primaryNotarizationType =
			row.notarizationType ??
			fileLinks.find(f => f.notarizationType)?.notarizationType ??
			"acknowledgment"

		for (const f of fileLinks) {
			if (existingIds.has(f.fileObjectId)) continue

			const [src] = await db
				.select({ sha256: fileObjects.sha256, s3Key: fileObjects.s3Key })
				.from(fileObjects)
				.where(eq(fileObjects.id, f.fileObjectId))
				.limit(1)
			if (src?.sha256 && existingSha.has(src.sha256)) continue

			const displayName =
				f.displayName?.trim() || (src?.s3Key ? fileNameFromS3Key(src.s3Key) : "document.pdf")
			const { fileObjectId } = await this.files.copyReviewAttachmentToMeetingDocument({
				sourceFileId: f.fileObjectId,
				enpUserId,
				subOrgId,
				displayName,
			})

			await db.insert(appointmentDocuments).values({
				appointmentId,
				fileObjectId,
				displayName,
				documentType: this.resolveReviewFileDocumentType(f, row.title),
				notarizationType: f.notarizationType ?? primaryNotarizationType,
				feePhp: typeof f.feePhp === "number" ? Math.floor(f.feePhp) : null,
				feeRemarks: f.feeRemarks ?? null,
				edstCount: normalizeEdstCount(f.edstCount),
				edstAmountCentavos: f.edstAmountCentavos ?? null,
				edstAtcCode: f.edstAtcCode ?? null,
				edstTransactionNo: f.edstTransactionNo?.trim() || null,
				edstPaidAt: f.edstPaidAt ?? null,
				edstEntryNumber: f.edstEntryNumber?.trim() || null,
				enpDocumentTypeId: f.enpDocumentTypeId ?? null,
				expectedSessionSignerCount:
					f.expectedSessionSignerCount ?? row.expectedSessionSignerCount ?? 2,
				sessionSignerRoles:
					f.sessionSignerRoles ??
					row.sessionSignerRoles ??
					defaultSessionSignerRoles(f.expectedSessionSignerCount ?? 2),
				createdAt: now,
			})

			existingIds.add(fileObjectId)
			if (src?.sha256) existingSha.add(src.sha256)
		}
	}

	/**
	 * After payment auto-approves a remote quote, lock the meeting to "now" so the
	 * session is immediately startable (instant booking — no timeslot selection).
	 */
	private async ensureInstantScheduleOnApprovedQuote(row: DocumentReviewRequestRow): Promise<void> {
		const appointmentId = row.approvedAppointmentId ?? row.quoteAppointmentId
		if (!appointmentId) return

		const offered = normalizeQuoteProposedSlots(row.quoteProposedSlots)
		const scheduledAt =
			row.quoteScheduledAt ??
			(offered.length === 0 ? resolveQuoteAppointmentPlaceholderSlot(row) : null)
		if (!scheduledAt) return

		const now = new Date()
		await db
			.update(appointments)
			.set({
				scheduledAt,
				canStart: offered.length === 0 || scheduledAt.getTime() <= now.getTime(),
				updatedAt: now,
			})
			.where(eq(appointments.id, appointmentId))
		await db
			.update(documentReviewRequests)
			.set({ quoteScheduledAt: scheduledAt, updatedAt: now })
			.where(eq(documentReviewRequests.id, row.id))
	}

	/** @deprecated Prefer ensureInstantScheduleOnApprovedQuote — timeslots were removed. */
	private async applyAcceptedQuoteSlotToAppointment(
		row: DocumentReviewRequestRow,
		_selectedSlot?: string | null
	): Promise<void> {
		await this.ensureInstantScheduleOnApprovedQuote(row)
	}

	private async buildAcceptQuoteResponseForApproved(
		row: DocumentReviewRequestRow
	): Promise<AcceptDocumentReviewQuoteResponse> {
		const shapedReview = (await this.shapeMany([row]))[0]!
		if (!row.approvedAppointmentId) {
			return { reviewRequest: shapedReview, appointment: null, quicksign: null }
		}
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, row.approvedAppointmentId))
			.limit(1)
		if (!apt) {
			return { reviewRequest: shapedReview, appointment: null, quicksign: null }
		}
		const enpName = apt.enpUserId ? await this.loadDisplayName(apt.enpUserId) : "ENP"
		const childRows = await db
			.select({ id: appointments.id })
			.from(appointments)
			.where(
				and(
					eq(appointments.parentAppointmentId, apt.id),
					inArray(appointments.status, ["confirmed", "in_session"])
				)
			)
			.orderBy(asc(appointments.createdAt), asc(appointments.id))
		return {
			reviewRequest: shapedReview,
			appointment: {
				id: apt.id,
				clientId: apt.clientUserId,
				clientName: await this.loadDisplayName(apt.clientUserId),
				enpId: apt.enpUserId,
				enpName,
				title: apt.title,
				description: apt.description,
				status: apt.status,
				scheduledAt: apt.scheduledAt.toISOString(),
				durationMinutes: apt.durationMinutes,
				location: apt.location,
				isVirtual: sessionUsesVideoMeeting(apt.sessionMode),
				meetingUrl: apt.meetingUrl,
				notes: apt.notes,
				notarizationType: apt.notarizationType,
				sessionMode: apt.sessionMode,
				appointmentPurpose: apt.appointmentPurpose ?? "notarization",
				clientAppearanceMode: resolveClientAppearanceModeForSession({
					sessionMode: apt.sessionMode,
					preferred: apt.clientAppearanceMode,
				}),
				enpAppearanceMode: apt.sessionMode === "hybrid" ? (apt.enpAppearanceMode ?? null) : null,
				clientRecordingRequested: apt.clientRecordingRequested ?? false,
				enpRecordingRequested: apt.enpRecordingRequested ?? false,
				kind: apt.kind,
				declineReason: apt.declineReason,
				bookingPaymentMethod: apt.bookingPaymentMethod ?? null,
				documentsCount: 0,
				canStart: apt.canStart,
				canRejoin: apt.canRejoin,
				enbSigningStatus: apt.enbSigningStatus,
				enbSigningStartedAt: apt.enbSigningStartedAt?.toISOString() ?? null,
				enbSigningCompletedAt: apt.enbSigningCompletedAt?.toISOString() ?? null,
				expectedSessionSignerCount: apt.expectedSessionSignerCount ?? 2,
				sessionSignerRoles: apt.sessionSignerRoles ?? ["enp", "principal"],
				sessionSignerSlots: apt.sessionSignerSlots ?? [],
				sessionSignerSlotSigned: [],
				viewerIsGuestInvitee: false,
				viewerInviteRole: null,
				viewerAppearanceMode: null,
				signerAdmissionMode: apt.signerAdmissionMode ?? DEFAULT_SIGNER_ADMISSION_MODE,
				parentAppointmentId: apt.parentAppointmentId ?? null,
				childAppointmentIds: childRows.map(child => child.id),
				createdAt: apt.createdAt,
				updatedAt: apt.updatedAt,
			},
			quicksign: null,
		}
	}

	private async resolveNotarizationCompleteByReviewId(
		rows: DocumentReviewRequestRow[],
		rawFilesByRequest: Map<
			string,
			{ quicksignProjectId: string | null; sortOrder: number; notarizationType?: string | null }[]
		>
	): Promise<Map<string, boolean>> {
		const result = new Map<string, boolean>()
		for (const row of rows) {
			result.set(row.id, false)
		}

		const approvedRows = rows.filter(r => r.status === "approved")
		if (!approvedRows.length) return result

		const allProjectIds = new Set<string>()
		const directAppointmentIds = new Set<string>()

		for (const row of approvedRows) {
			const approvedAppointmentId = row.approvedAppointmentId?.trim()
			if (approvedAppointmentId) {
				directAppointmentIds.add(approvedAppointmentId)
			}
			for (const file of rawFilesByRequest.get(row.id) ?? []) {
				const projectId = file.quicksignProjectId?.trim()
				if (projectId) allProjectIds.add(projectId)
			}
		}

		const projectRows =
			allProjectIds.size > 0
				? await db
						.select({
							id: quicksignProjects.id,
							status: quicksignProjects.status,
							appointmentId: quicksignProjects.appointmentId,
							signingMode: quicksignProjects.signingMode,
						})
						.from(quicksignProjects)
						.where(inArray(quicksignProjects.id, [...allProjectIds]))
				: []

		const projectById = new Map(projectRows.map(project => [project.id, project]))
		const appointmentIds = new Set(directAppointmentIds)
		for (const project of projectRows) {
			const appointmentId = project.appointmentId?.trim()
			if (appointmentId) appointmentIds.add(appointmentId)
		}

		const aptRows =
			appointmentIds.size > 0
				? await db
						.select({
							id: appointments.id,
							status: appointments.status,
							kind: appointments.kind,
							sessionMode: appointments.sessionMode,
							enbSigningStatus: appointments.enbSigningStatus,
							parentAppointmentId: appointments.parentAppointmentId,
						})
						.from(appointments)
						.where(inArray(appointments.id, [...appointmentIds]))
				: []

		const aptById = new Map(aptRows.map(apt => [apt.id, apt]))

		const parentIdsForChildren = [...directAppointmentIds]
		const childRows =
			parentIdsForChildren.length > 0
				? await db
						.select({
							id: appointments.id,
							status: appointments.status,
							parentAppointmentId: appointments.parentAppointmentId,
						})
						.from(appointments)
						.where(inArray(appointments.parentAppointmentId, parentIdsForChildren))
				: []
		const childrenByParent = new Map<string, typeof childRows>()
		for (const child of childRows) {
			const parentId = child.parentAppointmentId?.trim()
			if (!parentId) continue
			const bucket = childrenByParent.get(parentId) ?? []
			bucket.push(child)
			childrenByParent.set(parentId, bucket)
		}

		for (const row of approvedRows) {
			const files = rawFilesByRequest.get(row.id) ?? []
			/**
			 * QuickSign always needs attached files/projects. Meeting-path reviews
			 * (e.g. file-less consultations) can still complete when the appointment ends.
			 */
			if (!files.length && row.approvedPath !== "meeting") continue

			const projectIds = files
				.map(file => file.quicksignProjectId?.trim())
				.filter((id): id is string => Boolean(id))

			if (row.approvedPath === "quicksign") {
				if (projectIds.length !== files.length) continue
				if (!projectIds.every(id => projectById.get(id)?.status === "completed")) continue

				const linkedAptIds = [
					...new Set(
						projectIds
							.map(id => projectById.get(id)?.appointmentId?.trim())
							.filter((id): id is string => Boolean(id))
					),
				]

				if (linkedAptIds.length === 0) {
					result.set(row.id, true)
					continue
				}

				/**
				 * Pre-signed IEN (non-CTC): wait for principal/witness ENB confirmation.
				 * Live IEN / CTC: seal finishes the PDF, but "Completed" / "recorded" wait until
				 * Done (or seal→auto-publish) ends the appointment and publishes the book entry.
				 * Otherwise the review list hides Open IEN while the ENP still needs Done.
				 */
				const requiresEnbConfirm = files.some(
					file =>
						file.notarizationType !== CTC_NOTARIZATION_TYPE &&
						projectById.get(file.quicksignProjectId?.trim() ?? "")?.signingMode === "pre_signed"
				)

				const allAppointmentsComplete = linkedAptIds.every(aptId => {
					const apt = aptById.get(aptId)
					if (!apt) return false
					if (requiresEnbConfirm && apt.kind === "quicksign" && apt.sessionMode === "in_person") {
						// Appointment may end before principals finish ENB confirmation — wait on ENB.
						return apt.enbSigningStatus === "completed"
					}
					return apt.status === "ended"
				})
				result.set(row.id, allAppointmentsComplete)
				continue
			}

			if (row.approvedPath === "meeting") {
				const aptId = row.approvedAppointmentId?.trim()
				if (!aptId) continue
				const apt = aptById.get(aptId)
				if (!apt) continue

				const children = childrenByParent.get(aptId) ?? []
				/** Ignore cancelled/declined shells left over from topology changes. */
				const activeChildren = children.filter(
					child => child.status !== "cancelled" && child.status !== "declined"
				)
				/**
				 * Complete when the approved parent session ended (including shared-schedule
				 * parent lobby), or when every active split child meeting has ended.
				 */
				const completeViaParent = apt.status === "ended"
				const completeViaChildren =
					activeChildren.length > 0 && activeChildren.every(child => child.status === "ended")
				if (!completeViaParent && !completeViaChildren) continue

				if (
					projectIds.length > 0 &&
					!projectIds.every(id => projectById.get(id)?.status === "completed")
				) {
					continue
				}
				result.set(row.id, true)
			}
		}

		return result
	}

	private async shapeMany(
		rows: (typeof documentReviewRequests.$inferSelect)[],
		opts?: { viewerUserId?: string }
	): Promise<DocumentReviewRequest[]> {
		// RON-151: reads never release a CTC. Release runs on the seal hook and the cron sweep
		// (releaseSealedCtcs), so the notice goes out even if nobody opens the request.
		return this.shapeManyRows(rows, opts)
	}

	/**
	 * RON-151: release every paid Certified True Copy whose certificate is sealed. Called from the
	 * post-seal hook (scoped to the sealed QuickSign projects) and from the cron sweep. releaseCtc
	 * only wins once per request, so the release notice is sent once.
	 */
	async releaseSealedCtcs(opts?: { quicksignProjectIds?: readonly string[] }): Promise<number> {
		const scoped = opts?.quicksignProjectIds
		if (scoped && scoped.length === 0) return 0
		let rows = await db
			.select()
			.from(documentReviewRequests)
			.where(
				and(
					eq(documentReviewRequests.ctcStage, "paid_ready"),
					eq(documentReviewRequests.status, "approved")
				)
			)
			.limit(200)
		if (rows.length === 0) return 0
		const fileRows = await db
			.select({
				reviewRequestId: documentReviewRequestFiles.reviewRequestId,
				quicksignProjectId: documentReviewRequestFiles.quicksignProjectId,
				sortOrder: documentReviewRequestFiles.sortOrder,
				notarizationType: documentReviewRequestFiles.notarizationType,
			})
			.from(documentReviewRequestFiles)
			.where(
				and(
					inArray(
						documentReviewRequestFiles.reviewRequestId,
						rows.map(row => row.id)
					),
					activeReviewFileSql()
				)
			)
		if (scoped) {
			const hit = ctcReviewIdsForSealedProjects(fileRows, scoped)
			rows = rows.filter(row => hit.has(row.id))
			if (rows.length === 0) return 0
		}
		const rawFilesByRequest = new Map<
			string,
			{ quicksignProjectId: string | null; sortOrder: number; notarizationType: string | null }[]
		>()
		for (const file of fileRows) {
			const list = rawFilesByRequest.get(file.reviewRequestId) ?? []
			list.push({
				quicksignProjectId: file.quicksignProjectId ?? null,
				sortOrder: file.sortOrder ?? 0,
				notarizationType: file.notarizationType ?? null,
			})
			rawFilesByRequest.set(file.reviewRequestId, list)
		}
		const completeById = await this.resolveNotarizationCompleteByReviewId(rows, rawFilesByRequest)
		let released = 0
		for (const row of rows) {
			if (
				!ctcShouldRelease({
					ctcStage: row.ctcStage,
					notarizationComplete: completeById.get(row.id) === true,
				})
			) {
				continue
			}
			try {
				if (await this.releaseCtc(row)) released++
			} catch (error) {
				this.log.warn(
					`CTC release failed for review=${row.id}: ${
						error instanceof Error ? error.message : String(error)
					}`.slice(0, 280)
				)
			}
		}
		return released
	}

	/**
	 * RON-153: send the CTC step emails (originating ENP and principal only). A failed email is
	 * logged and never undoes the state change that triggered it.
	 */
	private async sendCtcStepEmails(step: CtcStep, reviewId: string): Promise<void> {
		try {
			const [row] = await db
				.select()
				.from(documentReviewRequests)
				.where(eq(documentReviewRequests.id, reviewId))
				.limit(1)
			if (!row?.ctcStage) return
			const recipientIds = [row.clientUserId, ...(row.enpUserId ? [row.enpUserId] : [])]
			const people = await db
				.select({ id: users.id, email: users.email })
				.from(users)
				.where(inArray(users.id, recipientIds))
			const emailOf = (id: string | null) => people.find(p => p.id === id)?.email ?? null
			const files = await this.loadOrderedReviewFiles(row.id)
			const file = files[0]
			const fileFeesPhp = files.reduce((sum, f) => sum + (f.feePhp ?? 0), 0)
			const emails = ctcStepEmails(step, {
				reviewId: row.id,
				referenceNo: row.ctcReferenceNo ?? "",
				documentTitle: file?.displayName?.trim() || row.title,
				principalName: await this.loadDisplayName(row.clientUserId),
				principalEmail: emailOf(row.clientUserId),
				enpEmail: emailOf(row.enpUserId),
				feePhp: fileFeesPhp > 0 ? fileFeesPhp : (row.quoteFeePhp ?? null),
				appUrl: publicAppUrl(),
			})
			for (const email of emails) {
				try {
					await this.email.sendTransactional(email.to, email.template, email.vars)
				} catch (error) {
					this.log.warn(
						`CTC ${step} email (${email.template}) failed for review=${row.id}: ${
							error instanceof Error ? error.message : String(error)
						}`.slice(0, 280)
					)
				}
			}
		} catch (error) {
			this.log.warn(
				`CTC ${step} emails failed for review=${reviewId}: ${
					error instanceof Error ? error.message : String(error)
				}`.slice(0, 280)
			)
		}
	}

	/**
	 * RON-149: a CTC whose review closed on another path (quote-shell expiry, legacy rows) still
	 * carrying an open stage is moved to "cancelled", so the principal can request again.
	 */
	async closeStrandedCtcStages(): Promise<number> {
		const closed = await db
			.update(documentReviewRequests)
			.set({ ctcStage: "cancelled", updatedAt: new Date() })
			.where(
				and(
					inArray(documentReviewRequests.ctcStage, [...CTC_CANCELLABLE_STAGES]),
					inArray(documentReviewRequests.status, [...CTC_CLOSED_REVIEW_STATUSES])
				)
			)
			.returning()
		for (const row of closed) this.emitCtcStatus(row, row.status)
		return closed.length
	}

	/**
	 * RON-151: resume paid CTCs whose QuickSign bootstrap never finished (payment confirmed, stage
	 * Paid / Ready, quote still open). Skips anything touched in the last couple of minutes so the
	 * live payment path is not raced.
	 */
	async retryStrandedCtcHandoffs(): Promise<number> {
		const cutoff = new Date(Date.now() - CTC_HANDOFF_RETRY_GRACE_MS)
		const stranded = await db
			.select({ quoteAppointmentId: documentReviewRequests.quoteAppointmentId })
			.from(documentReviewRequests)
			.innerJoin(appointments, eq(appointments.id, documentReviewRequests.quoteAppointmentId))
			.where(
				and(
					eq(documentReviewRequests.ctcStage, "paid_ready"),
					eq(documentReviewRequests.status, "quote_sent"),
					eq(documentReviewRequests.sessionMode, "in_person"),
					eq(appointments.status, "confirmed"),
					lt(documentReviewRequests.updatedAt, cutoff)
				)
			)
			.limit(25)
		let resumed = 0
		for (const row of stranded) {
			if (!row.quoteAppointmentId) continue
			try {
				if (await this.finalizeInPersonQuoteAfterOnlinePayment(row.quoteAppointmentId)) resumed++
			} catch (error) {
				this.log.warn(
					`CTC handoff retry failed for appointment=${row.quoteAppointmentId}: ${
						error instanceof Error ? error.message : String(error)
					}`.slice(0, 280)
				)
			}
		}
		return resumed
	}

	/**
	 * RON-151: stream the certified copy (the sealed PDF of the CTC's QuickSign project) to the
	 * principal or the originating ENP once the request is Certified / Released.
	 */
	async streamCtcCertifiedPdf(
		ctx: QlegalSessionContext | null,
		id: string,
		res: Response,
		opts?: { download?: boolean }
	): Promise<void> {
		const quicksignProjectId = await this.loadReleasedCtcProjectId(ctx, id)
		if (!this.notarizedArchive) {
			throw new ORPCError("NOT_FOUND", { message: CTC_CERTIFIED_COPY_NOT_FOUND_MESSAGE })
		}
		await this.notarizedArchive.streamQuicksignNotarizedPdf(quicksignProjectId, res, {
			download: opts?.download === true,
			quickResolve: true,
		})
	}

	/**
	 * RON-151: the password that opens the sealed certified copy (DocOnChain document password),
	 * for the same viewers who may download it. Null when the PDF has none.
	 */
	async getCtcCertifiedCopyPassword(
		ctx: QlegalSessionContext | null,
		id: string
	): Promise<{ password: string | null }> {
		const quicksignProjectId = await this.loadReleasedCtcProjectId(ctx, id)
		const [project] = await db
			.select({ documentPassword: quicksignProjects.documentPassword })
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, quicksignProjectId))
			.limit(1)
		return { password: project?.documentPassword?.trim() || null }
	}

	/** Principal or originating ENP only, released CTCs only; returns its QuickSign project. */
	private async loadReleasedCtcProjectId(
		ctx: QlegalSessionContext | null,
		id: string
	): Promise<string> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const [row] = await db
			.select({
				id: documentReviewRequests.id,
				ctcStage: documentReviewRequests.ctcStage,
				clientUserId: documentReviewRequests.clientUserId,
				enpUserId: documentReviewRequests.enpUserId,
			})
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, id))
			.limit(1)
		const access = row ? ctcCertifiedCopyAccess(row, ctx.userId) : "not_found"
		if (access === "not_found") {
			throw new ORPCError("NOT_FOUND", { message: CTC_CERTIFIED_COPY_NOT_FOUND_MESSAGE })
		}
		if (access === "not_released") {
			throw new ORPCError("BAD_REQUEST", { message: CTC_CERTIFIED_COPY_NOT_RELEASED_MESSAGE })
		}
		const [file] = await db
			.select({ quicksignProjectId: documentReviewRequestFiles.quicksignProjectId })
			.from(documentReviewRequestFiles)
			.where(and(eq(documentReviewRequestFiles.reviewRequestId, id), activeReviewFileSql()))
			.orderBy(asc(documentReviewRequestFiles.sortOrder))
			.limit(1)
		if (!file?.quicksignProjectId) {
			throw new ORPCError("NOT_FOUND", { message: CTC_CERTIFIED_COPY_NOT_FOUND_MESSAGE })
		}
		return file.quicksignProjectId
	}

	/**
	 * RON-129: the originating ENP sealed the certificate on the fresh copy. Move the request to
	 * Certified / Released and send the short release notice (Mode of Release, Date of Release,
	 * download). The Approval letter is never touched. Returns true only for the call that
	 * released it, so the notice goes out once.
	 */
	private async releaseCtc(row: DocumentReviewRequestRow): Promise<boolean> {
		const releasedAt = new Date()
		const context = await this.loadCtcLetterContext(row, releasedAt)
		const [file] = await this.loadOrderedReviewFiles(row.id)
		const notice = buildCtcReleaseNotice({
			releasedAt,
			referenceNo: context.referenceNo,
			to: context.to,
			documentTitle: file?.displayName?.trim() || row.title,
			downloadUrl: `${publicAppUrl()}/upload-document/${row.id}`,
			signatory: context.signatory,
		})
		const [released] = await db
			.update(documentReviewRequests)
			.set({
				ctcStage: "certified_released",
				ctcReleasedAt: releasedAt,
				ctcReleaseNotice: notice,
				updatedAt: releasedAt,
			})
			.where(
				and(
					eq(documentReviewRequests.id, row.id),
					eq(documentReviewRequests.ctcStage, "paid_ready")
				)
			)
			.returning()
		if (!released) return false
		this.emitCtcStatus(released, released.status)
		try {
			if (notice.to.email.trim()) {
				await this.email.sendTransactional(notice.to.email.trim(), "ctc_release_notice", {
					notice: JSON.stringify(notice),
					reviewUrl: notice.downloadUrl,
				})
			}
		} catch (error) {
			this.log.warn(
				`CTC release notice email failed for review=${row.id}: ${
					error instanceof Error ? error.message : String(error)
				}`.slice(0, 280)
			)
		}
		return true
	}

	private async shapeManyRows(
		rows: (typeof documentReviewRequests.$inferSelect)[],
		opts?: { viewerUserId?: string }
	): Promise<DocumentReviewRequest[]> {
		if (!rows.length) return []

		const viewerUserId = opts?.viewerUserId
		const viewerApprovals = viewerUserId
			? await this.loadAlreadyApprovedReviewIds(
					viewerUserId,
					rows.map(r => r.id)
				)
			: {
					blockedIds: new Set<string>(),
					permanentIds: new Set<string>(),
					reclaimAvailableAtById: new Map<string, string>(),
					declinedIds: new Set<string>(),
					declineReasonById: new Map<string, string>(),
				}
		const viewerBusyWithExclusiveUpload =
			viewerUserId && (await isEnpApproveLimitEnabled())
				? await this.enpAtExclusiveUploadLimit(viewerUserId)
				: false

		const userIds = [
			...new Set(
				rows.flatMap(r => [r.clientUserId, r.enpUserId].filter((id): id is string => Boolean(id)))
			),
		]
		const names = await this.loadDisplayNames(userIds)
		const clientEmails = await this.loadClientEmails(rows.map(r => r.clientUserId))
		const firmEnpIds = new Set<string>()
		const uniqueEnpIds = [
			...new Set(rows.map(row => row.enpUserId).filter((id): id is string => Boolean(id))),
		]
		await Promise.all(
			uniqueEnpIds.map(async enpId => {
				if (await firmSubOrgIdForEnpUser(enpId)) firmEnpIds.add(enpId)
			})
		)
		// Secretary uploads for a client: the secretary activity log records
		// `secretary.createDocumentReview` with the new review id as its target.
		const secretaryUploadedIds = new Set<string>()
		if (rows.map(r => r.id).length > 0) {
			try {
				const auditRows = await db
					.select({ targetId: auditEvents.targetId })
					.from(auditEvents)
					.where(
						and(
							inArray(auditEvents.targetId, rows.map(r => r.id)),
							sql`${auditEvents.payload}->>'procedure' = 'secretary.createDocumentReview'`
						)
					)
				for (const auditRow of auditRows) {
					if (auditRow.targetId) secretaryUploadedIds.add(auditRow.targetId)
				}
			} catch {
				// Best effort: without the log the request reads as a client upload.
			}
		}

		// Send quote payment setup of the assigned ENP, for the ENP or a secretary acting for them.
		const quoteSetupByEnpId = new Map<
			string,
			{ details: DocumentReviewRequest["quoteEnpExternalPaymentDetails"]; paymongo: boolean }
		>()
		if (viewerUserId && uniqueEnpIds.length > 0) {
			const allowedEnpIds: string[] = []
			for (const enpId of uniqueEnpIds) {
				if (
					enpId === viewerUserId ||
					(await secretaryCanActForEnp(viewerUserId, enpId))
				) {
					allowedEnpIds.push(enpId)
				}
			}
			if (allowedEnpIds.length > 0) {
				const detailRows = await db
					.select({
						userId: enpProfiles.userId,
						details: enpProfiles.externalPaymentDetails,
					})
					.from(enpProfiles)
					.where(inArray(enpProfiles.userId, allowedEnpIds))
				const detailsById = new Map(detailRows.map(r => [r.userId, r.details ?? null]))
				for (const enpId of allowedEnpIds) {
					quoteSetupByEnpId.set(enpId, {
						details: detailsById.get(enpId) ?? null,
						paymongo: await this.quotePaymongo.isEnpPaymongoLinked(enpId),
					})
				}
			}
		}

		const policyByEnpId = new Map<string, string>()
		if (uniqueEnpIds.length > 0) {
			const policyRows = await db
				.select({
					userId: enpProfiles.userId,
					paymentCancellationPolicy: enpProfiles.paymentCancellationPolicy,
				})
				.from(enpProfiles)
				.where(inArray(enpProfiles.userId, uniqueEnpIds))
			for (const policyRow of policyRows) {
				const text = policyRow.paymentCancellationPolicy?.trim()
				if (text) policyByEnpId.set(policyRow.userId, text)
			}
		}

		const requestIds = rows.map(r => r.id)
		const fileRows = requestIds.length
			? await db
					.select({
						reviewRequestId: documentReviewRequestFiles.reviewRequestId,
						dmsReference: documentReviewRequestFiles.dmsReference,
						dmsMetadata: documentReviewRequestFiles.dmsMetadata,
						ctcRequestLetter: documentReviewRequestFiles.ctcRequestLetter,
						fileObjectId: documentReviewRequestFiles.fileObjectId,
						displayName: documentReviewRequestFiles.displayName,
						documentType: documentReviewRequestFiles.documentType,
						phDocumentType: documentReviewRequestFiles.phDocumentType,
						documentTypeOther: documentReviewRequestFiles.documentTypeOther,
						clientDocumentType: documentReviewRequestFiles.clientDocumentType,
						purposeOfNotarization: documentReviewRequestFiles.purposeOfNotarization,
						sortOrder: documentReviewRequestFiles.sortOrder,
						notarizationType: documentReviewRequestFiles.notarizationType,
						feePhp: documentReviewRequestFiles.feePhp,
						feeRemarks: documentReviewRequestFiles.feeRemarks,
						edstCount: documentReviewRequestFiles.edstCount,
						edstAmountCentavos: documentReviewRequestFiles.edstAmountCentavos,
						edstAtcCode: documentReviewRequestFiles.edstAtcCode,
						edstStamps: documentReviewRequestFiles.edstStamps,
						signingMode: documentReviewRequestFiles.signingMode,
						clientSigningMode: documentReviewRequestFiles.clientSigningMode,
						clientSigningDetails: documentReviewRequestFiles.clientSigningDetails,
						documentTypeConfirmedAt: documentReviewRequestFiles.documentTypeConfirmedAt,
						signingStatusConfirmedAt: documentReviewRequestFiles.signingStatusConfirmedAt,
						expectedSessionSignerCount: documentReviewRequestFiles.expectedSessionSignerCount,
						sessionSignerRoles: documentReviewRequestFiles.sessionSignerRoles,
						sessionSignerSlots: documentReviewRequestFiles.sessionSignerSlots,
						enpDocumentTypeId: documentReviewRequestFiles.enpDocumentTypeId,
						quicksignProjectId: documentReviewRequestFiles.quicksignProjectId,
						documentKey: documentReviewRequestFiles.documentKey,
						version: documentReviewRequestFiles.version,
						mime: fileObjects.mime,
						sizeBytes: fileObjects.sizeBytes,
						createdAt: documentReviewRequestFiles.createdAt,
						removedAt: documentReviewRequestFiles.removedAt,
						removedReason: documentReviewRequestFiles.removedReason,
					})
					.from(documentReviewRequestFiles)
					.innerJoin(fileObjects, eq(fileObjects.id, documentReviewRequestFiles.fileObjectId))
					.where(inArray(documentReviewRequestFiles.reviewRequestId, requestIds))
					.orderBy(
						asc(documentReviewRequestFiles.sortOrder),
						asc(documentReviewRequestFiles.createdAt)
					)
			: []

		const versionRows = requestIds.length
			? await db
					.select()
					.from(documentReviewFileVersions)
					.where(inArray(documentReviewFileVersions.reviewRequestId, requestIds))
					.orderBy(desc(documentReviewFileVersions.version))
			: []
		const versionsByDocument = new Map<string, DocumentReviewRequest["files"][number]["versions"]>()
		for (const v of versionRows) {
			const key = `${v.reviewRequestId}:${v.documentKey}`
			const list = versionsByDocument.get(key) ?? []
			list.push({
				version: v.version,
				fileObjectId: v.fileObjectId,
				// v1 keeps the original file name (earlier rows were stored as `<name>_v1`).
				displayName:
					v.version === 1
						? (v.displayName?.replace(/_v1(\.[A-Za-z0-9]+)$/i, "$1") ?? null)
						: (v.displayName ?? null),
				uploadedByRole: v.uploadedByRole,
				createdAt: dateToIsoOrEpoch(v.createdAt),
			})
			versionsByDocument.set(key, list)
		}

		const projectIdsForResults = [
			...new Set(fileRows.map(f => f.quicksignProjectId).filter((id): id is string => Boolean(id))),
		]
		const resultRows = projectIdsForResults.length
			? await db
					.select({
						projectId: quicksignProjects.id,
						status: quicksignProjects.status,
						signingMode: quicksignProjects.signingMode,
						appointmentId: quicksignProjects.appointmentId,
						documentFileObjectId: quicksignProjects.documentFileObjectId,
						completedAt: quicksignProjects.completedAt,
						resultFileId: fileObjects.id,
						checksum: fileObjects.sha256,
						size: fileObjects.sizeBytes,
						archivedAt: fileObjects.createdAt,
						enbStatus: appointments.enbSigningStatus,
						appointmentStatus: appointments.status,
					})
					.from(quicksignProjects)
					.innerJoin(
						fileObjects,
						and(
							eq(fileObjects.id, quicksignProjects.notarizedFileObjectId),
							isNull(fileObjects.deletedAt)
						)
					)
					.innerJoin(appointments, eq(appointments.id, quicksignProjects.appointmentId))
					.where(inArray(quicksignProjects.id, projectIdsForResults))
			: []
		const resultsByProject = new Map(resultRows.map(row => [row.projectId, row]))
		// Which documents the signing provider already holds. Costs a few queries per document, so it
		// is only worked out for a single request (the detail page), where the Upload button lives.
		const signingLockedFileIds = new Set<string>()
		if (rows.length === 1 && rows[0]!.status === "approved") {
			const only = rows[0]!
			const appointmentIds = await this.listLinkedAppointmentIds(db, only)
			for (const f of fileRows) {
				const copies = await this.findSigningCopiesOfReviewFile(db, {
					reviewFileObjectId: f.fileObjectId,
					appointmentIds,
					quicksignProjectIds: [f.quicksignProjectId, only.activeQuicksignProjectId],
				})
				if (copies.projects.some(project => project.atProvider)) {
					signingLockedFileIds.add(f.fileObjectId)
				}
			}
		}
		const filesByRequest = new Map<string, DocumentReviewRequest["files"]>()
		const rawFilesByRequest = new Map<
			string,
			{ quicksignProjectId: string | null; sortOrder: number; notarizationType: string | null }[]
		>()
		for (const f of fileRows) {
			const arr = filesByRequest.get(f.reviewRequestId) ?? []
			const sizeBytesNum =
				typeof f.sizeBytes === "number" && Number.isFinite(f.sizeBytes) && f.sizeBytes >= 0
					? Math.floor(f.sizeBytes)
					: 0
			const removed = Boolean(f.removedAt)
			const result = f.quicksignProjectId ? resultsByProject.get(f.quicksignProjectId) : null
			const ready =
				result?.status === "completed" &&
				result.appointmentId &&
				result.size > 0 &&
				/^[a-f0-9]{64}$/.test(result.checksum) &&
				(result.signingMode !== "pre_signed" ||
					result.enbStatus === "completed" ||
					result.appointmentStatus === "ended")
			arr.push({
				documentKey: f.documentKey ?? f.fileObjectId,
				version: f.version ?? 1,
				signingLocked: signingLockedFileIds.has(f.fileObjectId),
				versions:
					versionsByDocument.get(`${f.reviewRequestId}:${f.documentKey ?? f.fileObjectId}`) ?? [],
				notarizedResult: {
					status: ready ? "completed" : "pending",
					fileId: ready ? result!.resultFileId : null,
					appointmentId: ready ? result!.appointmentId : null,
					signingDocumentFileId: ready ? (result!.documentFileObjectId ?? null) : null,
					checksumSha256: ready ? result!.checksum : null,
					sizeBytes: ready ? result!.size : null,
					completedAt: ready ? dateToIsoOrEpoch(result!.completedAt ?? result!.archivedAt) : null,
				},
				fileObjectId: f.fileObjectId,
				dmsReference: f.dmsReference ?? null,
				dmsMetadata: f.dmsMetadata ?? null,
				ctcRequestLetter: shapeCtcRequestLetterSummary(f.ctcRequestLetter),
				displayName: f.displayName ?? null,
				documentType: f.documentType?.trim() || null,
				phDocumentType: f.phDocumentType ?? null,
				documentTypeOther: f.documentTypeOther?.trim() || null,
				clientDocumentType: f.clientDocumentType?.trim() || null,
				purposeOfNotarization: f.purposeOfNotarization?.trim() || null,
				mimeType: f.mime ?? "application/octet-stream",
				sizeBytes: sizeBytesNum,
				sortOrder: f.sortOrder ?? 0,
				notarizationType: f.notarizationType ?? null,
				feePhp: removed || typeof f.feePhp !== "number" ? null : Math.floor(f.feePhp),
				feeRemarks: normalizeFeeRemarks(f.feeRemarks),
				edstCount: normalizeEdstCount(f.edstCount),
				edstStamps: resolveEdstStampsFromRow({
					edstCount: f.edstCount,
					edstAmountCentavos: f.edstAmountCentavos,
					edstAtcCode: f.edstAtcCode,
					edstStamps: f.edstStamps,
				}),
				edstAmountPhp:
					typeof f.edstAmountCentavos === "number" ? Math.floor(f.edstAmountCentavos / 100) : null,
				edstAtcCode: f.edstAtcCode?.trim() || null,
				signingMode: f.signingMode ?? "live",
				clientSigningMode: f.clientSigningMode ?? null,
				clientSigningDetails: readClientSigningDetails(f.clientSigningDetails),
				documentTypeConfirmedAt: dateToIsoOrNull(f.documentTypeConfirmedAt),
				signingStatusConfirmedAt: dateToIsoOrNull(f.signingStatusConfirmedAt),
				expectedSessionSignerCount: f.expectedSessionSignerCount ?? 2,
				sessionSignerRoles:
					f.sessionSignerRoles ?? defaultSessionSignerRoles(f.expectedSessionSignerCount ?? 2),
				sessionSignerSlots: resolveReviewSessionSignerSlots({
					sessionSignerSlots: f.sessionSignerSlots,
					sessionSignerRoles: f.sessionSignerRoles,
					fallbackScheduledAt: dateToIsoOrEpoch(f.createdAt),
				}),
				enpDocumentTypeId: f.enpDocumentTypeId ?? null,
				quicksignProjectId: f.quicksignProjectId ?? null,
				removedAt: f.removedAt ? dateToIsoOrEpoch(f.removedAt) : null,
				removedReason: f.removedReason?.trim() || null,
				createdAt: dateToIsoOrEpoch(f.createdAt),
			})
			filesByRequest.set(f.reviewRequestId, arr)
			if (removed) continue

			const rawArr = rawFilesByRequest.get(f.reviewRequestId) ?? []
			rawArr.push({
				quicksignProjectId: f.quicksignProjectId ?? null,
				sortOrder: f.sortOrder ?? 0,
				notarizationType: f.notarizationType ?? null,
			})
			rawFilesByRequest.set(f.reviewRequestId, rawArr)
		}

		const notarizationCompleteById = await this.resolveNotarizationCompleteByReviewId(
			rows,
			rawFilesByRequest
		)
		const activeIenSigningById = await loadActiveIenSigningByReviewId(rows)
		const pendingEnbSignAppointmentById = await loadPendingEnbSignAppointmentByReviewId(
			rows,
			viewerUserId
		)
		const pendingIenAttestationById = await loadPendingIenAttestationByReviewId(rows, viewerUserId)

		const approvedParentIds = [
			...new Set(
				rows.map(row => row.approvedAppointmentId?.trim()).filter((id): id is string => Boolean(id))
			),
		]
		const childAppointmentRows =
			approvedParentIds.length > 0
				? await db
						.select({
							id: appointments.id,
							parentAppointmentId: appointments.parentAppointmentId,
							scheduledAt: appointments.scheduledAt,
						})
						.from(appointments)
						.where(inArray(appointments.parentAppointmentId, approvedParentIds))
						.orderBy(asc(appointments.scheduledAt), asc(appointments.id))
				: []
		const childIdsByParent = new Map<string, string[]>()
		for (const child of childAppointmentRows) {
			const parentId = child.parentAppointmentId?.trim()
			if (!parentId) continue
			const bucket = childIdsByParent.get(parentId) ?? []
			bucket.push(child.id)
			childIdsByParent.set(parentId, bucket)
		}

		const participantsTimelineById = await loadParticipantsTimelineByReviewId({
			rows: rows.map(row => ({
				id: row.id,
				appointmentPurpose: row.appointmentPurpose ?? null,
				sessionMode: row.sessionMode,
				clientAppearanceMode: row.clientAppearanceMode ?? null,
				hybridParticipants: row.hybridParticipants ?? [],
				clientUserId: row.clientUserId,
				enpUserId: row.enpUserId ?? null,
				approvedAppointmentId: row.approvedAppointmentId ?? null,
			})),
			notarizationCompleteById,
			filesByRequest,
			childIdsByParent,
			names,
			clientEmails,
		})

		const reviewIds = rows.map(r => r.id)
		let offerRows: (typeof documentReviewOffers.$inferSelect)[] = []
		if (reviewIds.length > 0) {
			try {
				offerRows = await db
					.select()
					.from(documentReviewOffers)
					.where(
						and(
							inArray(documentReviewOffers.reviewRequestId, reviewIds),
							inArray(documentReviewOffers.status, ["active", "accepted"])
						)
					)
					.orderBy(desc(documentReviewOffers.createdAt))
			} catch (err) {
				// Missing migration / table must not hang create or list.
				this.log.warn(
					`shapeMany: could not load document_review_offers (${
						err instanceof Error ? err.message : String(err)
					})`
				)
				offerRows = []
			}
		}
		const offerEnpIds = [...new Set(offerRows.map(o => o.enpUserId))]
		for (const enpId of offerEnpIds) {
			if (!names.has(enpId)) {
				names.set(enpId, await this.loadDisplayName(enpId))
			}
		}
		const offersByRequest = new Map<string, DocumentReviewOffer[]>()
		for (const offer of offerRows) {
			const list = offersByRequest.get(offer.reviewRequestId) ?? []
			list.push({
				id: offer.id,
				reviewRequestId: offer.reviewRequestId,
				enpId: offer.enpUserId,
				enpName: names.get(offer.enpUserId) ?? "ENP",
				status: offer.status,
				quoteNotes: offer.quoteNotes,
				quoteSecretaryName: offer.quoteSecretaryName,
				quoteSecretaryPhone: offer.quoteSecretaryPhone,
				quoteProposedSlots: Array.isArray(offer.quoteProposedSlots) ? offer.quoteProposedSlots : [],
				quoteDurationMinutes: offer.quoteDurationMinutes,
				quoteTotalPhp: Math.max(0, Math.floor(offer.totalPhp ?? 0)),
				quoteExternalPaidFeePhp: externalPaidFeeFromPayload(offer.payloadJson),
				enpRecordingRequested: Boolean(offer.enpRecordingRequested),
				createdAt: dateToIsoOrEpoch(offer.createdAt),
				updatedAt: dateToIsoOrEpoch(offer.updatedAt),
			})
			offersByRequest.set(offer.reviewRequestId, list)
		}

		const shaped: DocumentReviewRequest[] = []
		for (const row of rows) {
			const rawFiles = rawFilesByRequest.get(row.id) ?? []
			const files = filesByRequest.get(row.id) ?? []
			const fileFeesPhp = files.reduce((sum, f) => sum + (f.feePhp ?? 0), 0)
			const quoteTotalPhp =
				fileFeesPhp > 0
					? fileFeesPhp
					: typeof row.quoteFeePhp === "number" && row.quoteFeePhp > 0
						? Math.floor(row.quoteFeePhp)
						: 0
			const approvedAppointmentId = row.approvedAppointmentId
			shaped.push({
				id: row.id,
				clientId: row.clientUserId,
				clientName: names.get(row.clientUserId) ?? "Client",
				clientEmail: clientEmails.get(row.clientUserId),
				clientPhone: row.clientPhoneE164 ?? null,
				enpId: row.enpUserId ?? null,
				enpName: row.enpUserId ? (names.get(row.enpUserId) ?? "ENP") : null,
				paymentCancellationPolicy: row.enpUserId
					? (policyByEnpId.get(row.enpUserId) ?? null)
					: null,
				title: row.title,
				note: row.note,
				companyRetainerName: row.companyRetainerName ?? null,
				notarizationType: row.notarizationType,
				sessionMode: row.sessionMode,
				signingMode: row.signingMode,
				appointmentPurpose: row.appointmentPurpose ?? "notarization",
				clientAppearanceMode: resolveClientAppearanceModeForSession({
					sessionMode: row.sessionMode,
					preferred: row.clientAppearanceMode,
				}),
				hybridParticipants: row.hybridParticipants ?? [],
				hybridSetupConfirmedAt: row.hybridSetupConfirmedAt?.toISOString() ?? null,
				hybridSetupLockedAt: row.hybridSetupLockedAt?.toISOString() ?? null,
				detailsReviewedAt: row.detailsReviewedAt?.toISOString() ?? null,
				clientRecordingRequested: row.clientRecordingRequested ?? false,
				enpRecordingRequested: row.enpRecordingRequested ?? false,
				// Declining ENP keeps Declined history while the shared open-pool row stays `open`.
				status: viewerApprovals.declinedIds.has(row.id) ? "rejected" : row.status,
				proposedSlots: Array.isArray(row.proposedSlots) ? row.proposedSlots : [],
				clientTimeDecision: row.quoteClientTimeDecision ?? "no_client_time",
				reviewerProposedSlot: dateToIsoOrNull(row.quoteReviewerProposedSlot),
				legalSpecializations: Array.isArray(row.legalSpecializations)
					? row.legalSpecializations
					: [],
				clientDisclaimerAcceptedAt: dateToIsoOrNull(row.clientDisclaimerAcceptedAt),
				lawyerAcknowledgmentAcceptedAt: dateToIsoOrNull(row.lawyerAcknowledgmentAcceptedAt),
				rejectionReason: viewerApprovals.declinedIds.has(row.id)
					? (viewerApprovals.declineReasonById.get(row.id) ?? row.rejectionReason)
					: row.rejectionReason,
				requiresCtcDecision: reviewRequiresCtcDecision(row, files),
				ctcDecision: shapeCtcDecision(row),
				ctc: shapeCtcRequest(row),
				declineReason: row.declineReason,
				quoteSentAt: dateToIsoOrNull(row.quoteSentAt),
				quoteExpiresAt: dateToIsoOrNull(row.quoteExpiresAt),
				quoteVatApplied: row.quoteVatApplied,
				quoteNotes: row.quoteNotes,
				quoteSecretaryName: row.quoteSecretaryName,
				quoteSecretaryPhone: row.quoteSecretaryPhone,
				quoteProposedSlots: Array.isArray(row.quoteProposedSlots) ? row.quoteProposedSlots : [],
				requiresQuoteAvailabilitySlots:
					Boolean(row.enpUserId && firmEnpIds.has(row.enpUserId)) &&
					(row.appointmentPurpose ?? "notarization") === "notarization",
				quoteScheduledAt: dateToIsoOrNull(row.quoteScheduledAt),
				quoteMeetingAddress: row.quoteMeetingAddress ?? null,
				quoteDurationMinutes: row.quoteDurationMinutes,
				quoteFeePhp: row.quoteFeePhp,
				quoteFeeRemarks: normalizeFeeRemarks(row.quoteFeeRemarks),
				quoteExternalPaidFeePhp:
					typeof row.quoteExternalPaidFeePhp === "number" && row.quoteExternalPaidFeePhp > 0
						? row.quoteExternalPaidFeePhp
						: null,
				quoteBillingCompanyId: row.quoteBillingCompanyId ?? null,
				quotePaymentChannel: row.quotePaymentChannel ?? null,
				quoteTotalPhp: quoteTotalPhp > 0 ? quoteTotalPhp : null,
				quoteAppointmentId: row.quoteAppointmentId,
				approvedAppointmentId,
				childAppointmentIds: approvedAppointmentId
					? (childIdsByParent.get(approvedAppointmentId) ?? [])
					: [],
				approvedPath: row.approvedPath ?? null,
				activeQuicksignProjectId: row.activeQuicksignProjectId ?? null,
				quicksignQueue: await this.buildQuicksignQueueForReview(row, rawFiles),
				activeIenSigning: activeIenSigningById.get(row.id) ?? null,
				pendingIenAttestation: pendingIenAttestationById.get(row.id) ?? null,
				pendingEnbSignAppointmentId: pendingEnbSignAppointmentById.get(row.id) ?? null,
				notarizationComplete: notarizationCompleteById.get(row.id) ?? false,
				participantsTimeline: participantsTimelineById.get(row.id) ?? [],
				expectedSessionSignerCount: row.expectedSessionSignerCount ?? 2,
				sessionSignerRoles: row.sessionSignerRoles ?? defaultSessionSignerRoles(),
				sessionSignerSlots: resolveReviewSessionSignerSlots({
					sessionSignerSlots: row.sessionSignerSlots,
					sessionSignerRoles: row.sessionSignerRoles,
					fallbackScheduledAt:
						dateToIsoOrNull(row.quoteScheduledAt) ?? dateToIsoOrEpoch(row.createdAt),
				}),
				uploadLimitMb: normalizeDocumentUploadLimitMb(row.uploadLimitMb),
				offersOpenUntil: dateToIsoOrNull(row.offersOpenUntil),
				offers: offersByRequest.get(row.id) ?? [],
				clientAcceptedEnpAt: dateToIsoOrNull(row.clientAcceptedEnpAt),
				alreadyApprovedByViewer: viewerApprovals.blockedIds.has(row.id),
				declinedByViewer: viewerApprovals.declinedIds.has(row.id),
				viewerDeclineReason: viewerApprovals.declineReasonById.get(row.id) ?? null,
				reclaimAvailableAt: viewerApprovals.reclaimAvailableAtById.get(row.id) ?? null,
				viewerBusyWithExclusiveUpload,
				claimToken: viewerUserId === row.clientUserId ? (row.claimToken ?? null) : null,
				signerAdmissionMode: row.signerAdmissionMode ?? DEFAULT_SIGNER_ADMISSION_MODE,
				initiatedBy: row.initiatedBy ?? "client",
				uploadedOnBehalfOfClient:
					row.initiatedBy === "enp" || secretaryUploadedIds.has(row.id),
				...(row.enpUserId && quoteSetupByEnpId.has(row.enpUserId)
					? {
							quoteEnpExternalPaymentDetails:
								quoteSetupByEnpId.get(row.enpUserId)!.details ?? null,
							quoteEnpPaymongoEnabled: quoteSetupByEnpId.get(row.enpUserId)!.paymongo,
						}
					: {}),
				directEnpUserId: row.directEnpUserId ?? null,
				respondedAt: dateToIsoOrNull(row.respondedAt),
				files: filesByRequest.get(row.id) ?? [],
				createdAt: dateToIsoOrEpoch(row.createdAt),
				updatedAt: dateToIsoOrEpoch(row.updatedAt),
			})
		}
		return shaped
	}
}
