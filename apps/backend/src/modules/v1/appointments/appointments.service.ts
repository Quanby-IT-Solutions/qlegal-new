import { forwardRef, Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common"
import { createHash, randomBytes, timingSafeEqual } from "node:crypto"
import { ORPCError } from "@orpc/server"
import {
	and,
	asc,
	count,
	desc,
	eq,
	gt,
	inArray,
	isNotNull,
	isNull,
	like,
	lte,
	ne,
	notExists,
	notInArray,
	or,
	sql,
} from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"

import {
	appointmentSupportsIenSigning,
	areSignerSchedulesShared,
	canAccessRenSessionRecording,
	CLIENT_RESCHEDULE_CHECKOUT_MESSAGE,
	CLIENT_RESCHEDULE_FEE_PHP,
	clientRescheduleRequiresFee,
	CONSULTATION_BOOKING_HOLD_MINUTES,
	earliestSessionSignerScheduledAt,
	ENP_CANCEL_REASON_OPTIONS,
	ENP_NO_SHOW_CANCEL_REASON,
	formatQuotePaymentWindow,
	inferSessionSigningModeFromRoles,
	nonEnpSessionSignerSlots,
	normalizeAppointmentCancelReasonCode,
	normalizeEdstCount,
	normalizeFeeRemarks,
	normalizePersistedCancelReasonCode,
	persistedEdstQuote,
	persistedNotarialQuoteFeeRemarks,
	quoteRequiresClientPayment,
	resolveClientAppearanceModeForSession,
	resolveQuotedFeeAndEdst,
	resolveQuoteExternalPaidFeePhp,
	rolesFromSessionSignerSlots,
	sessionUsesVideoMeeting,
	syncEnpScheduledAtFromNonEnpSigners,
	TOKEN_PHP_PER_TOKEN,
	validAppointmentCancellationReason,
	validateNotarialFeeRemarks,
	validateSessionSignerSlotsForReschedule,
	WAIVED_FEE_PLATFORM_BALANCE_MESSAGE,
	type AcceptBookingQuote,
	type Appointment,
	type AppointmentAttachment,
	type AppointmentBookedDocumentType,
	type AppointmentEdstDocument,
	type AppointmentEdstDocumentsResponse,
	type AppointmentListResponse,
	type AppointmentReassignmentProposal,
	type AppointmentStatusCounts,
	type BookingQuotePaymentStatus,
	type CancelAppointment,
	type CreateAppointment,
	type CreateBookingQuotePaymentResult,
	type CreateMeetingPaymentResult,
	type DecideAppointmentReassignmentInput,
	type DeclineBookingQuote,
	type DirectorySearchInput,
	type EnpDocumentTypeOverview,
	type ExternalPaymentDetails,
	type ExternalQuotePaymentProofUrl,
	type FinalizeSecretaryCancellationInput,
	type GetMyEnpAvailabilityInput,
	type GetMyEnpAvailabilityResult,
	type ListAppointmentsInput,
	type ListEnpBusyHoldsInput,
	type ListEnpBusyHoldsResult,
	type ListEnpOpenSlotsInput,
	type ListEnpOpenSlotsResult,
	type ListMyEnpBusyHoldsInput,
	type ListMyEnpBusyHoldsResult,
	type ListPendingPrincipalIenQuicksignResponse,
	type MeetingFeeBreakdown,
	type MeetingPaymentBrands,
	type MeetingPaymentStatus,
	type MeetingRecording,
	type NotaryDirectoryEntry,
	type RejectExternalQuotePayment,
	type RescheduleConsultation,
	type RescheduleIenSignerSlots,
	type RescheduleRenSignerSlots,
	type ResolvedBookingInvite,
	type SelectBookingQuotePaymentChannel,
	type SendBookingQuote,
	type SessionSignerSlot,
	type SetQuotePaymentDeadline,
	type SigningScreenShareStatus,
	type SubmitExternalQuotePayment,
	type UpdateAppointmentDocumentEdst,
	type UpdateMyEnpAvailability,
	type UpdateMyEnpAvailabilityResult,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointmentDocumentTypes,
	appointmentReassignmentProposals,
	appointments,
	clientProfiles,
	clientTokenLedger,
	documentReviewRequestFiles,
	documentReviewRequests,
	enpDocumentTypes,
	enpProfiles,
	fileObjects,
	livekitParticipantSessions,
	meetingEnbSignatureRequests,
	meetingExtensionRequests,
	meetingSignatureRequests,
	meetingSigningScreenShareAcknowledgments,
	paymentIntents,
	paymentRefundRequests,
	quicksignProjects,
	quicksignSigners,
	registryActs,
	secretarySubOrgMemberships,
	sessionRoomGuestInvites,
	sessionRoomGuests,
	sessionRooms,
	subOrgs,
	users,
	userWorkspacePresence,
} from "@repo/db/schema"

import { createDoconchainProjectWithEnbStamp } from "@/services/doconchain/create-doconchain-project-with-enb-stamp"
import {
	DoconchainProjectProvisionService,
	resolveDoconchainDocumentPassword,
} from "@/services/doconchain/doconchain-project-provision.service"
import { appointmentIcsAttachment } from "@/services/email/appointment-ics"
import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { NotarizedPdfDeliveryService } from "@/services/email/notarized-pdf-delivery.service"
import {
	isTlpeBrandUnavailableOnTestApi,
	tlpeBrandUnavailableMessage,
} from "@/services/tlpe/tlpe-brand-availability"
import { tlpeMeetingPaymentCallbackUrl } from "@/services/tlpe/tlpe-callback-url"
import { trySyncPaymentIntentFromTlpe } from "@/services/tlpe/tlpe-intent-sync"
import { resolveTlpePaymentOption } from "@/services/tlpe/tlpe-options"
import {
	extractTlpeTransactionIdFromCheckoutUrl,
	resolveTlpeCheckoutExternalId,
} from "@/services/tlpe/tlpe-sync-transaction-ids"
import { TlpeService } from "@/services/tlpe/tlpe.service"
import {
	isVisaClickToPaySelection,
	VISA_CLICK_TO_PAY_CODE,
	VISA_CLICK_TO_PAY_LABEL,
} from "@/services/visa-src/visa-click-to-pay-brand"
import { VisaSrcService } from "@/services/visa-src/visa-src.service"
import { assertNotarialActForNewWork } from "@/common/notarial/retired-notarial-requests"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { onQuicksignSealed } from "@/common/signing/quicksign-sealed-listeners"
import { defaultSigningProviderForNewProjects } from "@/common/signing/default-signing-provider"
import type { V1Inputs } from "@/config/contract-types"
import { env, publicAppUrl } from "@/config/env.config"
import { tryReserveEnbEntriesForPaidQuote } from "@/modules/v1/registry/lib/reserve-enb-on-quote-paid"
import { enpInSecretaryOrg } from "@/modules/v1/secretary/lib/enp-in-secretary-org"
import {
	findSignerSlotScheduledAt,
	isSignerScheduleWindowOpen,
} from "@/modules/v1/sessions/lib/signer-schedule-window"
import {
	assertSameFirmOrIndependent,
	enterprisePoolFirmIds,
	FIRM_PAIRING_MESSAGE,
	firmSubOrgIdForDirectoryViewer,
	firmSubOrgIdForEnpUser,
	jobPairingStamp,
	reassignedJobStamp,
	reviewStampFromReplacement,
} from "@/modules/v1/sub-orgs/lib/firm-scope"
import { dateToIsoOrEpoch } from "@/utils/safe-timestamp"

import { resolveClientIsInPhilippinesFromUploadAudit } from "../sessions/lib/upload-location-guard"
import { assertEnpCommissionAllowsNotarialActs } from "../auth-profile/lib/assert-enp-commission-active"
import { assertGovernmentIdAllowsNotarialActs } from "../auth-profile/lib/assert-government-id-allows-notarial-acts"
import {
	assertAppointmentNotarizationNotFrozen,
	isNotarialAppointment,
} from "../auth-profile/lib/assert-notarization-not-frozen"
import { assertProfileKycVerified } from "../auth-profile/lib/assert-profile-kyc-verified"
import { ClientBillingService } from "../client-billing/client-billing.service"
import type { DocumentReviewRequestsService } from "../document-review-requests/document-review-requests.service"
import { tryFinalizeDocumentReviewAfterQuotePayment } from "../document-review-requests/lib/finalize-document-review-quote-payment"
import {
	assertQuoteAppointmentHybridSetupConfirmed,
	quoteAppointmentAwaitingHybridConfirmation,
} from "../document-review-requests/lib/hybrid-setup-payment-gate"
import { EnpDocumentTypesService } from "../enp-document-types/enp-document-types.service"
import { EnpPresenceService } from "../events/enp-presence.service"
import { EventsService } from "../events/events.service"
import { isOnlineInWorkspace } from "../events/lib/enp-presence"
import { FilesService } from "../files/files.service"
import { GoogleCalendarService } from "../google-calendar/google-calendar.service"
import { IenAttestationService } from "../ien-attestation/ien-attestation.service"
import { MessagesService } from "../messages/messages.service"
import {
	buildPaymentCaptureUpdate,
	settlementFieldsForApi,
} from "../payments/lib/payment-settlement"
import { verifyGatewayOwnsIntentOrReject } from "../payments/lib/verify-gateway-owns-intent"
import { PaymentRefundService } from "../payments/payment-refund.service"
import { assertNotarizeModuleEnabled } from "../platform-modules/lib/notarize-module"
import { assertPaymentsModuleEnabled } from "../platform-modules/lib/payments-module"
import { cancelIenReviewRequestsForProjects } from "../quicksign/lib/cancel-ien-review-requests"
import { cancelMeetingReviewRequestsForAppointment } from "../quicksign/lib/cancel-meeting-review-requests"
import { resolveQuicksignSigningModeFromReview } from "../quicksign/lib/resolve-quicksign-signing-mode"
import {
	appointmentUploaderIsRequesterOnly,
	reviewFileSigningModeForAppointmentFile,
} from "../quicksign/lib/review-file-signing-mode"
import {
	esnappedInvoiceSummary,
	QuoteEinvoiceService,
} from "../quote-einvoice/quote-einvoice.service"
import {
	assertCanConfirmExternalPayment,
	externalIntentMetadata,
	externalPaymentBrandLabel,
	externalQuotePaymentSummary,
	isExternalPaymentIntent,
} from "../quote-external-payment/external-quote-payment-state"
import { QuoteExternalPaymentService } from "../quote-external-payment/quote-external-payment.service"
import { QuotePaymongoService } from "../quote-paymongo/quote-paymongo.service"
import type { RegistryService } from "../registry/registry.service"
import {
	secretaryCanActForEnp,
	secretaryCanViewForEnp,
} from "../secretary/lib/secretary-can-act-for-enp"
import {
	canPrepareMeetingSigning,
	MEETING_SIGNING_PREP_WINDOW_MESSAGE,
} from "../sessions/lib/can-prepare-meeting-signing"
import { enpLivekitSpanCondition } from "../sessions/lib/enp-meeting-presence"
import {
	guestInviteeAppointmentExists,
	isGuestInviteeForAppointment,
	listGuestInvitesForUser,
} from "../sessions/lib/guest-invite-for-user"
import { isMeetingSigningParticipant } from "../sessions/lib/is-assigned-meeting-signer"
import { isSessionRoomGuestForAppointment } from "../sessions/lib/is-session-room-guest"
import type { MeetingEnbSigningService } from "../sessions/meeting-enb-signing.service"
import type { SessionsService } from "../sessions/sessions.service"
import { TokensService, type PreparedSessionCharge } from "../tokens/tokens.service"
import {
	CLIENT_NO_SHOW_CANCEL_REASON,
	clientNoShowCancelBlockedReason,
} from "../wallet/lib/client-no-show-fee"
import { WalletService } from "../wallet/wallet.service"
import {
	aggregateDocumentTypeOverview,
	mergeDocumentTypeOverviews,
} from "./lib/aggregate-document-type-overview"
import {
	listAppointmentEdstDocuments,
	updateAppointmentDocumentEdst,
} from "./lib/appointment-edst-documents"
import { canViewAppointmentAsUsageOperator } from "./lib/appointment-operator-read-access"
import { assertEnpCanNotarize } from "./lib/assert-enp-can-notarize"
import { bookingClientBelongsToMeeting } from "./lib/booking-client-in-split-child"
import {
	bookingQuoteCashAllowed,
	bookingQuoteRequiresOnlinePayment,
	bookingSettlesOutsidePlatform,
	meetingBaseFeeSettledAsPaid,
	meetingOnPlatformAmountDuePhp,
	meetingStartRequiresOnlinePaymentCoverage,
} from "./lib/booking-quote-payment"
import { resolveClientSelectableQuoteChannels as listClientSelectableQuoteChannels } from "./lib/booking-quote-client-channels"
import { findCtcReviewForQuoteAppointment } from "../document-review-requests/lib/ctc-quote-appointment"
import { CTC_CASH_ACCEPT_BLOCKED_MESSAGE } from "../document-review-requests/lib/ctc-paid-ready-payment"
import { canClientCancelAppointment } from "./lib/can-client-cancel-appointment"
import {
	canEnpCancelAppointment,
	enpCancelBlockedReason,
	NOTARIZATION_COMPLETE_CANCEL_BLOCKED_REASON,
	notarizationCompleteBlocksCancel,
} from "./lib/can-enp-cancel-appointment"
import { completedAppointmentForOverviewWhere } from "./lib/completed-appointment-for-overview"
import { computeCanStart, formatRenMeetingStartBlockedMessage } from "./lib/compute-can-start"
import { tryConfirmAppointmentAfterOnlineBookingPayment } from "./lib/confirm-booking-quote-payment"
import {
	assertNotarizationSlotsOpen,
	filterBookedForNotarizationLane,
	loadBookedHoldsForOpenSlots,
} from "./lib/consultation-slot-holds"
import {
	buildDirectoryFirmScopeClause,
	buildDirectoryKindSelect,
	buildDirectorySearchWhereClause,
	resolveDirectoryFirmAudience,
} from "./lib/directory-search-filters"
import {
	effectiveAvailabilityForOpenSlots,
	normalizeAvailabilityMap,
	normalizeWeeklyAvailability,
	resolveOpenSlotSchedule,
	toDateKeyInTimeZone,
} from "./lib/enp-availability"
import {
	readEnpAvailabilityRecord,
	writeEnpAvailabilityRecord,
} from "./lib/enp-availability-record"
import {
	buildEnpBusyHoldIntervals,
	defaultBusyHoldsTimeZone,
	manilaDateKeyWindowMs,
} from "./lib/enp-busy-holds"
import {
	ENP_OPEN_SLOT_DURATION_MINUTES,
	generateEnpOpenSlots,
	resolveEnpOpenSlotsTimeZone,
	resolveOpenSlotsWindow,
	type BookedHold,
	type BusyPeriod,
} from "./lib/enp-open-slots"
import { resolveAppointmentQuoteVatApplied, resolveEnpQuoteVatApplied } from "./lib/enp-quote-vat"
import { isNotarizationActInstrumentLabel } from "./lib/known-document-instruments"
import { decideMeetingDcPasswordAction } from "./lib/meeting-dc-password-action"
import { assertMeetingParticipantAccess } from "./lib/meeting-participation"
import {
	computeCashMeetingPaymentBreakdown,
	computeMeetingPaymentBreakdown,
	computeTokensMeetingPaymentBreakdown,
	estimateQuoteAppointmentQreditsConsumed,
} from "./lib/meeting-payment-breakdown"
import {
	intentPaidWithSavedPaymentCreditPhp,
	loadAppliedSavedPaymentCreditsByAppointmentIds,
	loadReleasedPaymentCreditsByAppointmentIds,
} from "./lib/meeting-payment-credit"
import {
	expectedMeetingChargePhp,
	isMeetingCheckoutAmountStale,
} from "./lib/meeting-payment-credit.utils"
import type { MeetingBookingPaymentMethod } from "./lib/meeting-payment-gates"
import {
	getMeetingPaymentProvider,
	isMeetingPaymentProviderConfigured,
	meetingPaymentProviderLabel,
	renMeetingSessionDevSimulateEnabled,
	type MeetingPaymentProviderName,
} from "./lib/meeting-payment-provider"
import {
	formatExtensionBlockDurationPhrase,
	resolveMeetingTimeExtensionPolicy,
	type MeetingTimeExtensionPolicy,
} from "./lib/meeting-time-extension"
import { resolveRecordingAccessUntil } from "./lib/recording-access-extension-state"
import {
	confirmedExtensionAnnouncement,
	guestMeetingTimeBlockPayload,
	meetingTimeRecipientIds,
	renSessionNotarizationComplete,
	type RenNotarizationDocument,
} from "./lib/ren-extension-request"
import { analyzeRenLiveReschedule } from "./lib/ren-live-reschedule"
import {
	applyRenMeetingExtensionFee,
	extensionPhpFromSessionTimeLedgerMetadata,
	isRenMeetingExtensionPayment,
	REN_MEETING_EXTENSION_DECISION_MS,
	renExtensionAmountStillOwedPhp,
	withRenMeetingExtensionMetadata,
} from "./lib/ren-meeting-extension"
import {
	isRenNotarizedEnpLeftEligible,
	REN_NOTARIZED_ENP_LEFT_MS,
} from "./lib/ren-notarized-enp-left"
import { renRescheduleLeftoverMinutes } from "./lib/ren-reschedule-leftover-minutes"
import {
	REN_RESCHEDULE_ALL_DOCUMENTS_SIGNED_MESSAGE,
	renRescheduleBlockedByCompletedSigning,
} from "./lib/ren-reschedule-signing-complete"
import { renRescheduleTopologyError } from "./lib/ren-reschedule-topology"
import {
	changedSessionSignerSlotIndexes,
	earliestOpenSessionSignerScheduledAt,
	formatIenScheduleLabel,
	meetingRoleFromSessionSlotRole,
	rescheduleSignedSignerSlotError,
	sessionSignerSlotsSignedFlags,
	sessionSlotRoleOccurrenceIndex,
	sessionSlotRolesMatch,
} from "./lib/reschedule-ien-signer-slots"
import { resolveAppointmentListQuoteTotalPhp } from "./lib/resolve-appointment-list-quote-total"
import { resolveInstrumentDocumentType } from "./lib/resolve-instrument-document-type"
import { resolveMeetingSessionFeeTotal } from "./lib/resolve-meeting-session-fee-total"
import { resolveUploadLimitMbForAppointment } from "./lib/resolve-upload-limit-mb"
import { loadReviewRequestTitleForAppointment } from "./lib/review-request-instrument-title"
import {
	DETAILS_REVIEW_REQUIRED_MESSAGE,
	EDST_SESSION_START_BLOCKED_MESSAGE,
	sessionStartBlockedByIncompleteEdst,
	sessionStartBlockedByUnreviewedDetails,
} from "./lib/session-details-review-gate"
import {
	applyClientRescheduleSchedule,
	clientRescheduleKey,
	type ClientRescheduleMetadata,
} from "./lib/settle-client-reschedule"
import {
	meetingSignatureOrderUpdatesFromSchedules,
	meetingSignatureScheduleUpdatesFromSlots,
	withMergedMeetingSignatureSchedules,
} from "./lib/sync-meeting-signature-schedules-from-slots"
import { RecordingAccessExtensionService } from "./recording-access-extension.service"

// Lazy require to break circular value dependencies at module evaluation time.
// The forwardRef closures run at DI-resolution time, after modules have finished loading.

const getSessionsService = () =>
	require("../sessions/sessions.service").SessionsService as typeof SessionsService

const getMeetingEnbSigningService = () =>
	require("../sessions/meeting-enb-signing.service")
		.MeetingEnbSigningService as typeof MeetingEnbSigningService

const getRegistryService = () =>
	require("../registry/registry.service").RegistryService as typeof RegistryService

const getDocumentReviewRequestsService = () =>
	require("../document-review-requests/document-review-requests.service")
		.DocumentReviewRequestsService as typeof DocumentReviewRequestsService

function sha256Hex(value: string): string {
	return createHash("sha256").update(value, "utf8").digest("hex")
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

function computeCanRejoin(status: (typeof appointments.$inferSelect)["status"]): boolean {
	return status === "in_session"
}

function splitDisplayName(name: string): { firstName: string; lastName: string } {
	const trimmed = name.trim()
	const parts = trimmed.split(/\s+/).filter(Boolean)
	if (parts.length === 0) return { firstName: "Client", lastName: "." }
	if (parts.length === 1) return { firstName: parts[0]!, lastName: "." }
	return { firstName: parts[0]!, lastName: parts.slice(1).join(" ") }
}

function fileNameFromS3Key(key: string): string {
	const parts = key.split("/")
	return parts[parts.length - 1] ?? key
}

/** Matches {@link RegistryService} `parseFeesFromDescription` for notarial book entries. */
function meetingQuickSignDescription(documentType: string, feePhp?: number): string {
	const base = `Meeting · ${documentType}`
	if (feePhp !== undefined && feePhp > 0) return `${base} | Fees: PHP ${feePhp}`
	return base
}

type MeetingNotarizationType =
	| "acknowledgment"
	| "jurat"
	| "oath_affirmation"
	| "copy_certification"
	| "signature_witnessing"
	| "inspection_request"
	| "reproduction_request"

type GetSigningScreenShareStatusInput = V1Inputs["appointment"]["getSigningScreenShareStatus"]
type AcknowledgeSigningScreenShareInput = V1Inputs["appointment"]["acknowledgeSigningScreenShare"]

function meetingSignatureRoleForScreenShare(
	role: GetSigningScreenShareStatusInput["signerRole"]
): "notary" | "principal" | "witness" {
	if (role === "enp" || role === "notary") return "notary"
	return role
}

function resolveMeetingNotarizationType(value: string | null | undefined): MeetingNotarizationType {
	const snake = value?.trim().toLowerCase().replace(/-/g, "_") ?? ""
	switch (snake) {
		case "acknowledgment":
		case "jurat":
		case "oath_affirmation":
		case "copy_certification":
		case "signature_witnessing":
		case "inspection_request":
		case "reproduction_request":
			return snake
		default:
			return "acknowledgment"
	}
}

@Injectable()
export class AppointmentsService implements OnModuleInit, OnModuleDestroy {
	private readonly log = new Logger(AppointmentsService.name)
	private unsubscribeQuicksignSealed: (() => void) | null = null

	constructor(
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter,
		private readonly events: EventsService,
		@Inject(forwardRef(() => getRegistryService()))
		private readonly registry: InstanceType<ReturnType<typeof getRegistryService>>,
		private readonly files: FilesService,
		private readonly enpDocTypes: EnpDocumentTypesService,
		private readonly doconchainProvision: DoconchainProjectProvisionService,
		private readonly tlpe: TlpeService,
		private readonly visaSrc: VisaSrcService,
		private readonly paymentRefunds: PaymentRefundService,
		private readonly wallet: WalletService,
		private readonly tokens: TokensService,
		@Inject(forwardRef(() => getDocumentReviewRequestsService()))
		private readonly documentReviewRequests: InstanceType<
			ReturnType<typeof getDocumentReviewRequestsService>
		>,
		@Inject(forwardRef(() => getSessionsService()))
		private readonly sessions: SessionsService,
		@Inject(forwardRef(() => getMeetingEnbSigningService()))
		private readonly meetingEnbSigning: InstanceType<
			ReturnType<typeof getMeetingEnbSigningService>
		>,
		private readonly messages: MessagesService,
		private readonly ienAttestation: IenAttestationService,
		private readonly googleCalendar: GoogleCalendarService,
		private readonly quoteEinvoice: QuoteEinvoiceService,
		private readonly notarizedPdfDelivery: NotarizedPdfDeliveryService,
		private readonly quoteExternalPayment: QuoteExternalPaymentService,
		private readonly quotePaymongo: QuotePaymongoService,
		private readonly clientBilling: ClientBillingService,
		private readonly enpPresence: EnpPresenceService,
		private readonly recordingAccessExtensions: RecordingAccessExtensionService
	) {}

	/**
	 * After an IEN QSign seal commits, end the linked appointment when the book is ready.
	 * Without this, the room stays `in_session`, Cancel stays visible, and clients cannot
	 * treat the upload as finished even though the sealed PDF and ENB act already exist.
	 */
	onModuleInit(): void {
		this.unsubscribeQuicksignSealed = onQuicksignSealed(projectIds =>
			this.endIenAppointmentsAfterQuicksignSeal(projectIds)
		)
	}

	onModuleDestroy(): void {
		this.unsubscribeQuicksignSealed?.()
		this.unsubscribeQuicksignSealed = null
	}

	private async endIenAppointmentsAfterQuicksignSeal(
		projectIds: readonly string[]
	): Promise<void> {
		const ids = [...new Set(projectIds.filter(id => typeof id === "string" && id.length > 0))]
		if (ids.length === 0) return

		const rows = await db
			.select({
				id: quicksignProjects.id,
				status: quicksignProjects.status,
				appointmentId: quicksignProjects.appointmentId,
				enpUserId: quicksignProjects.enpUserId,
			})
			.from(quicksignProjects)
			.where(inArray(quicksignProjects.id, ids))

		const seenAppointments = new Set<string>()
		for (const row of rows) {
			if (row.status !== "completed") continue
			const appointmentId = row.appointmentId?.trim()
			if (!appointmentId || seenAppointments.has(appointmentId)) continue
			seenAppointments.add(appointmentId)
			try {
				const ended = await this.completeIenQuicksignAppointmentForNotarialBook(
					appointmentId,
					row.enpUserId
				)
				if (!ended) {
					this.log.debug(
						`IEN QuickSign seal for project ${row.id}: appointment ${appointmentId} not ended yet (readiness deferred)`
					)
				}
			} catch (error) {
				const msg = error instanceof Error ? error.message : String(error)
				this.log.warn(
					`IEN QuickSign seal for project ${row.id}: could not publish appointment ${appointmentId}: ${msg}`.slice(
						0,
						400
					)
				)
			}
		}
	}

	private enqueueIndependentEnpCalendarSync(appointmentId: string): void {
		void this.googleCalendar.enqueueEnpAppointmentSync(appointmentId).catch(() => undefined)
	}

	/** Mark QuickSign rows completed when every assigned signer has signed (principal Signed page). */
	private async markQuicksignProjectsCompletedWhenMeetingEnds(
		appointmentId: string,
		enpUserId: string
	): Promise<void> {
		const docRows = await db
			.select({ fileObjectId: appointmentDocuments.fileObjectId })
			.from(appointmentDocuments)
			.where(eq(appointmentDocuments.appointmentId, appointmentId))

		const now = new Date()
		for (const doc of docRows) {
			const sigRows = await db
				.select({ status: meetingSignatureRequests.status })
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, appointmentId),
						eq(meetingSignatureRequests.documentFileObjectId, doc.fileObjectId)
					)
				)
			if (!sigRows.length) continue
			if (!sigRows.every(r => r.status === "signed")) continue

			await db
				.update(quicksignProjects)
				.set({ status: "completed", completedAt: now, updatedAt: now })
				.where(
					and(
						eq(quicksignProjects.enpUserId, enpUserId),
						eq(quicksignProjects.documentFileObjectId, doc.fileObjectId),
						ne(quicksignProjects.status, "completed")
					)
				)
		}

		await this.scheduleNotarizedPdfDeliveryForMeeting(appointmentId, enpUserId)
	}

	/**
	 * Ensure sealed-PDF email delivery is armed for every completed document on this meeting.
	 * Safe to call repeatedly — delivery service is idempotent until notarizedPdfEmailedAt is set.
	 */
	private async scheduleNotarizedPdfDeliveryForMeeting(
		appointmentId: string,
		enpUserId: string
	): Promise<void> {
		const docRows = await db
			.select({ fileObjectId: appointmentDocuments.fileObjectId })
			.from(appointmentDocuments)
			.where(eq(appointmentDocuments.appointmentId, appointmentId))

		const fileIds = docRows.map(d => d.fileObjectId).filter(Boolean)
		if (fileIds.length === 0) return

		const projects = await db
			.select({
				id: quicksignProjects.id,
				status: quicksignProjects.status,
				notarizedPdfEmailedAt: quicksignProjects.notarizedPdfEmailedAt,
			})
			.from(quicksignProjects)
			.where(
				and(
					eq(quicksignProjects.enpUserId, enpUserId),
					inArray(quicksignProjects.documentFileObjectId, fileIds)
				)
			)

		for (const project of projects) {
			if (project.status !== "completed") continue
			if (project.notarizedPdfEmailedAt) continue
			this.notarizedPdfDelivery.scheduleDeliveryForQuicksignProject(project.id)
		}
	}

	/** Populate notarial registry from DocOnChain project details (end session only). */
	private populateNotarialRegistryOnMeetingEnd(
		appointmentId: string,
		enpUserId: string,
		meetingEndedAt: Date
	): void {
		const run = async (label: string) => {
			try {
				const { created, skipped } = await this.registry.syncActsFromEndedMeeting({
					appointmentId,
					enpUserId,
					meetingEndedAt,
					allowWhenMeetingSignaturesComplete: true,
				})
				if (created > 0) {
					this.log.log(
						`Registry populate (${label}): ${created} act(s) for meeting ${appointmentId} (${skipped} skipped)`
					)
				} else if (skipped > 0) {
					this.log.log(
						`Registry populate (${label}): finalized ${skipped} existing act(s) for meeting ${appointmentId}`
					)
				}
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`Registry populate (${label}) after meeting ${appointmentId}: ${msg.slice(0, 400)}`
				)
			}
		}

		void run("immediate")
		// DocOnChain may flip project to COMPLETED seconds after the last signature.
		void (async () => {
			await new Promise(resolve => setTimeout(resolve, 15_000))
			await run("+15s")
		})()
	}

	/**
	 * IEN document-review QuickSign has no video "end session" step. End the linked appointment
	 * once every document is sealed (ENP last), so reserved DocOnChain stamp rows are filled and
	 * appear in the notarial book. DocOnChain ENB acknowledgments are auto-recorded from pre-sign
	 * attestations — do not block book populate on a separate ENB checkbox step.
	 */
	async completeIenQuicksignAppointmentForNotarialBook(
		appointmentId: string,
		enpUserId: string
	): Promise<boolean> {
		const { ended } = await this.publishIenQuicksignAppointmentToNotarialBook(
			appointmentId,
			enpUserId
		)
		return ended
	}

	/**
	 * Ends a finished IEN QuickSign appointment so its acts appear in the notarial book.
	 * Live IEN: after every document is ENP-sealed. Pre-signed: after every principal/witness
	 * signed the ENB. Returns why it could not end yet.
	 */
	async publishIenQuicksignAppointmentToNotarialBook(
		appointmentId: string,
		enpUserId: string
	): Promise<{ ended: boolean; reason: string | null }> {
		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row || row.enpUserId !== enpUserId) {
			return { ended: false, reason: "Appointment not found." }
		}
		// Pure IEN QuickSign, or hybrid with an IEN leg (after finalize converts standard→quicksign).
		if (!appointmentSupportsIenSigning(row) || row.kind !== "quicksign") {
			return { ended: false, reason: "Not an IEN-capable signing appointment." }
		}

		await this.meetingEnbSigning.autoApplySavedQsignPrincipalEnbSignatures(appointmentId)

		const now = new Date()

		if (row.status === "ended") {
			this.populateNotarialRegistryOnMeetingEnd(appointmentId, enpUserId, now)
			await this.scheduleNotarizedPdfDeliveryForMeeting(appointmentId, enpUserId)
			return { ended: true, reason: null }
		}

		// IEN can finish sealing/ENB while still `confirmed` (e.g. after reschedule without
		// re-entering the live room). Allow publish from confirmed or in_session when ready.
		if (row.status !== "in_session" && row.status !== "confirmed") {
			return { ended: false, reason: `Appointment is ${row.status}, not in session.` }
		}

		const readiness = await this.meetingEnbSigning.resolveIenNotarialBookReadiness(appointmentId)
		if (!readiness.ready) {
			this.log.debug(`IEN QuickSign appointment ${appointmentId}: defer end — ${readiness.reason}`)
			return { ended: false, reason: readiness.reason }
		}

		if (row.enbSigningStatus !== "completed") {
			await db
				.update(appointments)
				.set({
					enbSigningStatus: "completed",
					enbSigningCompletedAt: row.enbSigningCompletedAt ?? now,
					updatedAt: now,
				})
				.where(eq(appointments.id, appointmentId))
		}

		// The notarial book entry must not depend on billing: when Billeroo fails, end anyway and
		// let the token charge retry Billeroo / fall back to a local debit in the background.
		let preparedCharge: PreparedSessionCharge | null = null
		let chargeDeferred = false
		try {
			preparedCharge = await this.tokens.prepareSessionCharge(appointmentId)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(
				`IEN QuickSign appointment ${appointmentId}: Qredit redeem failed, publishing to notarial book anyway: ${msg}`
			)
			chargeDeferred = true
		}

		const [updated] = await db
			.update(appointments)
			.set({
				status: "ended",
				canStart: false,
				canRejoin: false,
				updatedAt: now,
			})
			.where(eq(appointments.id, appointmentId))
			.returning()

		if (!updated) return { ended: false, reason: "Could not update the appointment." }

		await this.sessions.endRoomForAppointment(appointmentId)
		await this.markQuicksignProjectsCompletedWhenMeetingEnds(appointmentId, enpUserId)
		this.populateNotarialRegistryOnMeetingEnd(appointmentId, enpUserId, now)
		if (chargeDeferred) {
			void this.tokens.chargeEnpTokensForCompletedSession(appointmentId, null).catch(e => {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.error(
					`IEN QuickSign appointment ${appointmentId}: deferred Qredit charge failed: ${msg}`
				)
			})
		} else {
			await this.tokens.chargeEnpTokensForCompletedSession(appointmentId, preparedCharge)
		}

		const payload = { appointmentId, status: "ended" as const }
		this.events.emitToUser(row.clientUserId, "appointments:updated", payload)
		if (row.enpUserId !== row.clientUserId) {
			this.events.emitToUser(row.enpUserId, "appointments:updated", payload)
		}
		this.notifySecretaryUsersForEnp(row.enpUserId, "appointments:updated", payload)

		this.log.log(
			`IEN QuickSign appointment ${appointmentId} ended for notarial book after ENP seal`
		)
		return { ended: true, reason: null }
	}

	/** Backfill IEN review QuickSign rows that finished sealing but stayed in_session, or lack registry acts. */
	async repairCompletedIenQuicksignAppointmentsForEnp(enpUserId: string): Promise<void> {
		const candidates = await db
			.select({
				appointmentId: appointments.id,
				status: appointments.status,
				enbSigningStatus: appointments.enbSigningStatus,
			})
			.from(appointments)
			.where(
				and(
					eq(appointments.enpUserId, enpUserId),
					eq(appointments.kind, "quicksign"),
					inArray(appointments.sessionMode, ["in_person", "hybrid"]),
					inArray(appointments.status, ["in_session", "ended"])
				)
			)

		for (const row of candidates) {
			try {
				const allDocRows = await db
					.select({ status: meetingSignatureRequests.status })
					.from(meetingSignatureRequests)
					.where(eq(meetingSignatureRequests.appointmentId, row.appointmentId))

				const allDocsSigned = allDocRows.length > 0 && allDocRows.every(r => r.status === "signed")

				if (allDocsSigned) {
					const docs = await db
						.select({ fileObjectId: appointmentDocuments.fileObjectId })
						.from(appointmentDocuments)
						.where(eq(appointmentDocuments.appointmentId, row.appointmentId))
					const now = new Date()
					for (const doc of docs) {
						if (!doc.fileObjectId) continue
						await db
							.update(quicksignProjects)
							.set({ appointmentId: row.appointmentId, updatedAt: now })
							.where(
								and(
									eq(quicksignProjects.enpUserId, enpUserId),
									eq(quicksignProjects.documentFileObjectId, doc.fileObjectId),
									isNull(quicksignProjects.appointmentId)
								)
							)
					}

					let missingActs = false
					for (const doc of docs) {
						if (!doc.fileObjectId) continue
						const marker = `qlegal-file:${doc.fileObjectId}`
						const [act] = await db
							.select({ id: registryActs.id })
							.from(registryActs)
							.where(
								and(
									eq(registryActs.appointmentId, row.appointmentId),
									like(registryActs.description, `%${marker}%`)
								)
							)
							.limit(1)
						if (!act) {
							missingActs = true
							break
						}
					}

					// Stuck live sessions: publish/end when the book is ready (seal + ENB).
					// Missing acts alone still get a populate pass without forcing end.
					if (row.status === "in_session") {
						const ended = await this.completeIenQuicksignAppointmentForNotarialBook(
							row.appointmentId,
							enpUserId
						)
						if (!ended && missingActs) {
							this.populateNotarialRegistryOnMeetingEnd(row.appointmentId, enpUserId, now)
						}
					} else if (missingActs) {
						this.populateNotarialRegistryOnMeetingEnd(row.appointmentId, enpUserId, now)
					}
					continue
				}

				const docs = await db
					.select({ fileObjectId: appointmentDocuments.fileObjectId })
					.from(appointmentDocuments)
					.where(eq(appointmentDocuments.appointmentId, row.appointmentId))

				const fileIds = docs.map(d => d.fileObjectId).filter(Boolean)
				const projects =
					fileIds.length > 0
						? await db
								.select({ status: quicksignProjects.status })
								.from(quicksignProjects)
								.where(
									and(
										eq(quicksignProjects.enpUserId, enpUserId),
										inArray(quicksignProjects.documentFileObjectId, fileIds)
									)
								)
						: []

				const allProjectsCompleted =
					projects.length > 0 && projects.every(p => p.status === "completed")
				const enbCompleted = row.enbSigningStatus === "completed"
				if (!allProjectsCompleted && !enbCompleted) continue

				let missingActs = false
				for (const doc of docs) {
					if (!doc.fileObjectId) continue
					const marker = `qlegal-file:${doc.fileObjectId}`
					const [act] = await db
						.select({ id: registryActs.id })
						.from(registryActs)
						.where(
							and(
								eq(registryActs.appointmentId, row.appointmentId),
								like(registryActs.description, `%${marker}%`)
							)
						)
						.limit(1)
					if (!act) {
						missingActs = true
						break
					}
				}

				if (missingActs) {
					this.populateNotarialRegistryOnMeetingEnd(row.appointmentId, enpUserId, new Date())
				}

				// Completed documents only make the appointment ready; they do not end an
				// active room while the client and ENP are still viewing it.
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`IEN QuickSign repair for appointment ${row.appointmentId}: ${msg.slice(0, 200)}`
				)
			}
		}
	}

	async searchDirectory(
		input: DirectorySearchInput,
		ctx?: QlegalSessionContext | null
	): Promise<NotaryDirectoryEntry[]> {
		const viewerFirmId = ctx?.userId
			? await firmSubOrgIdForDirectoryViewer(ctx.userId, ctx.activeContext)
			: null
		// T-014: the firm workspace lists the firm's ENP pool (firm + active sub-enterprises).
		const poolFirmIds = viewerFirmId ? await enterprisePoolFirmIds(viewerFirmId) : []
		const firmScope = buildDirectoryFirmScopeClause(
			resolveDirectoryFirmAudience(viewerFirmId, poolFirmIds)
		)
		const enpFirm = alias(subOrgs, "directory_enp_firm")
		// The ENP's own firm workspace (dual membership, or legacy ENP sitting on the firm org).
		const enpFirmIdSql = sql<
			string | null
		>`coalesce(${enpProfiles.firmSubOrgId}, case when ${subOrgs.kind} = 'firm' then ${enpProfiles.subOrgId} end)`

		const rows = await db
			.select({
				userId: enpProfiles.userId,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				// No email here on purpose: the directory is public (see NotaryDirectoryEntrySchema).
				image: users.image,
				cityProvince: enpProfiles.cityProvince,
				specializations: enpProfiles.directorySpecializations,
				legalSpecializations: enpProfiles.legalSpecializations,
				bionote: enpProfiles.bionote,
				paymentCancellationPolicy: enpProfiles.paymentCancellationPolicy,
				baseFee: enpProfiles.directoryBaseFeePhp,
				modes: enpProfiles.directoryOfferedModes,
				subOrgId: enpProfiles.subOrgId,
				enpFirmId: enpFirmIdSql,
				enterpriseName: enpFirm.name,
				lastSeenAt: userWorkspacePresence.lastSeenAt,
				kind: buildDirectoryKindSelect(),
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.innerJoin(subOrgs, eq(subOrgs.id, enpProfiles.subOrgId))
			.leftJoin(enpFirm, and(eq(enpFirm.id, enpFirmIdSql), eq(enpFirm.kind, "firm")))
			.leftJoin(
				userWorkspacePresence,
				and(
					eq(userWorkspacePresence.userId, enpProfiles.userId),
					// Presence is per workspace: a pool ENP is online in *their* firm, not the viewer's.
					viewerFirmId
						? sql`${userWorkspacePresence.workspaceSubOrgId} = coalesce(${enpFirmIdSql}, ${viewerFirmId})`
						: eq(userWorkspacePresence.workspaceSubOrgId, enpProfiles.subOrgId)
				)
			)
			.where(and(buildDirectorySearchWhereClause(input), firmScope))

		const nowMs = Date.now()
		const live = await this.enpPresence.liveWorkspaceByUser(rows.map(r => r.userId))
		return rows.map(r => {
			const [city, province = ""] = splitCityProvince(r.cityProvince)
			return {
				id: r.userId,
				firstName: r.firstName,
				lastName: r.lastName,
				city,
				province,
				specializations: (r.specializations ?? []) as NotaryDirectoryEntry["specializations"],
				legalSpecializations: r.legalSpecializations ?? [],
				bionote: r.bionote?.trim() || null,
				paymentCancellationPolicy: r.paymentCancellationPolicy?.trim() || null,
				baseFee: r.baseFee,
				availableModes: (r.modes ?? []) as NotaryDirectoryEntry["availableModes"],
				rating: 0,
				reviewCount: 0,
				isOnline: isOnlineInWorkspace(
					r.lastSeenAt,
					live.get(r.userId),
					viewerFirmId ? (r.enpFirmId ?? viewerFirmId) : r.subOrgId,
					nowMs
				),
				avatarUrl: r.image?.trim() ? r.image : null,
				kind: r.kind === "enp" ? "enp" : "lawyer",
				enterpriseId: viewerFirmId ? (r.enpFirmId ?? null) : null,
				enterpriseName: viewerFirmId ? (r.enterpriseName ?? null) : null,
			}
		})
	}

	/**
	 * Sales/superadmin: consultation open slots for any consultation-capable professional
	 * (no firm/guest directory gate).
	 */
	async listEnpOpenSlotsForStaff(
		input: ListEnpOpenSlotsInput
	): Promise<ListEnpOpenSlotsResult> {
		const enpId = input.enpId.trim()
		if (!enpId) {
			throw new ORPCError("BAD_REQUEST", { message: "enpId is required" })
		}
		const [enp] = await db
			.select({ userId: enpProfiles.userId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, enpId))
			.limit(1)
		if (!enp) {
			throw new ORPCError("NOT_FOUND", { message: "Professional not found" })
		}
		return this.listEnpOpenSlotsInternal(input)
	}

	async listEnpOpenSlots(
		ctx: QlegalSessionContext | null,
		input: ListEnpOpenSlotsInput
	): Promise<ListEnpOpenSlotsResult> {
		const enpId = input.enpId.trim()
		if (!enpId) {
			throw new ORPCError("BAD_REQUEST", { message: "enpId is required" })
		}

		if (ctx?.userId) {
			await assertSameFirmOrIndependent(ctx.userId, enpId, {
				clientActiveContext: ctx.activeContext,
			})
		} else {
			await this.assertEnpListedForGuests(enpId)
		}

		return this.listEnpOpenSlotsInternal(input)
	}

	private async listEnpOpenSlotsInternal(
		input: ListEnpOpenSlotsInput
	): Promise<ListEnpOpenSlotsResult> {
		const enpId = input.enpId.trim()

		const { fromMs, toMs } = resolveOpenSlotsWindow({
			from: input.from,
			to: input.to,
		})
		const fromIso = new Date(fromMs).toISOString()
		const toIso = new Date(toMs).toISOString()

		try {
			const [[enpRow], { timeZone, busy }, booked] = await Promise.all([
				db
					.select({
						openAvailabilityJson: enpProfiles.openAvailabilityJson,
						consultationOpenAvailabilityJson: enpProfiles.consultationOpenAvailabilityJson,
						weeklyAvailabilityJson: enpProfiles.weeklyAvailabilityJson,
						consultationWeeklyAvailabilityJson: enpProfiles.consultationWeeklyAvailabilityJson,
					})
					.from(enpProfiles)
					.where(eq(enpProfiles.userId, enpId))
					.limit(1),
				this.googleCalendar.getBusyPeriodsForUser(enpId, fromIso, toIso),
				loadBookedHoldsForOpenSlots(enpId, fromMs, toMs),
			])

			return this.buildListEnpOpenSlotsResult({
				enpId,
				fromMs,
				toMs,
				timeZone,
				busy,
				bookedStarts: booked.starts,
				bookedHolds: booked.holds,
				purpose: input.purpose,
				sessionMode: input.sessionMode,
				openAvailabilityJson: enpRow?.openAvailabilityJson,
				consultationOpenAvailabilityJson: enpRow?.consultationOpenAvailabilityJson,
				weeklyAvailabilityJson: enpRow?.weeklyAvailabilityJson,
				consultationWeeklyAvailabilityJson: enpRow?.consultationWeeklyAvailabilityJson,
			})
		} catch (error) {
			if (error instanceof ORPCError) throw error
			this.log.warn(
				`listEnpOpenSlots failed for enp=${enpId}: ${error instanceof Error ? error.message : String(error)}`
			)

			const [[enpRow], booked] = await Promise.all([
				db
					.select({
						openAvailabilityJson: enpProfiles.openAvailabilityJson,
						consultationOpenAvailabilityJson: enpProfiles.consultationOpenAvailabilityJson,
						weeklyAvailabilityJson: enpProfiles.weeklyAvailabilityJson,
						consultationWeeklyAvailabilityJson: enpProfiles.consultationWeeklyAvailabilityJson,
					})
					.from(enpProfiles)
					.where(eq(enpProfiles.userId, enpId))
					.limit(1),
				loadBookedHoldsForOpenSlots(enpId, fromMs, toMs),
			])

			return this.buildListEnpOpenSlotsResult({
				enpId,
				fromMs,
				toMs,
				timeZone: null,
				busy: [],
				bookedStarts: booked.starts,
				bookedHolds: booked.holds,
				purpose: input.purpose,
				sessionMode: input.sessionMode,
				openAvailabilityJson: enpRow?.openAvailabilityJson,
				consultationOpenAvailabilityJson: enpRow?.consultationOpenAvailabilityJson,
				weeklyAvailabilityJson: enpRow?.weeklyAvailabilityJson,
				consultationWeeklyAvailabilityJson: enpRow?.consultationWeeklyAvailabilityJson,
			})
		}
	}

	/**
	 * Signed-in ENP only: opaque busy/hold windows for one Manila day (times only).
	 * Used by Send Quote so the ENP can avoid already-taken schedules.
	 */
	async listMyEnpBusyHolds(
		ctx: QlegalSessionContext | null,
		input: ListMyEnpBusyHoldsInput
	): Promise<ListMyEnpBusyHoldsResult> {
		if (!ctx?.userId) {
			throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		}
		if (ctx.role !== "enp") {
			throw new ORPCError("FORBIDDEN", { message: "Only ENPs can view their busy holds" })
		}

		const window = manilaDateKeyWindowMs(input.date)
		if (!window) {
			throw new ORPCError("BAD_REQUEST", { message: "Invalid date" })
		}

		const enpId = ctx.userId
		const [enpRow] = await db
			.select({ userId: enpProfiles.userId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, enpId))
			.limit(1)

		if (!enpRow) {
			throw new ORPCError("FORBIDDEN", { message: "Only ENPs can view their busy holds" })
		}

		return this.buildBusyHoldsForDay({
			enpId,
			date: input.date,
			window,
			sessionMode: input.sessionMode,
			excludeReviewId: input.excludeReviewId,
		})
	}

	/**
	 * Client QR/invite booking: opaque busy holds for the invited ENP on one Manila day.
	 * Requires a valid client-join or personal-client-join invite token for that ENP.
	 */
	async listEnpBusyHolds(
		ctx: QlegalSessionContext | null,
		input: ListEnpBusyHoldsInput
	): Promise<ListEnpBusyHoldsResult> {
		if (!ctx?.userId) {
			throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		}

		const enpId = input.enpId.trim()
		const inviteToken = input.inviteToken?.trim() || ""
		if (!enpId) {
			throw new ORPCError("BAD_REQUEST", { message: "enpId is required" })
		}

		const window = manilaDateKeyWindowMs(input.date)
		if (!window) {
			throw new ORPCError("BAD_REQUEST", { message: "Invalid date" })
		}

		if (inviteToken) {
			const [matchingInvite] = await db
				.select({ userId: enpProfiles.userId })
				.from(enpProfiles)
				.where(
					and(
						eq(enpProfiles.userId, enpId),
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
		} else {
			// Directory / Book Notarization upload: same gate as signed-in open slots.
			await assertSameFirmOrIndependent(ctx.userId, enpId, {
				clientActiveContext: ctx.activeContext,
			})
		}

		return this.buildBusyHoldsForDay({
			enpId,
			date: input.date,
			window,
			sessionMode: input.sessionMode,
		})
	}

	private async buildBusyHoldsForDay(input: {
		enpId: string
		date: string
		window: { fromMs: number; toMs: number }
		sessionMode?: ListMyEnpBusyHoldsInput["sessionMode"]
		excludeReviewId?: string
	}): Promise<ListMyEnpBusyHoldsResult> {
		const fromIso = new Date(input.window.fromMs).toISOString()
		const toIso = new Date(input.window.toMs).toISOString()
		const [calendarBusy, booked] = await Promise.all([
			this.googleCalendar
				.getBusyPeriodsForUser(input.enpId, fromIso, toIso)
				.catch(() => ({ timeZone: null as string | null, busy: [] as BusyPeriod[] })),
			loadBookedHoldsForOpenSlots(
				input.enpId,
				input.window.fromMs,
				input.window.toMs,
				input.excludeReviewId
			),
		])

		const timeZone = defaultBusyHoldsTimeZone(calendarBusy.timeZone)
		const holds = buildEnpBusyHoldIntervals({
			fromMs: input.window.fromMs,
			toMs: input.window.toMs,
			bookedHolds: booked.holds,
			googleBusy: calendarBusy.busy,
			sessionMode: input.sessionMode,
		})

		return {
			date: input.date,
			timeZone,
			holds,
		}
	}

	/** Guests may only see schedules of ENPs shown in the public (marketplace) directory. */
	private async assertEnpListedForGuests(enpId: string): Promise<void> {
		const [row] = await db
			.select({ userId: enpProfiles.userId })
			.from(enpProfiles)
			.innerJoin(subOrgs, eq(subOrgs.id, enpProfiles.subOrgId))
			.where(
				and(
					eq(enpProfiles.userId, enpId),
					buildDirectoryFirmScopeClause(resolveDirectoryFirmAudience(null))
				)
			)
			.limit(1)
		if (!row) {
			throw new ORPCError("NOT_FOUND", { message: "Lawyer not found" })
		}
	}

	private buildListEnpOpenSlotsResult(input: {
		enpId: string
		fromMs: number
		toMs: number
		timeZone: string | null | undefined
		busy: BusyPeriod[]
		bookedStarts: string[]
		bookedHolds: BookedHold[]
		purpose?: "notarization" | "consultation"
		sessionMode?: "remote" | "in_person" | "hybrid"
		openAvailabilityJson: unknown
		consultationOpenAvailabilityJson?: unknown
		weeklyAvailabilityJson: unknown
		consultationWeeklyAvailabilityJson: unknown
	}): ListEnpOpenSlotsResult {
		const resolvedTimeZone = resolveEnpOpenSlotsTimeZone(input.timeZone)
		const schedule = resolveOpenSlotSchedule({
			purpose: input.purpose ?? "notarization",
			openAvailabilityJson: input.openAvailabilityJson,
			consultationOpenAvailabilityJson: input.consultationOpenAvailabilityJson,
			weeklyAvailabilityJson: input.weeklyAvailabilityJson,
			consultationWeeklyAvailabilityJson: input.consultationWeeklyAvailabilityJson,
		})
		const saved = normalizeAvailabilityMap(schedule.openAvailabilityJson)
		const weekly = normalizeWeeklyAvailability(schedule.weeklyAvailabilityJson)
		const fromDateKey = toDateKeyInTimeZone(new Date(input.fromMs), resolvedTimeZone)
		const toDateKey = toDateKeyInTimeZone(new Date(input.toMs - 1), resolvedTimeZone)
		const isConsultation = (input.purpose ?? "notarization") === "consultation"
		const notarizationLane = isConsultation ? null : (input.sessionMode ?? "remote")
		const booked = notarizationLane
			? filterBookedForNotarizationLane({
					starts: input.bookedStarts,
					holds: input.bookedHolds,
					sessionMode: notarizationLane,
					fromMs: input.fromMs,
					toMs: input.toMs,
				})
			: { starts: input.bookedStarts, holds: input.bookedHolds }
		/**
		 * IEN may overlap REN (and REN Google Calendar events). Free/busy would
		 * re-introduce that cross-lane block, so IEN open slots ignore Google busy.
		 */
		const busy = notarizationLane === "in_person" ? [] : input.busy
		/** Always pass a map so unset days stay closed (never generator Mon–Fri defaults). */
		const slots = generateEnpOpenSlots({
			fromMs: input.fromMs,
			toMs: input.toMs,
			timeZone: resolvedTimeZone,
			busy,
			bookedStarts: booked.starts,
			bookedHolds: booked.holds,
			candidateHoldMinutes: isConsultation ? CONSULTATION_BOOKING_HOLD_MINUTES : undefined,
			candidateInclusiveEnd: isConsultation,
			availableByDate: effectiveAvailabilityForOpenSlots(saved, fromDateKey, toDateKey, weekly),
		})

		return {
			enpId: input.enpId,
			timeZone: resolvedTimeZone,
			slotDurationMinutes: ENP_OPEN_SLOT_DURATION_MINUTES,
			slots,
		}
	}

	async getMyEnpAvailability(
		ctx: QlegalSessionContext | null,
		input: GetMyEnpAvailabilityInput
	): Promise<GetMyEnpAvailabilityResult> {
		if (!ctx?.userId) {
			throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		}
		if (input.toDate < input.fromDate) {
			throw new ORPCError("BAD_REQUEST", { message: "toDate must be on or after fromDate" })
		}
		return this.readEnpAvailability(ctx.userId, input)
	}

	async readEnpAvailability(
		enpUserId: string,
		input: GetMyEnpAvailabilityInput
	): Promise<GetMyEnpAvailabilityResult> {
		const fromIso = new Date(`${input.fromDate}T00:00:00.000Z`).toISOString()
		const toIso = new Date(`${input.toDate}T23:59:59.999Z`).toISOString()
		const calendarBusy = await this.googleCalendar
			.getBusyPeriodsForUser(enpUserId, fromIso, toIso)
			.catch(() => ({ timeZone: null as string | null, busy: [] }))
		const result = await readEnpAvailabilityRecord({
			enpUserId,
			fromDate: input.fromDate,
			toDate: input.toDate,
			timeZone: calendarBusy.timeZone,
		})
		if (!result) {
			throw new ORPCError("FORBIDDEN", { message: "Only ENPs can manage open availability" })
		}
		return result
	}

	async updateMyEnpAvailability(
		ctx: QlegalSessionContext | null,
		input: UpdateMyEnpAvailability
	): Promise<UpdateMyEnpAvailabilityResult> {
		if (!ctx?.userId) {
			throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		}
		return this.writeEnpAvailability(ctx.userId, input)
	}

	async writeEnpAvailability(
		enpUserId: string,
		input: UpdateMyEnpAvailability
	): Promise<UpdateMyEnpAvailabilityResult> {
		const now = new Date()
		const calendarBusy = await this.googleCalendar
			.getBusyPeriodsForUser(enpUserId, now.toISOString(), now.toISOString())
			.catch(() => ({ timeZone: null as string | null, busy: [] }))
		const result = await writeEnpAvailabilityRecord({
			enpUserId,
			patch: input,
			timeZone: calendarBusy.timeZone,
		})
		if (!result) {
			throw new ORPCError("FORBIDDEN", { message: "Only ENPs can manage open availability" })
		}
		return result
	}

	async resolveBookingInvite(
		token: string,
		ctx?: QlegalSessionContext | null
	): Promise<ResolvedBookingInvite> {
		const hash = sha256Hex(token)
		const [row] = await db
			.select({
				userId: enpProfiles.userId,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				cityProvince: enpProfiles.cityProvince,
				expiresAt: enpProfiles.bookingInviteExpiresAt,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(
				and(
					eq(enpProfiles.bookingInviteTokenHash, hash),
					eq(enpProfiles.certificateStatus, "certified"),
					isNull(users.deletedAt)
				)
			)
			.limit(1)

		if (!row?.expiresAt || row.expiresAt.getTime() < Date.now()) {
			throw new ORPCError("NOT_FOUND", { message: "Invalid or expired invite" })
		}

		const enpFirmId = await firmSubOrgIdForEnpUser(row.userId)
		if (enpFirmId) {
			if (!ctx?.userId) {
				throw new ORPCError("FORBIDDEN", { message: FIRM_PAIRING_MESSAGE })
			}
			await assertSameFirmOrIndependent(ctx.userId, row.userId, {
				clientActiveContext: ctx.activeContext,
			})
		}

		const [city, province = ""] = splitCityProvince(row.cityProvince)
		return {
			enpId: row.userId,
			firstName: row.firstName,
			lastName: row.lastName,
			city,
			province,
		}
	}

	async rotateBookingInvite(
		ctx: QlegalSessionContext
	): Promise<{ token: string; expiresAt: string }> {
		if (ctx.role !== "enp") {
			throw new ORPCError("FORBIDDEN", { message: "Only ENPs can create booking invite links" })
		}
		const [enp] = await db
			.select()
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, ctx.userId))
			.limit(1)
		if (!enp) throw new ORPCError("FORBIDDEN", { message: "ENP profile required" })

		const token = randomBytes(24).toString("base64url")
		const hash = sha256Hex(token)
		const expiresAt = new Date(Date.now() + 7 * 86400_000)

		await db
			.update(enpProfiles)
			.set({
				bookingInviteTokenHash: hash,
				bookingInviteExpiresAt: expiresAt,
				updatedAt: new Date(),
			})
			.where(eq(enpProfiles.userId, ctx.userId))

		return { token, expiresAt: expiresAt.toISOString() }
	}

	/** Firm sub-org ids — used to keep firm-tagged appointments out of personal lists. */
	private firmSubOrgIdSubquery() {
		return db
			.select({ id: subOrgs.id })
			.from(subOrgs)
			.where(and(eq(subOrgs.kind, "firm"), isNull(subOrgs.deletedAt)))
	}

	/**
	 * Personal: role match and exclude firm workspaces (null / any non-firm stamp, including
	 * the counterparty's personal id). Firm: exact workspace match.
	 */
	private personalAppointmentWorkspaceScope() {
		return or(
			isNull(appointments.workspaceSubOrgId),
			notInArray(appointments.workspaceSubOrgId, this.firmSubOrgIdSubquery())
		)!
	}

	private appointmentsScopeWhere(ctx: QlegalSessionContext, asPrincipal = false) {
		const guestInviteScope = guestInviteeAppointmentExists(ctx.userId)
		const ownedAsClient = or(eq(appointments.clientUserId, ctx.userId), guestInviteScope)!
		const roleScope = asPrincipal
			? ownedAsClient
			: ctx.role === "enp"
				? or(eq(appointments.enpUserId, ctx.userId), guestInviteScope)!
				: ctx.role === "client"
					? ownedAsClient
					: or(
							eq(appointments.enpUserId, ctx.userId),
							eq(appointments.clientUserId, ctx.userId),
							guestInviteScope
						)!
		// Invited guest principals/witnesses are not members of the booking's workspace, so the
		// workspace filter must not hide a transaction they were invited to (they already get the
		// QChat invite and can open its lobby). Own bookings keep the workspace scoping.
		const workspaceWhere =
			ctx.activeContext === "firm" && ctx.activeSubOrgId
				? this.firmAppointmentWorkspaceScope(ctx.userId, ctx.activeSubOrgId)
				: this.personalAppointmentWorkspaceScope()
		return or(and(roleScope, workspaceWhere), guestInviteScope)!
	}

	/**
	 * Firm workspace: jobs stamped with this firm, plus (T-014) this ENP's pool jobs from a parent
	 * enterprise's client, which are stamped with the client's firm but keyed on the ENP's firm.
	 */
	private firmAppointmentWorkspaceScope(userId: string, activeSubOrgId: string) {
		return or(
			eq(appointments.workspaceSubOrgId, activeSubOrgId),
			and(eq(appointments.enpUserId, userId), eq(appointments.enpFirmSubOrgId, activeSubOrgId))
		)!
	}

	/** Workspace filter for appointment joins (same policy as appointmentsScopeWhere). */
	private appointmentWorkspaceScope(ctx: QlegalSessionContext) {
		if (ctx.activeContext === "firm" && ctx.activeSubOrgId) {
			return this.firmAppointmentWorkspaceScope(ctx.userId, ctx.activeSubOrgId)
		}
		return this.personalAppointmentWorkspaceScope()
	}

	/**
	 * Hide unpaid document-review checkout shells until quote payment confirms.
	 * Consultation quotes keep a real meeting time when sent, so they stay on the ENP
	 * Appointments calendar (and list) as holds — notarization payment shells do not.
	 */
	private excludeDocumentReviewStagingAppointments() {
		const stagingQuoteAppointmentIds = db
			.select({ id: documentReviewRequests.quoteAppointmentId })
			.from(documentReviewRequests)
			.where(isNotNull(documentReviewRequests.quoteAppointmentId))

		return or(
			notInArray(appointments.id, stagingQuoteAppointmentIds),
			ne(appointments.status, "quote_sent"),
			eq(appointments.appointmentPurpose, "consultation")
		)!
	}

	private excludeInPersonQuicksignAppointments() {
		return or(ne(appointments.kind, "quicksign"), ne(appointments.sessionMode, "in_person"))!
	}

	private appointmentsListWhere(ctx: QlegalSessionContext, input: ListAppointmentsInput) {
		const scopeWhere = this.appointmentsScopeWhere(ctx, input.asPrincipal === true)
		const visibilityWhere = and(
			scopeWhere,
			input.includeDocumentReviewQuoteStaging
				? undefined
				: this.excludeDocumentReviewStagingAppointments(),
			input.excludeInPersonQuicksign ? this.excludeInPersonQuicksignAppointments() : undefined
		)
		return input.status
			? and(visibilityWhere, eq(appointments.status, input.status))
			: visibilityWhere
	}

	private async countAppointmentsByStatus(
		scopeWhere: ReturnType<AppointmentsService["appointmentsScopeWhere"]>,
		ctx: QlegalSessionContext,
		input: Pick<
			ListAppointmentsInput,
			"excludeInPersonQuicksign" | "includeDocumentReviewQuoteStaging"
		> = {}
	): Promise<AppointmentStatusCounts> {
		const visibilityWhere = and(
			scopeWhere,
			input.includeDocumentReviewQuoteStaging
				? undefined
				: this.excludeDocumentReviewStagingAppointments(),
			input.excludeInPersonQuicksign ? this.excludeInPersonQuicksignAppointments() : undefined
		)
		const grouped = await db
			.select({
				status: appointments.status,
				total: count(),
			})
			.from(appointments)
			.where(visibilityWhere)
			.groupBy(appointments.status)

		const counts: AppointmentStatusCounts = {
			all: 0,
			pending: 0,
			quote_sent: 0,
			confirmed: 0,
			in_session: 0,
			ended: 0,
			declined: 0,
			cancelled: 0,
		}
		for (const row of grouped) {
			const n = Number(row.total)
			counts[row.status] = n
			counts.all += n
		}
		return counts
	}

	async list(
		ctx: QlegalSessionContext | null,
		input: ListAppointmentsInput = { page: 1, limit: 10 }
	): Promise<AppointmentListResponse> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		await this.syncPendingOnlineBookingQuotePaymentsForClient(ctx.userId)

		const page = input.page ?? 1
		const limit = input.limit ?? 10
		const offset = (page - 1) * limit
		const listWhere = this.appointmentsListWhere(ctx, input)

		const [rows, totalRow, statusCounts] = await Promise.all([
			db
				.select()
				.from(appointments)
				.where(listWhere)
				.orderBy(
					...(input.order === "newest"
						? [desc(appointments.scheduledAt), desc(appointments.createdAt)]
						: [appointments.scheduledAt, desc(appointments.createdAt)])
				)
				.limit(limit)
				.offset(offset),
			db.select({ total: count() }).from(appointments).where(listWhere),
			this.countAppointmentsByStatus(
				this.appointmentsScopeWhere(ctx, input.asPrincipal === true),
				ctx,
				input
			),
		])

		const total = Number(totalRow[0]?.total ?? 0)
		const items = await this.shapeMany(rows, { viewerUserId: ctx.userId })
		const includeDocumentTypeOverview = await this.isEnpActor(ctx)
		const documentTypeOverview = includeDocumentTypeOverview
			? await this.buildDocumentTypeOverview(ctx)
			: undefined

		return {
			items,
			meta: {
				page,
				limit,
				total,
				totalPages: total > 0 ? Math.ceil(total / limit) : 0,
			},
			statusCounts,
			...(includeDocumentTypeOverview ? { documentTypeOverview } : {}),
		}
	}

	async listPendingPrincipalIenQuicksign(
		ctx: QlegalSessionContext | null
	): Promise<ListPendingPrincipalIenQuicksignResponse> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const pendingRows = await db
			.select({
				appointmentId: meetingSignatureRequests.appointmentId,
				documentFileId: meetingSignatureRequests.documentFileObjectId,
				signerRole: meetingSignatureRequests.signerRole,
				signingOrder: meetingSignatureRequests.signingOrder,
				signerScheduledAt: meetingSignatureRequests.scheduledAt,
				aptTitle: appointments.title,
				aptStatus: appointments.status,
				scheduledAt: appointments.scheduledAt,
				sessionSignerSlots: appointments.sessionSignerSlots,
				enpUserId: appointments.enpUserId,
				projectTitle: quicksignProjects.title,
				principalSigningInviteSentAt: quicksignProjects.principalSigningInviteSentAt,
				witnessSigningInvitesSentAt: quicksignProjects.witnessSigningInvitesSentAt,
			})
			.from(meetingSignatureRequests)
			.innerJoin(appointments, eq(meetingSignatureRequests.appointmentId, appointments.id))
			.leftJoin(
				quicksignProjects,
				and(
					eq(quicksignProjects.appointmentId, appointments.id),
					eq(quicksignProjects.documentFileObjectId, meetingSignatureRequests.documentFileObjectId)
				)
			)
			.where(
				and(
					eq(meetingSignatureRequests.signerUserId, ctx.userId),
					eq(meetingSignatureRequests.status, "pending"),
					inArray(meetingSignatureRequests.signerRole, ["principal", "witness"]),
					eq(appointments.kind, "quicksign"),
					// Pure IEN, or hybrid in-person leg (remote hybrid parties use LiveKit, not /ien-sign).
					or(
						eq(appointments.sessionMode, "in_person"),
						and(
							eq(appointments.sessionMode, "hybrid"),
							eq(meetingSignatureRequests.appearanceMode, "in_person")
						)
					),
					inArray(appointments.status, ["in_session", "confirmed"]),
					this.appointmentWorkspaceScope(ctx)
				)
			)
			.orderBy(desc(appointments.scheduledAt))

		if (!pendingRows.length) return { items: [] }

		const appointmentIds = [...new Set(pendingRows.map(r => r.appointmentId))]
		const enpIds = [...new Set(pendingRows.map(r => r.enpUserId))]
		const leadMinutes = env.APPOINTMENT_SESSION_LEAD_MINUTES
		const now = new Date()

		const [allSigRows, enpNames] = await Promise.all([
			db
				.select({
					appointmentId: meetingSignatureRequests.appointmentId,
					documentFileId: meetingSignatureRequests.documentFileObjectId,
					signerUserId: meetingSignatureRequests.signerUserId,
					signingOrder: meetingSignatureRequests.signingOrder,
					status: meetingSignatureRequests.status,
					scheduledAt: meetingSignatureRequests.scheduledAt,
				})
				.from(meetingSignatureRequests)
				.where(
					and(
						inArray(meetingSignatureRequests.appointmentId, appointmentIds),
						inArray(meetingSignatureRequests.documentFileObjectId, [
							...new Set(pendingRows.map(r => r.documentFileId)),
						])
					)
				),
			this.loadDisplayNames(enpIds),
		])

		const sigByDoc = new Map<string, typeof allSigRows>()
		for (const row of allSigRows) {
			const key = `${row.appointmentId}:${row.documentFileId}`
			const bucket = sigByDoc.get(key) ?? []
			bucket.push(row)
			sigByDoc.set(key, bucket)
		}

		function turnOrderReady(
			appointmentId: string,
			documentFileId: string,
			userId: string
		): boolean {
			const rows = sigByDoc.get(`${appointmentId}:${documentFileId}`) ?? []
			const mine = rows.find(r => r.signerUserId === userId && r.status === "pending")
			if (!mine) return false
			return !rows.some(r => r.signingOrder < mine.signingOrder && r.status !== "signed")
		}

		function signingLinksSent(row: (typeof pendingRows)[number]): boolean {
			return row.signerRole === "witness"
				? Boolean(row.witnessSigningInvitesSentAt)
				: Boolean(row.principalSigningInviteSentAt)
		}

		function resolveSignerSchedule(row: (typeof pendingRows)[number]): Date | null {
			if (row.signerScheduledAt) return row.signerScheduledAt
			const fromSlot = findSignerSlotScheduledAt({
				slots: row.sessionSignerSlots,
				role: row.signerRole as "principal" | "witness",
			})
			if (fromSlot) {
				const parsed = new Date(fromSlot)
				return Number.isNaN(parsed.getTime()) ? null : parsed
			}
			return null
		}

		const seen = new Set<string>()
		const items: ListPendingPrincipalIenQuicksignResponse["items"] = []

		for (const row of pendingRows) {
			const key = `${row.appointmentId}:${row.documentFileId}:${row.signerRole}`
			if (seen.has(key)) continue
			seen.add(key)

			const signerSchedule = resolveSignerSchedule(row)
			const scheduleOpen = isSignerScheduleWindowOpen({
				scheduledAt: signerSchedule,
				now,
				leadMinutes,
			})
			const displayScheduledAt = signerSchedule ?? row.scheduledAt
			const linksSent = signingLinksSent(row)
			const turnReady = turnOrderReady(row.appointmentId, row.documentFileId, ctx.userId)

			items.push({
				appointmentId: row.appointmentId,
				documentFileId: row.documentFileId,
				documentTitle: row.projectTitle?.trim() || row.aptTitle,
				enpName: enpNames.get(row.enpUserId) ?? "Notary",
				scheduledAt: dateToIsoOrEpoch(displayScheduledAt),
				signerRole: row.signerRole as "principal" | "witness",
				signingLinksSent: linksSent,
				canSignNow: linksSent && turnReady && scheduleOpen,
				availableAt: !scheduleOpen && signerSchedule ? dateToIsoOrEpoch(signerSchedule) : null,
				appointmentStatus: row.aptStatus,
			})
		}

		return { items }
	}

	async getOne(ctx: QlegalSessionContext | null, id: string): Promise<Appointment> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db.select().from(appointments).where(eq(appointments.id, id)).limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Appointment ${id} not found` })

		await this.assertAppointmentParticipantAccess(ctx, row, { allowViewOnlySecretary: true })
		return (await this.shapeMany([row], { viewerUserId: ctx.userId }))[0]!
	}

	async rescheduleIenSignerSlots(
		ctx: QlegalSessionContext | null,
		input: RescheduleIenSignerSlots
	): Promise<Appointment> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		if (!(await this.isEnpActor(ctx))) {
			throw new ORPCError("FORBIDDEN", { message: "Only ENPs can reschedule IEN signer slots" })
		}

		const appointmentId = input.id
		const nextSlots = input.sessionSignerSlots as SessionSignerSlot[]

		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		if (row.enpUserId !== ctx.userId) {
			throw new ORPCError("FORBIDDEN", { message: "Only the session ENP can reschedule signers" })
		}
		if (row.kind !== "quicksign" || row.sessionMode !== "in_person") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Signer schedules can only be updated on IEN QuickSign sessions",
			})
		}
		if (row.status === "ended" || row.status === "cancelled" || row.status === "declined") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Cannot reschedule signers on an ended or cancelled session",
			})
		}

		const currentSlots = (row.sessionSignerSlots ?? []) as SessionSignerSlot[]
		const currentRoles =
			currentSlots.length > 0
				? rolesFromSessionSignerSlots(currentSlots)
				: ((row.sessionSignerRoles ?? []) as SessionSignerSlot["role"][])
		const slotError = validateSessionSignerSlotsForReschedule(
			nextSlots,
			inferSessionSigningModeFromRoles(
				currentRoles.length > 0 ? currentRoles : rolesFromSessionSignerSlots(nextSlots)
			)
		)
		if (slotError) {
			throw new ORPCError("BAD_REQUEST", { message: slotError })
		}
		if (currentRoles.length > 0) {
			const nextRoles = rolesFromSessionSignerSlots(nextSlots)
			if (
				currentRoles.length !== nextRoles.length ||
				currentRoles.some((role, index) => role !== nextRoles[index])
			) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Signer roles cannot change when rescheduling — only scheduled times",
				})
			}
		} else if (currentSlots.length > 0 && !sessionSlotRolesMatch(currentSlots, nextSlots)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Signer roles cannot change when rescheduling — only scheduled times",
			})
		}

		const changedIndexes = changedSessionSignerSlotIndexes(
			currentSlots.length === nextSlots.length
				? currentSlots
				: nextSlots.map((slot, index) => currentSlots[index] ?? slot),
			nextSlots
		)
		if (!changedIndexes.length) {
			return (await this.shapeMany([row]))[0]!
		}

		const msrRows = await db
			.select({
				id: meetingSignatureRequests.id,
				signerUserId: meetingSignatureRequests.signerUserId,
				signerRole: meetingSignatureRequests.signerRole,
				status: meetingSignatureRequests.status,
				documentFileObjectId: meetingSignatureRequests.documentFileObjectId,
				signingOrder: meetingSignatureRequests.signingOrder,
			})
			.from(meetingSignatureRequests)
			.where(eq(meetingSignatureRequests.appointmentId, appointmentId))
			.orderBy(asc(meetingSignatureRequests.signingOrder))

		const signedSlotError = rescheduleSignedSignerSlotError({
			nextSlots,
			changedIndexes,
			msrRows,
		})
		if (signedSlotError) {
			throw new ORPCError("BAD_REQUEST", { message: signedSlotError })
		}

		const earliestIso =
			earliestOpenSessionSignerScheduledAt(nextSlots, msrRows) ??
			earliestSessionSignerScheduledAt(nextSlots)
		const earliestAt = earliestIso ? new Date(earliestIso) : row.scheduledAt
		const now = new Date()
		const quoteScheduledAt = areSignerSchedulesShared(nextSlots) ? earliestAt : null

		await this.chargeEnpInitiatedReschedule({
			userId: row.enpUserId,
			appointmentId,
			fingerprint: nextSlots.map(slot => `${slot.role}:${slot.scheduledAt}`).join("|"),
		})

		await db.transaction(async tx => {
			await tx
				.update(appointments)
				.set({
					sessionSignerSlots: nextSlots,
					sessionSignerRoles: rolesFromSessionSignerSlots(nextSlots),
					expectedSessionSignerCount: nextSlots.length,
					scheduledAt: earliestAt,
					rescheduledAt: now,
					updatedAt: now,
				})
				.where(eq(appointments.id, appointmentId))

			await tx
				.update(appointmentDocuments)
				.set({
					sessionSignerSlots: nextSlots,
				})
				.where(eq(appointmentDocuments.appointmentId, appointmentId))

			const reviewRows = await tx
				.select({ id: documentReviewRequests.id })
				.from(documentReviewRequests)
				.where(eq(documentReviewRequests.approvedAppointmentId, appointmentId))

			for (const review of reviewRows) {
				await tx
					.update(documentReviewRequests)
					.set({
						sessionSignerSlots: nextSlots,
						sessionSignerRoles: rolesFromSessionSignerSlots(nextSlots),
						expectedSessionSignerCount: nextSlots.length,
						quoteScheduledAt,
						updatedAt: now,
					})
					.where(eq(documentReviewRequests.id, review.id))
				await tx
					.update(documentReviewRequestFiles)
					.set({
						sessionSignerSlots: nextSlots,
						sessionSignerRoles: rolesFromSessionSignerSlots(nextSlots),
						expectedSessionSignerCount: nextSlots.length,
					})
					.where(eq(documentReviewRequestFiles.reviewRequestId, review.id))
			}

			for (const update of meetingSignatureScheduleUpdatesFromSlots({
				nextSlots,
				changedIndexes,
				msrRows,
			})) {
				await tx
					.update(meetingSignatureRequests)
					.set({ scheduledAt: update.scheduledAt, updatedAt: now })
					.where(eq(meetingSignatureRequests.id, update.id))
			}
		})

		await this.notifyIenSignerScheduleChanges({
			enpUserId: row.enpUserId,
			appointmentId,
			documentTitle: row.title,
			nextSlots,
			changedIndexes,
			msrRows,
		})

		const payload = {
			appointmentId,
			status: row.status,
			reason: "rescheduled" as const,
		}
		this.events.emitToUser(row.enpUserId, "appointments:updated", payload)
		if (row.clientUserId && row.clientUserId !== row.enpUserId) {
			this.events.emitToUser(row.clientUserId, "appointments:updated", payload)
		}

		return this.getOne(ctx, appointmentId)
	}

	async listEdstDocuments(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<AppointmentEdstDocumentsResponse> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		return listAppointmentEdstDocuments(ctx.userId, appointmentId)
	}

	async updateDocumentEdst(
		ctx: QlegalSessionContext | null,
		input: UpdateAppointmentDocumentEdst
	): Promise<AppointmentEdstDocument> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		return updateAppointmentDocumentEdst(ctx.userId, input)
	}

	async rescheduleRenSignerSlots(
		ctx: QlegalSessionContext | null,
		input: RescheduleRenSignerSlots
	): Promise<Appointment> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		if (!(await this.isEnpActor(ctx))) {
			throw new ORPCError("FORBIDDEN", { message: "Only ENPs can reschedule REN signer slots" })
		}

		const appointmentId = input.id
		const nextSlots = syncEnpScheduledAtFromNonEnpSigners(
			input.sessionSignerSlots as SessionSignerSlot[]
		)

		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		if (row.enpUserId !== ctx.userId) {
			throw new ORPCError("FORBIDDEN", { message: "Only the session ENP can reschedule signers" })
		}
		if (row.parentAppointmentId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Reschedule signer meetings from the parent appointment details page",
			})
		}
		if (!sessionUsesVideoMeeting(row.sessionMode)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Signer schedules can only be updated on remote or hybrid REN appointments",
			})
		}
		if ((row.appointmentPurpose ?? "notarization") === "consultation") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Consultation appointments do not use per-signer schedules",
			})
		}
		if (row.status === "ended" || row.status === "cancelled" || row.status === "declined") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Cannot reschedule signers on an ended or cancelled session",
			})
		}

		const currentSlots = (row.sessionSignerSlots ?? []) as SessionSignerSlot[]
		const currentRoles =
			currentSlots.length > 0
				? rolesFromSessionSignerSlots(currentSlots)
				: ((row.sessionSignerRoles ?? []) as SessionSignerSlot["role"][])
		const slotError = validateSessionSignerSlotsForReschedule(
			nextSlots,
			inferSessionSigningModeFromRoles(
				currentRoles.length > 0 ? currentRoles : rolesFromSessionSignerSlots(nextSlots)
			)
		)
		if (slotError) {
			throw new ORPCError("BAD_REQUEST", { message: slotError })
		}
		if (currentRoles.length > 0) {
			const nextRoles = rolesFromSessionSignerSlots(nextSlots)
			if (
				currentRoles.length !== nextRoles.length ||
				currentRoles.some((role, index) => role !== nextRoles[index])
			) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Signer roles cannot change when rescheduling — only scheduled times",
				})
			}
		} else if (currentSlots.length > 0 && !sessionSlotRolesMatch(currentSlots, nextSlots)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Signer roles cannot change when rescheduling — only scheduled times",
			})
		}

		const children = await db
			.select({
				id: appointments.id,
				status: appointments.status,
				durationMinutes: appointments.durationMinutes,
				sessionSignerSlots: appointments.sessionSignerSlots,
				appointmentPurpose: appointments.appointmentPurpose,
			})
			.from(appointments)
			.where(
				and(
					eq(appointments.parentAppointmentId, appointmentId),
					inArray(appointments.status, ["confirmed", "in_session"])
				)
			)
			.orderBy(asc(appointments.createdAt), asc(appointments.id))

		const topologyError = renRescheduleTopologyError({
			nextSlots,
			childCount: children.length,
		})
		if (topologyError) {
			throw new ORPCError("BAD_REQUEST", { message: topologyError })
		}

		/** Include ended split children so fully signed meetings still block reschedule. */
		const signingChildIds = (
			await db
				.select({ id: appointments.id })
				.from(appointments)
				.where(eq(appointments.parentAppointmentId, appointmentId))
		).map(child => child.id)
		const signingAppointmentIds = [appointmentId, ...signingChildIds]
		const signingMsrRows = await db
			.select({
				signerRole: meetingSignatureRequests.signerRole,
				status: meetingSignatureRequests.status,
				documentFileObjectId: meetingSignatureRequests.documentFileObjectId,
				signingOrder: meetingSignatureRequests.signingOrder,
			})
			.from(meetingSignatureRequests)
			.where(inArray(meetingSignatureRequests.appointmentId, signingAppointmentIds))
			.orderBy(asc(meetingSignatureRequests.signingOrder))
		if (renRescheduleBlockedByCompletedSigning(signingMsrRows)) {
			throw new ORPCError("BAD_REQUEST", {
				message: REN_RESCHEDULE_ALL_DOCUMENTS_SIGNED_MESSAGE,
			})
		}

		const changedIndexes = changedSessionSignerSlotIndexes(
			currentSlots.length === nextSlots.length
				? currentSlots
				: nextSlots.map((slot, index) => currentSlots[index] ?? slot),
			nextSlots
		)
		if (!changedIndexes.length) {
			return (await this.shapeMany([row]))[0]!
		}

		const signedSlotError = rescheduleSignedSignerSlotError({
			nextSlots,
			changedIndexes,
			msrRows: signingMsrRows,
		})
		if (signedSlotError) {
			throw new ORPCError("BAD_REQUEST", { message: signedSlotError })
		}

		const nextNonEnp = nonEnpSessionSignerSlots(nextSlots)
		const liveAnalysis = analyzeRenLiveReschedule({
			parentStatus: row.status,
			children: children.map(child => ({
				id: child.id,
				status: child.status,
				sessionSignerSlots: (child.sessionSignerSlots ?? null) as Array<{
					role: string
					scheduledAt: string
				}> | null,
			})),
			nextNonEnpSlots: nextNonEnp,
		})
		if (liveAnalysis.error) {
			throw new ORPCError("BAD_REQUEST", { message: liveAnalysis.error })
		}
		/**
		 * Mid-session REN reschedule always ends the live room(s), returns appointments to
		 * confirmed, and banks leftover meeting minutes onto durationMinutes for the next Start.
		 */
		const wasLive = liveAnalysis.wasLive
		const { liveChildIds } = liveAnalysis

		const earliestIso =
			earliestOpenSessionSignerScheduledAt(nextSlots, signingMsrRows) ??
			earliestSessionSignerScheduledAt(nextSlots)
		const earliestAt = earliestIso ? new Date(earliestIso) : row.scheduledAt
		const now = new Date()
		const quoteScheduledAt = areSignerSchedulesShared(nextNonEnp) ? earliestAt : null
		const leadMinutes = env.APPOINTMENT_SESSION_LEAD_MINUTES
		const touchedChildIds: string[] = []
		const parentNextStatus =
			wasLive && row.status === "in_session" ? ("confirmed" as const) : row.status
		const roomEndIds = new Set<string>()
		if (row.status === "in_session") roomEndIds.add(appointmentId)
		for (const id of liveChildIds) roomEndIds.add(id)

		const leftoverByAppointmentId = new Map<string, number>()
		if (roomEndIds.size > 0) {
			const liveRooms = await db
				.select({
					appointmentId: sessionRooms.appointmentId,
					meetingEndsAt: sessionRooms.meetingEndsAt,
				})
				.from(sessionRooms)
				.where(
					and(inArray(sessionRooms.appointmentId, [...roomEndIds]), isNull(sessionRooms.endedAt))
				)
			const roomByAppointmentId = new Map(
				liveRooms.map(room => [room.appointmentId, room.meetingEndsAt] as const)
			)
			if (roomEndIds.has(appointmentId)) {
				leftoverByAppointmentId.set(
					appointmentId,
					renRescheduleLeftoverMinutes({
						meetingEndsAt: roomByAppointmentId.get(appointmentId) ?? null,
						now,
						fallbackDurationMinutes: row.durationMinutes,
					})
				)
			}
			for (const child of children) {
				if (!roomEndIds.has(child.id)) continue
				leftoverByAppointmentId.set(
					child.id,
					renRescheduleLeftoverMinutes({
						meetingEndsAt: roomByAppointmentId.get(child.id) ?? null,
						now,
						fallbackDurationMinutes: child.durationMinutes,
					})
				)
			}
		}

		const parentDurationMinutes = leftoverByAppointmentId.get(appointmentId) ?? row.durationMinutes

		if (wasLive) {
			await this.tokens.chargeEnpRenRescheduleToken({
				userId: row.enpUserId,
				appointmentId,
			})
		} else {
			await this.chargeEnpInitiatedReschedule({
				userId: row.enpUserId,
				appointmentId,
				fingerprint: nextSlots.map(slot => `${slot.role}:${slot.scheduledAt}`).join("|"),
			})
		}

		const signingOrderChangedAppointmentIds: string[] = []

		await db.transaction(async tx => {
			const parentCanStart =
				children.length > 0
					? false
					: computeCanStart({
							status: parentNextStatus,
							scheduledAt: earliestAt,
							durationMinutes: parentDurationMinutes,
							now,
							leadMinutes,
							appointmentPurpose: row.appointmentPurpose,
						})
			await tx
				.update(appointments)
				.set({
					sessionSignerSlots: nextSlots,
					sessionSignerRoles: rolesFromSessionSignerSlots(nextSlots),
					expectedSessionSignerCount: nextSlots.length,
					scheduledAt: earliestAt,
					...(parentDurationMinutes !== row.durationMinutes
						? { durationMinutes: parentDurationMinutes }
						: {}),
					...(parentNextStatus !== row.status ? { status: parentNextStatus } : {}),
					canStart: parentCanStart,
					...(row.status === "in_session" ? { canRejoin: false } : {}),
					rescheduledAt: now,
					updatedAt: now,
				})
				.where(eq(appointments.id, appointmentId))

			await tx
				.update(appointmentDocuments)
				.set({
					sessionSignerSlots: nextSlots,
					sessionSignerRoles: rolesFromSessionSignerSlots(nextSlots),
					expectedSessionSignerCount: nextSlots.length,
				})
				.where(eq(appointmentDocuments.appointmentId, appointmentId))

			for (let i = 0; i < children.length; i++) {
				const child = children[i]!
				const slot = nextNonEnp[i]!
				const childSlots: SessionSignerSlot[] = [
					{ role: "enp", scheduledAt: slot.scheduledAt },
					slot,
				]
				const scheduledAt = new Date(slot.scheduledAt)
				const childNextStatus =
					child.status === "in_session" ? ("confirmed" as const) : child.status
				const childDurationMinutes = leftoverByAppointmentId.get(child.id) ?? child.durationMinutes
				const canStart = computeCanStart({
					status: childNextStatus,
					scheduledAt,
					durationMinutes: childDurationMinutes,
					now,
					leadMinutes,
					appointmentPurpose: child.appointmentPurpose,
				})
				await tx
					.update(appointments)
					.set({
						scheduledAt,
						sessionSignerSlots: childSlots,
						sessionSignerRoles: rolesFromSessionSignerSlots(childSlots),
						expectedSessionSignerCount: 2,
						...(childDurationMinutes !== child.durationMinutes
							? { durationMinutes: childDurationMinutes }
							: {}),
						...(childNextStatus !== child.status ? { status: childNextStatus } : {}),
						canStart,
						...(child.status === "in_session" ? { canRejoin: false } : {}),
						rescheduledAt: now,
						updatedAt: now,
					})
					.where(eq(appointments.id, child.id))
				await tx
					.update(appointmentDocuments)
					.set({
						sessionSignerSlots: childSlots,
						sessionSignerRoles: rolesFromSessionSignerSlots(childSlots),
						expectedSessionSignerCount: 2,
					})
					.where(eq(appointmentDocuments.appointmentId, child.id))
				touchedChildIds.push(child.id)
			}

			const reviewRows = await tx
				.select({ id: documentReviewRequests.id })
				.from(documentReviewRequests)
				.where(eq(documentReviewRequests.approvedAppointmentId, appointmentId))

			for (const review of reviewRows) {
				await tx
					.update(documentReviewRequests)
					.set({
						sessionSignerSlots: nextSlots,
						sessionSignerRoles: rolesFromSessionSignerSlots(nextSlots),
						expectedSessionSignerCount: nextSlots.length,
						quoteScheduledAt,
						updatedAt: now,
					})
					.where(eq(documentReviewRequests.id, review.id))
				await tx
					.update(documentReviewRequestFiles)
					.set({
						sessionSignerSlots: nextSlots,
						sessionSignerRoles: rolesFromSessionSignerSlots(nextSlots),
						expectedSessionSignerCount: nextSlots.length,
					})
					.where(eq(documentReviewRequestFiles.reviewRequestId, review.id))
			}

			/**
			 * Signing gates read meeting_signature_requests.scheduledAt. Without this sync, a live
			 * REN can be rescheduled while Sign Document still says "Available at <old quote time>".
			 * After times move, pending co-signers on the same document must also follow earliest
			 * schedule for signingOrder (signed stay fixed; notary last).
			 */
			const parentMsrRows = await tx
				.select({
					id: meetingSignatureRequests.id,
					signerRole: meetingSignatureRequests.signerRole,
					status: meetingSignatureRequests.status,
					documentFileObjectId: meetingSignatureRequests.documentFileObjectId,
					signingOrder: meetingSignatureRequests.signingOrder,
					scheduledAt: meetingSignatureRequests.scheduledAt,
				})
				.from(meetingSignatureRequests)
				.where(eq(meetingSignatureRequests.appointmentId, appointmentId))
				.orderBy(asc(meetingSignatureRequests.signingOrder))
			const parentScheduleUpdates = meetingSignatureScheduleUpdatesFromSlots({
				nextSlots,
				changedIndexes,
				msrRows: parentMsrRows,
			})
			for (const update of parentScheduleUpdates) {
				await tx
					.update(meetingSignatureRequests)
					.set({ scheduledAt: update.scheduledAt, updatedAt: now })
					.where(eq(meetingSignatureRequests.id, update.id))
			}
			const parentOrderUpdates = meetingSignatureOrderUpdatesFromSchedules({
				msrRows: withMergedMeetingSignatureSchedules(parentMsrRows, parentScheduleUpdates),
			})
			for (const update of parentOrderUpdates) {
				await tx
					.update(meetingSignatureRequests)
					.set({ signingOrder: update.signingOrder, updatedAt: now })
					.where(eq(meetingSignatureRequests.id, update.id))
			}
			if (parentOrderUpdates.length > 0) {
				signingOrderChangedAppointmentIds.push(appointmentId)
			}

			for (let i = 0; i < children.length; i++) {
				const child = children[i]!
				const slot = nextNonEnp[i]
				if (!slot || !touchedChildIds.includes(child.id)) continue
				const childSlots: SessionSignerSlot[] = [
					{ role: "enp", scheduledAt: slot.scheduledAt },
					slot,
				]
				const childChanged = changedSessionSignerSlotIndexes(
					(child.sessionSignerSlots ?? []) as SessionSignerSlot[],
					childSlots
				)
				if (!childChanged.length) continue
				const childMsrRows = await tx
					.select({
						id: meetingSignatureRequests.id,
						signerRole: meetingSignatureRequests.signerRole,
						status: meetingSignatureRequests.status,
						documentFileObjectId: meetingSignatureRequests.documentFileObjectId,
						signingOrder: meetingSignatureRequests.signingOrder,
					})
					.from(meetingSignatureRequests)
					.where(eq(meetingSignatureRequests.appointmentId, child.id))
					.orderBy(asc(meetingSignatureRequests.signingOrder))
				for (const update of meetingSignatureScheduleUpdatesFromSlots({
					nextSlots: childSlots,
					changedIndexes: childChanged,
					msrRows: childMsrRows,
				})) {
					await tx
						.update(meetingSignatureRequests)
						.set({ scheduledAt: update.scheduledAt, updatedAt: now })
						.where(eq(meetingSignatureRequests.id, update.id))
				}
			}
		})

		for (const id of roomEndIds) {
			try {
				await this.sessions.endRoomForAppointment(id, { reason: "rescheduled" })
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`endRoom after REN live reschedule appointment=…${id.slice(-8)}: ${msg.slice(0, 200)}`
				)
			}
		}

		await this.notifyRenSignerScheduleChanges({
			enpUserId: row.enpUserId,
			clientUserId: row.clientUserId,
			appointmentId,
			documentTitle: row.title,
			nextSlots,
			changedIndexes,
			wasLive,
		})

		const guestResendTargets: Array<{ id: string; previousSlots: SessionSignerSlot[] }> = [
			{ id: appointmentId, previousSlots: currentSlots },
			...children
				.filter(child => touchedChildIds.includes(child.id))
				.map(child => ({
					id: child.id,
					previousSlots: (child.sessionSignerSlots ?? []) as SessionSignerSlot[],
				})),
		]
		for (const target of guestResendTargets) {
			try {
				await this.sessions.resendGuestInvitesAfterReschedule(target.id, target.previousSlots)
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`resend guest invites after REN reschedule appointment=…${target.id.slice(-8)}: ${msg.slice(0, 200)}`
				)
			}
		}

		const emitStatus = parentNextStatus
		const emitIds = [appointmentId, ...touchedChildIds]
		for (const id of emitIds) {
			const payload = {
				appointmentId: id,
				status: emitStatus,
				...(id === appointmentId ? { reason: "rescheduled" as const } : {}),
			}
			this.events.emitToUser(row.enpUserId, "appointments:updated", payload)
			if (row.clientUserId && row.clientUserId !== row.enpUserId) {
				this.events.emitToUser(row.clientUserId, "appointments:updated", payload)
			}
		}

		for (const id of signingOrderChangedAppointmentIds) {
			await this.emitMeetingSigningUpdatedAfterReschedule(id)
		}

		return this.getOne(ctx, appointmentId)
	}

	async rescheduleConsultation(
		ctx: QlegalSessionContext | null,
		input: RescheduleConsultation
	): Promise<Appointment> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		if (!(await this.isEnpActor(ctx))) {
			throw new ORPCError("FORBIDDEN", { message: "Only ENPs can reschedule consultations" })
		}

		const appointmentId = input.id
		const scheduledAt = new Date(input.scheduledAt)
		if (Number.isNaN(scheduledAt.getTime())) {
			throw new ORPCError("BAD_REQUEST", { message: "Invalid consultation schedule time" })
		}
		if (scheduledAt.getTime() <= Date.now()) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Choose a consultation time in the future",
			})
		}

		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		if (row.enpUserId !== ctx.userId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the assigned lawyer can reschedule this consultation",
			})
		}
		if ((row.appointmentPurpose ?? "notarization") !== "consultation") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Use signer schedule reschedule for notarization meetings",
			})
		}
		if (!sessionUsesVideoMeeting(row.sessionMode)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Only remote consultations can be rescheduled here",
			})
		}
		if (row.status !== "confirmed" && row.status !== "in_session") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Only confirmed or in-session consultations can be rescheduled",
			})
		}
		if (row.scheduledAt.getTime() === scheduledAt.getTime()) {
			return this.getOne(ctx, appointmentId)
		}

		await this.chargeEnpInitiatedReschedule({
			userId: row.enpUserId,
			appointmentId,
			fingerprint: scheduledAt.toISOString(),
		})

		const now = new Date()
		const wasLive = row.status === "in_session"
		const nextStatus = "confirmed" as const
		const canStart = computeCanStart({
			status: nextStatus,
			scheduledAt,
			durationMinutes: row.durationMinutes,
			now,
			leadMinutes: env.APPOINTMENT_SESSION_LEAD_MINUTES,
			appointmentPurpose: "consultation",
		})

		await db.transaction(async tx => {
			const updated = await tx
				.update(appointments)
				.set({
					scheduledAt,
					status: nextStatus,
					canStart,
					canRejoin: false,
					rescheduledAt: now,
					updatedAt: now,
				})
				.where(
					and(
						eq(appointments.id, appointmentId),
						inArray(appointments.status, ["confirmed", "in_session"])
					)
				)
				.returning({ id: appointments.id })
			if (updated.length === 0) {
				throw new ORPCError("CONFLICT", {
					message:
						"This consultation changed before it could be rescheduled. Refresh and try again.",
				})
			}

			const reviewRows = await tx
				.select({ id: documentReviewRequests.id })
				.from(documentReviewRequests)
				.where(eq(documentReviewRequests.approvedAppointmentId, appointmentId))

			for (const review of reviewRows) {
				await tx
					.update(documentReviewRequests)
					.set({
						quoteScheduledAt: scheduledAt,
						updatedAt: now,
					})
					.where(eq(documentReviewRequests.id, review.id))
			}
		})

		if (wasLive) {
			try {
				await this.sessions.endRoomForAppointment(appointmentId, { reason: "rescheduled" })
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`endRoom after consultation reschedule appointment=…${appointmentId.slice(-8)}: ${msg.slice(0, 200)}`
				)
			}
		}

		await this.notifyConsultationRescheduled({
			enpUserId: row.enpUserId,
			clientUserId: row.clientUserId,
			appointmentId,
			title: row.title,
			scheduledAt,
			wasLive,
		})

		const payload = { appointmentId, status: nextStatus, reason: "rescheduled" as const }
		this.events.emitToUser(row.enpUserId, "appointments:updated", payload)
		if (row.clientUserId && row.clientUserId !== row.enpUserId) {
			this.events.emitToUser(row.clientUserId, "appointments:updated", payload)
		}
		this.notifySecretaryUsersForEnp(row.enpUserId, "appointments:updated", payload)

		return this.getOne(ctx, appointmentId)
	}

	/**
	 * Debit 1 Qredit (PHP 50) from the ENP or lawyer before any schedule write.
	 * The key is the target schedule, so a retry after a failed write does not
	 * charge again and does not leave a half-applied reschedule.
	 */
	private async chargeEnpInitiatedReschedule(input: {
		userId: string
		appointmentId: string
		fingerprint: string
	}): Promise<void> {
		await this.tokens.chargeEnpRescheduleToken({
			userId: input.userId,
			appointmentId: input.appointmentId,
			rescheduleKey: `enp:${input.appointmentId}:${input.fingerprint}`,
			audience: "enp",
		})
	}

	/**
	 * Client moves the schedule. Before payment this is free. After a succeeded
	 * session payment, the new time is saved only once the client pays 1 Qredit
	 * (PHP 50). The ENP or lawyer is not debited.
	 */
	async beginClientReschedule(
		ctx: QlegalSessionContext | null,
		input: { id: string; scheduledAt: string }
	): Promise<{
		applied: boolean
		paymentRequired: boolean
		amountPhp: number
		paymentIntentId: string | null
		checkoutUrl: string | null
		message: string
	}> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const scheduledAt = new Date(input.scheduledAt)
		if (Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now()) {
			throw new ORPCError("BAD_REQUEST", { message: "Choose a time in the future" })
		}
		const [row] = await db.select().from(appointments).where(eq(appointments.id, input.id)).limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Appointment ${input.id} not found` })
		if (row.clientUserId !== ctx.userId) {
			throw new ORPCError("FORBIDDEN", { message: "Only the client can reschedule from here" })
		}
		if (row.status === "ended" || row.status === "cancelled" || row.status === "declined") {
			throw new ORPCError("BAD_REQUEST", {
				message: "This appointment can no longer be rescheduled",
			})
		}
		if (row.scheduledAt.getTime() === scheduledAt.getTime()) {
			return {
				applied: true,
				paymentRequired: false,
				amountPhp: 0,
				paymentIntentId: null,
				checkoutUrl: null,
				message: "That is already the scheduled time.",
			}
		}

		const paid = await this.findSucceededMeetingPaymentIntent(input.id)
		if (!clientRescheduleRequiresFee(Boolean(paid))) {
			await applyClientRescheduleSchedule({ appointmentId: input.id, scheduledAt })
			return {
				applied: true,
				paymentRequired: false,
				amountPhp: 0,
				paymentIntentId: null,
				checkoutUrl: null,
				message: "The schedule was updated. There is no charge before payment.",
			}
		}

		if (!isMeetingPaymentProviderConfigured()) {
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message:
					"Online checkout is not configured, so the 1 Qredit (PHP 50) reschedule fee cannot be collected. The schedule was not changed.",
			})
		}

		const rescheduleKey = clientRescheduleKey(input.id, scheduledAt.toISOString())
		const [openFee] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, input.id),
					eq(paymentIntents.purpose, "reschedule_fee"),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)
			.orderBy(desc(paymentIntents.createdAt))
			.limit(1)
		const openMeta =
			openFee && typeof openFee.metadata === "object" && openFee.metadata
				? (openFee.metadata as { rescheduleKey?: string; checkoutUrl?: string })
				: null
		if (openFee && openMeta?.rescheduleKey === rescheduleKey && openMeta.checkoutUrl) {
			return {
				applied: false,
				paymentRequired: true,
				amountPhp: CLIENT_RESCHEDULE_FEE_PHP,
				paymentIntentId: openFee.id,
				checkoutUrl: openMeta.checkoutUrl,
				message: CLIENT_RESCHEDULE_CHECKOUT_MESSAGE,
			}
		}

		const metadata: ClientRescheduleMetadata = {
			kind: "client_reschedule",
			appointmentId: input.id,
			scheduledAt: scheduledAt.toISOString(),
			rescheduleKey,
			enpUserId: row.enpUserId,
		}
		const now = new Date()
		const [intent] = await db
			.insert(paymentIntents)
			.values({
				userId: row.clientUserId,
				appointmentId: input.id,
				amount: CLIENT_RESCHEDULE_FEE_PHP,
				currency: "PHP",
				status: "pending",
				description: `Reschedule fee · ${row.title}`.slice(0, 500),
				purpose: "reschedule_fee",
				provider: "tlpe",
				metadata,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!intent) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Could not start the reschedule payment",
			})
		}

		const [clientUser] = await db
			.select({ email: users.email, name: users.name })
			.from(users)
			.where(eq(users.id, row.clientUserId))
			.limit(1)
		try {
			const link = await this.tlpe.createEasyPaymentLink({
				amountPhp: CLIENT_RESCHEDULE_FEE_PHP,
				transactionId: intent.id,
				description: `Reschedule fee · ${row.title}`,
				customer: { email: clientUser?.email, name: clientUser?.name },
			})
			const gatewayId = link.tlpeTransactionId ?? extractTlpeTransactionIdFromCheckoutUrl(link.link)
			await db
				.update(paymentIntents)
				.set({
					status: "processing",
					...(gatewayId ? { externalId: gatewayId } : {}),
					metadata: { ...metadata, checkoutUrl: link.link },
					updatedAt: new Date(),
				})
				.where(eq(paymentIntents.id, intent.id))
			return {
				applied: false,
				paymentRequired: true,
				amountPhp: CLIENT_RESCHEDULE_FEE_PHP,
				paymentIntentId: intent.id,
				checkoutUrl: link.link,
				message: CLIENT_RESCHEDULE_CHECKOUT_MESSAGE,
			}
		} catch (error) {
			await db
				.update(paymentIntents)
				.set({ status: "cancelled", updatedAt: new Date() })
				.where(eq(paymentIntents.id, intent.id))
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message:
					error instanceof Error
						? error.message
						: "Could not open checkout. The schedule was not changed.",
			})
		}
	}

	private async notifyConsultationRescheduled(args: {
		enpUserId: string
		clientUserId: string | null
		appointmentId: string
		title: string
		scheduledAt: Date
		wasLive: boolean
	}): Promise<void> {
		if (!args.clientUserId || args.clientUserId === args.enpUserId) return
		const scheduleLabel = formatIenScheduleLabel(args.scheduledAt.toISOString())
		const content = [
			"Consultation rescheduled",
			`Appointment: ${args.title}`,
			"",
			scheduleLabel ? `New time: ${scheduleLabel}` : "A new time was set.",
			"",
			...(args.wasLive
				? [
						"The live consultation was ended and the appointment is confirmed again for the new time.",
						"",
					]
				: []),
			"Open the appointment for the updated consultation time.",
		].join("\n")
		try {
			const sent = await this.messages.sendDirectTextMessage({
				senderUserId: args.enpUserId,
				recipientUserId: args.clientUserId,
				content,
			})
			if (!sent) {
				this.log.warn(
					`Consultation reschedule DM not delivered appointment=…${args.appointmentId.slice(-8)}`
				)
			}
		} catch (error) {
			this.log.warn(
				`Failed consultation reschedule DM: ${error instanceof Error ? error.message : String(error)}`
			)
		}
	}

	/** QChat notice to the principal when their lawyer cancels a consultation booking. */
	private async notifyConsultationCancelledByEnp(args: {
		enpUserId: string
		clientUserId: string | null
		appointmentId: string
		title: string
		scheduledAt: Date
		reason: string
		enpName?: string | null
	}): Promise<void> {
		if (!args.clientUserId || args.clientUserId === args.enpUserId) return
		const scheduleLabel = formatIenScheduleLabel(args.scheduledAt.toISOString())
		const notary = args.enpName?.trim() || "Your lawyer"
		const content = [
			"Consultation cancelled",
			`Appointment: ${args.title}`,
			"",
			scheduleLabel ? `Scheduled time: ${scheduleLabel}` : null,
			`${notary} cancelled this consultation booking.`,
			args.reason ? `Reason: ${args.reason}` : null,
			"",
			"Payment: The platform fee and EDST are non-refundable. Any refund of the notarial act fee is between you and the ENP. The platform does not decide or issue that refund. Open Transactions for details, or contact support if you need help with this payment.",
			"",
			"Open Transactions to review this booking or book another consultation.",
		]
			.filter((line): line is string => line !== null)
			.join("\n")
		try {
			const sent = await this.messages.sendDirectTextMessage({
				senderUserId: args.enpUserId,
				recipientUserId: args.clientUserId,
				content,
			})
			if (!sent) {
				this.log.warn(
					`Consultation cancel DM not delivered appointment=…${args.appointmentId.slice(-8)}`
				)
			}
		} catch (error) {
			this.log.warn(
				`Failed consultation cancel DM: ${error instanceof Error ? error.message : String(error)}`
			)
		}
	}

	/** Refresh meeting signer roster after reschedule rewrites signingOrder from schedules. */
	private async emitMeetingSigningUpdatedAfterReschedule(appointmentId: string): Promise<void> {
		const [apt] = await db
			.select({ clientUserId: appointments.clientUserId, enpUserId: appointments.enpUserId })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		const msrRows = await db
			.select({
				signerUserId: meetingSignatureRequests.signerUserId,
				documentFileObjectId: meetingSignatureRequests.documentFileObjectId,
			})
			.from(meetingSignatureRequests)
			.where(eq(meetingSignatureRequests.appointmentId, appointmentId))

		const notifyUserIds = new Set<string>()
		if (apt?.clientUserId) notifyUserIds.add(apt.clientUserId)
		if (apt?.enpUserId) notifyUserIds.add(apt.enpUserId)
		for (const row of msrRows) notifyUserIds.add(row.signerUserId)

		const [room] = await db
			.select({ id: sessionRooms.id })
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, appointmentId))
			.limit(1)
		if (room) {
			const guests = await db
				.select({ userId: sessionRoomGuests.userId })
				.from(sessionRoomGuests)
				.where(eq(sessionRoomGuests.sessionRoomId, room.id))
			for (const guest of guests) notifyUserIds.add(guest.userId)
		}

		const documentIds = [...new Set(msrRows.map(r => r.documentFileObjectId).filter(Boolean))]
		const payloads =
			documentIds.length > 0
				? documentIds.map(documentFileObjectId => ({ appointmentId, documentFileObjectId }))
				: [{ appointmentId }]

		for (const payload of payloads) {
			for (const userId of notifyUserIds) {
				this.events.emitToUser(userId, "session:meeting-signing-updated", payload)
			}
			if (room) {
				this.events.emitToSession(room.id, "session:meeting-signing-updated", payload)
			}
		}
	}

	private async notifyRenSignerScheduleChanges(args: {
		enpUserId: string
		clientUserId: string
		appointmentId: string
		documentTitle: string
		nextSlots: SessionSignerSlot[]
		changedIndexes: number[]
		wasLive?: boolean
	}): Promise<void> {
		if (!args.clientUserId || args.clientUserId === args.enpUserId) return
		const changedNonEnp = args.changedIndexes
			.map(index => args.nextSlots[index])
			.filter((slot): slot is SessionSignerSlot => slot?.role !== "enp")
		if (!changedNonEnp.length) return

		const lines = changedNonEnp.map(slot => {
			const roleLabel = slot.role === "witness" ? "Witness" : "Client"
			const scheduleLabel = formatIenScheduleLabel(slot.scheduledAt)
			return scheduleLabel ? `${roleLabel}: ${scheduleLabel}` : roleLabel
		})
		const content = [
			"Signer meeting schedules updated",
			`Appointment: ${args.documentTitle}`,
			"",
			...lines,
			"",
			...(args.wasLive
				? [
						"The live meeting was closed and the appointment is confirmed again for the new time.",
						"1 Qredit was charged for rescheduling during an ongoing session.",
						"",
					]
				: []),
			"Open the appointment for the updated meeting times.",
		].join("\n")

		try {
			const sent = await this.messages.sendDirectTextMessage({
				senderUserId: args.enpUserId,
				recipientUserId: args.clientUserId,
				content,
			})
			if (!sent) {
				this.log.warn(
					`REN schedule-update DM not delivered appointment=…${args.appointmentId.slice(-8)}`
				)
			}
			const firstChanged = changedNonEnp[0]
			if (firstChanged) {
				await this.emailSignerScheduleChange({
					userId: args.clientUserId,
					documentTitle: args.documentTitle,
					scheduledAt: firstChanged.scheduledAt,
					url: `${publicAppUrl()}/appointments/${encodeURIComponent(args.appointmentId)}`,
				})
			}
		} catch (error) {
			this.log.warn(
				`Failed REN schedule-update DM: ${error instanceof Error ? error.message : String(error)}`
			)
		}
	}

	private async notifyIenSignerScheduleChanges(args: {
		enpUserId: string
		appointmentId: string
		documentTitle: string
		nextSlots: SessionSignerSlot[]
		changedIndexes: number[]
		msrRows: Array<{
			signerUserId: string
			signerRole: string
			status: string
			documentFileObjectId: string
			signingOrder: number
		}>
	}): Promise<void> {
		const projects = await db
			.select({
				id: quicksignProjects.id,
				documentFileObjectId: quicksignProjects.documentFileObjectId,
				title: quicksignProjects.title,
				principalSigningInviteSentAt: quicksignProjects.principalSigningInviteSentAt,
				witnessSigningInvitesSentAt: quicksignProjects.witnessSigningInvitesSentAt,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.appointmentId, args.appointmentId))

		if (!projects.length) return

		const msrByRoleDoc = new Map<string, typeof args.msrRows>()
		for (const msr of args.msrRows) {
			const key = `${msr.signerRole}:${msr.documentFileObjectId}`
			const bucket = msrByRoleDoc.get(key) ?? []
			bucket.push(msr)
			msrByRoleDoc.set(key, bucket)
		}
		for (const bucket of msrByRoleDoc.values()) {
			bucket.sort((a, b) => a.signingOrder - b.signingOrder)
		}

		for (const project of projects) {
			for (const slotIndex of args.changedIndexes) {
				const slot = args.nextSlots[slotIndex]!
				if (slot.role === "enp") continue
				const inviteSent =
					slot.role === "witness"
						? Boolean(project.witnessSigningInvitesSentAt)
						: Boolean(project.principalSigningInviteSentAt)
				if (!inviteSent) continue

				const meetingRole = meetingRoleFromSessionSlotRole(slot.role)
				const occurrence = sessionSlotRoleOccurrenceIndex(args.nextSlots, slotIndex)
				const bucket = msrByRoleDoc.get(`${meetingRole}:${project.documentFileObjectId}`) ?? []
				const match = bucket[occurrence]
				if (!match || match.status === "signed") continue
				if (match.signerUserId === args.enpUserId) continue

				const scheduleLabel = formatIenScheduleLabel(slot.scheduledAt)
				const signDocumentUrl = this.ienAttestation.buildIenSignPageUrl(
					args.appointmentId,
					project.documentFileObjectId,
					slot.role === "witness" ? "witness" : "principal"
				)
				const roleLabel = slot.role === "witness" ? "Witness" : "Principal"
				const title = project.title?.trim() || args.documentTitle || "Untitled document"
				const content = [
					`Signing schedule updated — ${roleLabel}`,
					`Document: ${title}`,
					...(scheduleLabel ? [`Scheduled signing: ${scheduleLabel}`] : []),
					"",
					"Your signing link is unchanged:",
					signDocumentUrl,
				].join("\n")

				try {
					const sent = await this.messages.sendDirectTextMessage({
						senderUserId: args.enpUserId,
						recipientUserId: match.signerUserId,
						content,
					})
					if (!sent) {
						this.log.warn(
							`IEN schedule-update DM not delivered appointment=…${args.appointmentId.slice(-8)} role=${slot.role}`
						)
					}
					await this.emailSignerScheduleChange({
						userId: match.signerUserId,
						documentTitle: title,
						scheduledAt: slot.scheduledAt,
						url: signDocumentUrl,
					})
				} catch (error) {
					this.log.warn(
						`Failed IEN schedule-update DM: ${
							error instanceof Error ? error.message : String(error)
						}`
					)
				}
			}
		}
	}

	async listBookedDocumentTypes(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<AppointmentBookedDocumentType[]> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		await this.assertAppointmentParticipantAccess(ctx, row, { allowViewOnlySecretary: true })

		return this.loadBookedDocumentTypes(appointmentId)
	}

	private async loadBookedDocumentTypes(
		appointmentId: string
	): Promise<AppointmentBookedDocumentType[]> {
		const rows = await db
			.select({
				id: enpDocumentTypes.id,
				name: enpDocumentTypes.name,
				pricePhpSnapshot: appointmentDocumentTypes.pricePhpSnapshot,
			})
			.from(appointmentDocumentTypes)
			.innerJoin(
				enpDocumentTypes,
				eq(enpDocumentTypes.id, appointmentDocumentTypes.enpDocumentTypeId)
			)
			.where(eq(appointmentDocumentTypes.appointmentId, appointmentId))
			.orderBy(enpDocumentTypes.name)

		return rows.map(r => ({
			id: r.id,
			name: r.name.trim(),
			pricePhpSnapshot: Math.floor(r.pricePhpSnapshot),
		}))
	}

	async getDocumentTypeOverview(
		ctx: QlegalSessionContext | null
	): Promise<EnpDocumentTypeOverview> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		if (!(await this.isEnpActor(ctx))) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only ENPs can view document type overview statistics",
			})
		}

		return this.buildDocumentTypeOverview(ctx)
	}

	private async isEnpActor(ctx: QlegalSessionContext): Promise<boolean> {
		if (ctx.role === "enp") return true
		const [enp] = await db
			.select({ userId: enpProfiles.userId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, ctx.userId))
			.limit(1)
		return Boolean(enp)
	}

	private async buildDocumentTypeOverview(
		ctx: QlegalSessionContext
	): Promise<EnpDocumentTypeOverview> {
		const rows = await db
			.select({
				appointmentId: appointmentDocuments.appointmentId,
				documentType: appointmentDocuments.documentType,
				enpDocumentTypeName: enpDocumentTypes.name,
				appointmentTitle: appointments.title,
			})
			.from(appointmentDocuments)
			.innerJoin(appointments, eq(appointments.id, appointmentDocuments.appointmentId))
			.innerJoin(fileObjects, eq(fileObjects.id, appointmentDocuments.fileObjectId))
			.leftJoin(enpDocumentTypes, eq(enpDocumentTypes.id, appointmentDocuments.enpDocumentTypeId))
			.where(
				and(
					eq(appointments.enpUserId, ctx.userId),
					completedAppointmentForOverviewWhere(),
					inArray(fileObjects.purpose, ["appointment_attachment", "qs_original"]),
					isNull(fileObjects.deletedAt)
				)
			)

		const appointmentIds = [...new Set(rows.map(row => row.appointmentId))]
		const [reviewTitlesByAppointment, singleBookedTypeByAppointment, enpCustomInstrumentNames] =
			await Promise.all([
				this.loadReviewRequestTitlesByAppointment(appointmentIds),
				this.loadSingleBookedTypeNameByAppointment(appointmentIds),
				this.loadEnpCustomInstrumentNames(ctx.userId),
			])

		const fromAppointments = aggregateDocumentTypeOverview(
			rows.map(row => ({
				...row,
				reviewRequestTitle: reviewTitlesByAppointment.get(row.appointmentId) ?? null,
			})),
			singleBookedTypeByAppointment,
			enpCustomInstrumentNames
		)

		const fromReviews = await this.buildDocumentTypeOverviewFromCompletedQuicksignReviews(
			ctx.userId,
			enpCustomInstrumentNames
		)

		return mergeDocumentTypeOverviews(fromAppointments, fromReviews)
	}

	private async loadEnpCustomInstrumentNames(enpUserId: string): Promise<Set<string>> {
		const rows = await db
			.select({ name: enpDocumentTypes.name })
			.from(enpDocumentTypes)
			.where(eq(enpDocumentTypes.enpUserId, enpUserId))

		return new Set(
			rows
				.map(row => row.name.trim().toLowerCase())
				.filter(name => name.length > 0 && !isNotarizationActInstrumentLabel(name))
		)
	}

	private async buildDocumentTypeOverviewFromCompletedQuicksignReviews(
		enpUserId: string,
		enpCustomInstrumentNames: ReadonlySet<string>
	): Promise<EnpDocumentTypeOverview> {
		const rows = await db
			.select({
				reviewTitle: documentReviewRequests.title,
				projectId: quicksignProjects.id,
			})
			.from(quicksignProjects)
			.innerJoin(
				documentReviewRequestFiles,
				eq(documentReviewRequestFiles.quicksignProjectId, quicksignProjects.id)
			)
			.innerJoin(
				documentReviewRequests,
				eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
			)
			.where(
				and(
					eq(documentReviewRequests.enpUserId, enpUserId),
					eq(documentReviewRequests.status, "approved"),
					eq(quicksignProjects.status, "completed")
				)
			)

		return aggregateDocumentTypeOverview(
			rows.map(row => ({
				appointmentId: row.projectId,
				documentType: row.reviewTitle,
				enpDocumentTypeName: null,
				appointmentTitle: row.reviewTitle,
				reviewRequestTitle: row.reviewTitle,
			})),
			new Map(),
			enpCustomInstrumentNames
		)
	}

	private async loadReviewRequestTitlesByAppointment(
		appointmentIds: string[]
	): Promise<Map<string, string>> {
		if (!appointmentIds.length) return new Map()

		const rows = await db
			.select({
				approvedAppointmentId: documentReviewRequests.approvedAppointmentId,
				quoteAppointmentId: documentReviewRequests.quoteAppointmentId,
				title: documentReviewRequests.title,
				updatedAt: documentReviewRequests.updatedAt,
			})
			.from(documentReviewRequests)
			.where(
				or(
					inArray(documentReviewRequests.approvedAppointmentId, appointmentIds),
					inArray(documentReviewRequests.quoteAppointmentId, appointmentIds)
				)
			)
			.orderBy(desc(documentReviewRequests.updatedAt))

		const titlesByAppointment = new Map<string, string>()
		for (const row of rows) {
			const title = row.title.trim()
			if (!title) continue
			for (const appointmentId of [row.approvedAppointmentId, row.quoteAppointmentId]) {
				if (!appointmentId || !appointmentIds.includes(appointmentId)) continue
				if (!titlesByAppointment.has(appointmentId)) {
					titlesByAppointment.set(appointmentId, title)
				}
			}
		}

		const quicksignRows = await db
			.select({
				appointmentId: quicksignProjects.appointmentId,
				title: documentReviewRequests.title,
				updatedAt: documentReviewRequests.updatedAt,
			})
			.from(quicksignProjects)
			.innerJoin(
				documentReviewRequestFiles,
				eq(documentReviewRequestFiles.quicksignProjectId, quicksignProjects.id)
			)
			.innerJoin(
				documentReviewRequests,
				eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
			)
			.where(
				and(
					inArray(quicksignProjects.appointmentId, appointmentIds),
					isNotNull(quicksignProjects.appointmentId)
				)
			)
			.orderBy(desc(documentReviewRequests.updatedAt))

		for (const row of quicksignRows) {
			const appointmentId = row.appointmentId?.trim()
			if (!appointmentId || !appointmentIds.includes(appointmentId)) continue
			const title = row.title.trim()
			if (!title) continue
			if (!titlesByAppointment.has(appointmentId)) {
				titlesByAppointment.set(appointmentId, title)
			}
		}

		return titlesByAppointment
	}

	private async loadSingleBookedTypeNameByAppointment(
		appointmentIds: string[]
	): Promise<Map<string, string>> {
		if (!appointmentIds.length) return new Map()

		const rows = await db
			.select({
				appointmentId: appointmentDocumentTypes.appointmentId,
				name: enpDocumentTypes.name,
				enpDocumentTypeId: appointmentDocumentTypes.enpDocumentTypeId,
			})
			.from(appointmentDocumentTypes)
			.innerJoin(
				enpDocumentTypes,
				eq(enpDocumentTypes.id, appointmentDocumentTypes.enpDocumentTypeId)
			)
			.where(inArray(appointmentDocumentTypes.appointmentId, appointmentIds))

		const typeIdsByAppointment = new Map<string, Set<string>>()
		const nameByAppointmentAndType = new Map<string, string>()
		for (const row of rows) {
			const typeIds = typeIdsByAppointment.get(row.appointmentId) ?? new Set<string>()
			typeIds.add(row.enpDocumentTypeId)
			typeIdsByAppointment.set(row.appointmentId, typeIds)
			nameByAppointmentAndType.set(`${row.appointmentId}:${row.enpDocumentTypeId}`, row.name.trim())
		}

		const singleBooked = new Map<string, string>()
		for (const [appointmentId, typeIds] of typeIdsByAppointment) {
			if (typeIds.size !== 1) continue
			const onlyTypeId = [...typeIds][0]
			if (!onlyTypeId) continue
			const name = nameByAppointmentAndType.get(`${appointmentId}:${onlyTypeId}`)
			if (name) singleBooked.set(appointmentId, name)
		}

		return singleBooked
	}

	private async resolveLinkedInstrumentDocumentType(
		appointmentId: string,
		appointmentTitle: string,
		input: { documentType: string; documentName: string; enpDocumentTypeId?: string }
	): Promise<string> {
		const bookedTypes = await this.loadBookedDocumentTypes(appointmentId)
		const bookedMatch = input.enpDocumentTypeId
			? bookedTypes.find(type => type.id === input.enpDocumentTypeId)?.name
			: bookedTypes.length === 1
				? bookedTypes[0]?.name
				: null
		const reviewRequestTitle = await loadReviewRequestTitleForAppointment(appointmentId)

		return resolveInstrumentDocumentType({
			documentType: input.documentType,
			reviewRequestTitle,
			appointmentTitle,
			fallbackTitle: bookedMatch ?? input.documentName,
		})
	}

	private async resolveBookedDocumentTypeForUpload(
		appointmentId: string,
		enpDocumentTypeId: string | undefined
	): Promise<{ enpDocumentTypeId: string; pricePhpSnapshot: number } | null> {
		const booked = await this.loadBookedDocumentTypes(appointmentId)
		if (booked.length === 0) {
			return null
		}
		const id = enpDocumentTypeId?.trim()
		if (!id) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Select which booked document type this upload is for",
			})
		}
		const match = booked.find(t => t.id === id)
		if (!match) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Document type is not part of this appointment booking",
			})
		}
		return {
			enpDocumentTypeId: match.id,
			pricePhpSnapshot: match.pricePhpSnapshot,
		}
	}

	async listAttachments(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<AppointmentAttachment[]> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		await this.assertAppointmentParticipantAccess(ctx, row, { allowViewOnlySecretary: true })

		await this.ensureConsultationMeetingDocumentsFromReview(row)

		try {
			const linkedReviewPromise = db
				.select({ signingMode: documentReviewRequests.signingMode })
				.from(documentReviewRequests)
				.where(eq(documentReviewRequests.approvedAppointmentId, appointmentId))
				.limit(1)
				.then(rows => rows[0])
			// Settled here so a rejection while the queries below run is not unhandled.
			void linkedReviewPromise.catch(() => undefined)
			const links = await db
				.select({
					fileObjectId: appointmentDocuments.fileObjectId,
					mime: fileObjects.mime,
					linkedAt: appointmentDocuments.createdAt,
					sizeBytes: fileObjects.sizeBytes,
					s3Key: fileObjects.s3Key,
					sha256: fileObjects.sha256,
					ownerUserId: fileObjects.ownerUserId,
					displayName: appointmentDocuments.displayName,
					documentType: appointmentDocuments.documentType,
					notarizationType: appointmentDocuments.notarizationType,
					enpDocumentTypeId: appointmentDocuments.enpDocumentTypeId,
					feePhp: appointmentDocuments.feePhp,
					feeRemarks: appointmentDocuments.feeRemarks,
					edstCount: appointmentDocuments.edstCount,
					edstAmountCentavos: appointmentDocuments.edstAmountCentavos,
					edstAtcCode: appointmentDocuments.edstAtcCode,
					expectedSessionSignerCount: appointmentDocuments.expectedSessionSignerCount,
					sessionSignerSlots: appointmentDocuments.sessionSignerSlots,
				})
				.from(appointmentDocuments)
				.innerJoin(fileObjects, eq(fileObjects.id, appointmentDocuments.fileObjectId))
				.where(
					and(
						eq(appointmentDocuments.appointmentId, appointmentId),
						// QuickSign-linked docs keep their original `qs_original` purpose, so accept
						// both — otherwise the uploaded QuickSign document never shows in-session.
						inArray(fileObjects.purpose, ["appointment_attachment", "qs_original"]),
						isNull(fileObjects.deletedAt)
					)
				)
				.orderBy(desc(appointmentDocuments.createdAt))

			const fileIds = [...new Set(links.map(l => l.fileObjectId))]
			const qsByFile = new Map<
				string,
				{
					id: string
					doconchainProjectUuid: string | null
					signingMode: "live" | "pre_signed" | null
					signingProvider: string | null
					plotCompletedAt: Date | null
				}
			>()
			if (fileIds.length > 0) {
				const qsRows = await db
					.select({
						id: quicksignProjects.id,
						documentFileObjectId: quicksignProjects.documentFileObjectId,
						doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
						signingMode: quicksignProjects.signingMode,
						signingProvider: quicksignProjects.signingProvider,
						plotCompletedAt: quicksignProjects.plotCompletedAt,
					})
					.from(quicksignProjects)
					.where(
						and(
							eq(quicksignProjects.enpUserId, row.enpUserId),
							inArray(quicksignProjects.documentFileObjectId, fileIds)
						)
					)
					.orderBy(
						desc(sql`(${quicksignProjects.doconchainProjectUuid} is not null)`),
						// Prefer initiated qsign over leftover bootstrap drafts (null provider).
						// Duplicate rows for one file are common after quote bootstrap + Set up
						// signing; picking the newer draft by createdAt hid Add Signers.
						desc(sql`(${quicksignProjects.signingProvider} is not null)`),
						desc(quicksignProjects.updatedAt),
						desc(quicksignProjects.createdAt)
					)

				for (const q of qsRows) {
					if (!qsByFile.has(q.documentFileObjectId)) {
						// Keep provider-null drafts as-is when they are the only row. Bootstrap
						// intentionally leaves them unstamped so Initiate / Set up signing stays
						// visible; stamping here would skip that step.
						qsByFile.set(q.documentFileObjectId, {
							id: q.id,
							doconchainProjectUuid: q.doconchainProjectUuid,
							signingMode: q.signingMode,
							signingProvider: q.signingProvider,
							plotCompletedAt: q.plotCompletedAt,
						})
					}
				}
			}

			const linkedReview = await linkedReviewPromise
			const reviewFiles = await db
				.select({
					fileObjectId: documentReviewRequestFiles.fileObjectId,
					signingMode: documentReviewRequestFiles.signingMode,
				})
				.from(documentReviewRequestFiles)
				.innerJoin(
					documentReviewRequests,
					eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
				)
				.where(
					and(
						eq(documentReviewRequests.approvedAppointmentId, appointmentId),
						isNull(documentReviewRequestFiles.removedAt)
					)
				)
			const reviewModes = new Set(reviewFiles.map(file => file.signingMode))
			const reviewModesMixed = reviewModes.size > 1
			const fileModeBySha = new Map<string, "live" | "pre_signed">()
			if (reviewFiles.length > 0) {
				const sources = await db
					.select({ id: fileObjects.id, sha256: fileObjects.sha256 })
					.from(fileObjects)
					.where(
						inArray(
							fileObjects.id,
							reviewFiles.map(file => file.fileObjectId)
						)
					)
				for (const file of reviewFiles) {
					const sha = sources.find(source => source.id === file.fileObjectId)?.sha256
					if (sha && (file.signingMode === "live" || file.signingMode === "pre_signed")) {
						fileModeBySha.set(sha, file.signingMode)
					}
				}
			}

			return links.map((r, idx) => {
				const qs = qsByFile.get(r.fileObjectId)
				const mimeRaw = r.mime
				const mimeStr =
					typeof mimeRaw === "string" && mimeRaw.trim().length > 0
						? mimeRaw.trim()
						: "application/octet-stream"
				const key = typeof r.s3Key === "string" ? r.s3Key.trim() : ""
				const storedDisplay =
					typeof r.displayName === "string" && r.displayName.trim().length > 0
						? r.displayName.trim()
						: undefined
				const documentName = storedDisplay ?? (key ? fileNameFromS3Key(key) : undefined)
				const docType =
					typeof r.documentType === "string" && r.documentType.trim().length > 0
						? r.documentType.trim()
						: undefined
				const notarizationType =
					typeof r.notarizationType === "string" && r.notarizationType.trim().length > 0
						? resolveMeetingNotarizationType(r.notarizationType)
						: resolveMeetingNotarizationType(row.notarizationType)
				const sz = r.sizeBytes
				const sizeBytes =
					typeof sz === "number" && Number.isFinite(sz) && sz >= 0 ? Math.floor(sz) : undefined

				const out: AppointmentAttachment = {
					id: `${appointmentId}:${r.fileObjectId}:${idx}`,
					fileObjectId: r.fileObjectId,
					mimeType: mimeStr,
					linkedAt: dateToIsoOrEpoch(r.linkedAt),
				}
				if (documentName) out.documentName = documentName
				if (docType) out.documentType = docType
				out.notarizationType = notarizationType
				if (typeof r.enpDocumentTypeId === "string" && r.enpDocumentTypeId.trim().length > 0) {
					out.enpDocumentTypeId = r.enpDocumentTypeId.trim()
				}
				if (typeof r.feePhp === "number" && r.feePhp >= 0) out.feePhp = r.feePhp
				const feeRemarks =
					typeof r.feeRemarks === "string" && r.feeRemarks.trim().length > 0
						? r.feeRemarks.trim()
						: null
				if (feeRemarks) out.feeRemarks = feeRemarks
				const edstCount = normalizeEdstCount(r.edstCount)
				if (edstCount > 0) {
					out.edstCount = edstCount
					if (typeof r.edstAmountCentavos === "number") {
						out.edstAmountPhp = r.edstAmountCentavos / 100
					}
					const atcCode = r.edstAtcCode?.trim()
					if (atcCode) out.edstAtcCode = atcCode
				}
				out.expectedSessionSignerCount = Math.max(2, r.expectedSessionSignerCount ?? 2)
				if (r.sessionSignerSlots?.length) out.sessionSignerSlots = r.sessionSignerSlots
				if (sizeBytes !== undefined) out.sizeBytes = sizeBytes
				if (qs) {
					out.quicksignProjectId = qs.id
					out.doconchainProjectUuid = qs.doconchainProjectUuid
					if (qs.signingProvider) out.signingProvider = qs.signingProvider
				}
				// Prefer the review-file tag matched by sha256 over quicksign_projects.signingMode.
				// Positional bootstrap can stamp the wrong mode onto the right PDF; the digest is
				// the source of truth until plotting locks the envelope.
				const perFile = fileModeBySha.get(typeof r.sha256 === "string" ? r.sha256 : "")
				const source =
					perFile ??
					qs?.signingMode ??
					(reviewModesMixed ? null : linkedReview?.signingMode) ??
					null
				if (source) {
					out.signingMode = resolveQuicksignSigningModeFromReview(source, notarizationType)
				}
				if (qs && perFile && qs.signingMode && qs.signingMode !== perFile && !qs.plotCompletedAt) {
					void db
						.update(quicksignProjects)
						.set({ signingMode: perFile, updatedAt: new Date() })
						.where(eq(quicksignProjects.id, qs.id))
						.catch(() => undefined)
				}
				if (r.ownerUserId) {
					out.uploadedByUserId = r.ownerUserId
					out.uploadedByPrincipal = r.ownerUserId !== row.enpUserId
				}
				return out
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.error(`listAttachments failed appointmentId=${appointmentId}: ${msg}`)
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to list attachments" })
		}
	}

	async listMeetingRecordings(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<MeetingRecording[]> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		await this.assertAppointmentParticipantAccess(ctx, row)

		const viewerRole =
			ctx.userId === row.enpUserId ? "enp" : ctx.userId === row.clientUserId ? "client" : "guest"
		if (
			!canAccessRenSessionRecording({
				sessionMode: row.sessionMode,
				appointmentPurpose: row.appointmentPurpose,
				kind: row.kind,
				viewerRole,
				clientRecordingRequested: row.clientRecordingRequested,
				enpRecordingRequested: row.enpRecordingRequested,
			})
		) {
			return []
		}

		const links = await db
			.select({
				fileObjectId: appointmentDocuments.fileObjectId,
				mime: fileObjects.mime,
				linkedAt: appointmentDocuments.createdAt,
				accessUntil: appointmentDocuments.accessUntil,
				sizeBytes: fileObjects.sizeBytes,
				s3Key: fileObjects.s3Key,
				displayName: appointmentDocuments.displayName,
				recordingSessionSeq: appointmentDocuments.recordingSessionSeq,
			})
			.from(appointmentDocuments)
			.innerJoin(fileObjects, eq(fileObjects.id, appointmentDocuments.fileObjectId))
			.where(
				and(
					eq(appointmentDocuments.appointmentId, appointmentId),
					eq(fileObjects.purpose, "session_recording"),
					isNull(fileObjects.deletedAt)
				)
			)
			.orderBy(desc(appointmentDocuments.createdAt))

		const extensionStatuses = await this.recordingAccessExtensions.openProofStatusByRecording(
			ctx.userId,
			links.map(r => ({ appointmentId, fileObjectId: r.fileObjectId }))
		)

		return links.map((r, idx) => {
			const mimeRaw = r.mime
			const mimeType =
				typeof mimeRaw === "string" && mimeRaw.trim().length > 0
					? mimeRaw.trim()
					: "application/octet-stream"
			const key = typeof r.s3Key === "string" ? r.s3Key.trim() : ""
			const displayName =
				typeof r.displayName === "string" && r.displayName.trim().length > 0
					? r.displayName.trim()
					: undefined
			const fileName = displayName ?? (key ? fileNameFromS3Key(key) : "recording.webm")
			const sz = r.sizeBytes
			const sizeBytes =
				typeof sz === "number" && Number.isFinite(sz) && sz >= 0 ? Math.floor(sz) : undefined
			const accessUntil = resolveRecordingAccessUntil({
				linkedAt: r.linkedAt,
				accessUntil: r.accessUntil,
			})

			const out: MeetingRecording = {
				id: `${appointmentId}:${r.fileObjectId}:${idx}`,
				appointmentId,
				appointmentTitle: row.title,
				fileObjectId: r.fileObjectId,
				mimeType,
				linkedAt: dateToIsoOrEpoch(r.linkedAt),
				fileName,
				accessUntil: dateToIsoOrEpoch(accessUntil),
				extensionProofStatus: extensionStatuses.get(`${appointmentId}:${r.fileObjectId}`) ?? null,
				sessionRun: r.recordingSessionSeq ?? 1,
			}
			if (sizeBytes !== undefined) out.sizeBytes = sizeBytes
			return out
		})
	}

	async getSigningScreenShareStatus(
		input: GetSigningScreenShareStatusInput,
		ctx: QlegalSessionContext | null
	): Promise<SigningScreenShareStatus> {
		await this.assertSigningScreenShareSigner(input, ctx)
		const appointmentId = String(input.id)
		const targetId = String(input.targetId)
		const [ack] = await db
			.select({
				acknowledgedAt: meetingSigningScreenShareAcknowledgments.acknowledgedAt,
			})
			.from(meetingSigningScreenShareAcknowledgments)
			.where(
				and(
					eq(meetingSigningScreenShareAcknowledgments.appointmentId, appointmentId),
					eq(meetingSigningScreenShareAcknowledgments.targetKind, input.targetKind),
					eq(meetingSigningScreenShareAcknowledgments.targetId, targetId),
					eq(meetingSigningScreenShareAcknowledgments.signerUserId, ctx!.userId),
					eq(meetingSigningScreenShareAcknowledgments.signerRole, input.signerRole)
				)
			)
			.limit(1)

		return {
			required: true,
			acknowledged: Boolean(ack),
			acknowledgedAt: ack ? dateToIsoOrEpoch(ack.acknowledgedAt) : null,
			targetKind: input.targetKind,
			targetId,
			signerRole: input.signerRole,
		}
	}

	async acknowledgeSigningScreenShare(
		input: AcknowledgeSigningScreenShareInput,
		ctx: QlegalSessionContext | null
	): Promise<SigningScreenShareStatus> {
		await this.assertSigningScreenShareSigner(input, ctx)

		const now = new Date()
		const appointmentId = String(input.id)
		const targetId = String(input.targetId)
		await db
			.insert(meetingSigningScreenShareAcknowledgments)
			.values({
				appointmentId,
				targetKind: input.targetKind,
				targetId,
				signerUserId: ctx!.userId,
				signerRole: input.signerRole,
				acknowledgedAt: now,
				createdAt: now,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: [
					meetingSigningScreenShareAcknowledgments.appointmentId,
					meetingSigningScreenShareAcknowledgments.targetKind,
					meetingSigningScreenShareAcknowledgments.targetId,
					meetingSigningScreenShareAcknowledgments.signerUserId,
					meetingSigningScreenShareAcknowledgments.signerRole,
				],
				set: {
					acknowledgedAt: now,
					updatedAt: now,
				},
			})

		return {
			required: true,
			acknowledged: true,
			acknowledgedAt: dateToIsoOrEpoch(now),
			targetKind: input.targetKind,
			targetId,
			signerRole: input.signerRole,
		}
	}

	private async assertSigningScreenShareSigner(
		input: GetSigningScreenShareStatusInput,
		ctx: QlegalSessionContext | null
	): Promise<void> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const appointmentId = String(input.id)
		const targetId = String(input.targetId)

		if (input.targetKind === "document") {
			const [row] = await db
				.select({ id: meetingSignatureRequests.id })
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, appointmentId),
						eq(meetingSignatureRequests.documentFileObjectId, targetId),
						eq(meetingSignatureRequests.signerUserId, ctx.userId),
						eq(
							meetingSignatureRequests.signerRole,
							meetingSignatureRoleForScreenShare(input.signerRole)
						),
						eq(meetingSignatureRequests.status, "pending")
					)
				)
				.limit(1)
			if (!row) {
				throw new ORPCError("FORBIDDEN", {
					message: "Screen sharing is only required for the active signer",
				})
			}
			return
		}

		const [row] = await db
			.select({
				id: meetingEnbSignatureRequests.id,
				signerRole: meetingEnbSignatureRequests.signerRole,
			})
			.from(meetingEnbSignatureRequests)
			.where(
				and(
					eq(meetingEnbSignatureRequests.appointmentId, appointmentId),
					eq(meetingEnbSignatureRequests.id, targetId),
					eq(meetingEnbSignatureRequests.signerUserId, ctx.userId),
					eq(meetingEnbSignatureRequests.status, "pending")
				)
			)
			.limit(1)
		if (!row || (input.signerRole !== "enp" && input.signerRole !== row.signerRole)) {
			throw new ORPCError("FORBIDDEN", {
				message: "Screen sharing is only required for the active signer",
			})
		}
	}

	async listAllMeetingRecordings(ctx: QlegalSessionContext | null): Promise<MeetingRecording[]> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const appointmentRows = await db
			.select({
				id: appointments.id,
				title: appointments.title,
				sessionMode: appointments.sessionMode,
				appointmentPurpose: appointments.appointmentPurpose,
				kind: appointments.kind,
				clientUserId: appointments.clientUserId,
				enpUserId: appointments.enpUserId,
				clientRecordingRequested: appointments.clientRecordingRequested,
				enpRecordingRequested: appointments.enpRecordingRequested,
			})
			.from(appointments)
			.where(or(eq(appointments.enpUserId, ctx.userId), eq(appointments.clientUserId, ctx.userId)))

		const accessibleAppointmentRows = appointmentRows.filter(row => {
			const viewerRole =
				ctx.userId === row.enpUserId ? "enp" : ctx.userId === row.clientUserId ? "client" : "guest"
			return canAccessRenSessionRecording({
				sessionMode: row.sessionMode,
				appointmentPurpose: row.appointmentPurpose,
				kind: row.kind,
				viewerRole,
				clientRecordingRequested: row.clientRecordingRequested,
				enpRecordingRequested: row.enpRecordingRequested,
			})
		})

		if (!accessibleAppointmentRows.length) return []
		const appointmentIds = accessibleAppointmentRows.map(a => a.id)
		const titleByAppointmentId = new Map(accessibleAppointmentRows.map(a => [a.id, a.title]))

		const links = await db
			.select({
				appointmentId: appointmentDocuments.appointmentId,
				fileObjectId: appointmentDocuments.fileObjectId,
				mime: fileObjects.mime,
				linkedAt: appointmentDocuments.createdAt,
				accessUntil: appointmentDocuments.accessUntil,
				sizeBytes: fileObjects.sizeBytes,
				s3Key: fileObjects.s3Key,
				displayName: appointmentDocuments.displayName,
				recordingSessionSeq: appointmentDocuments.recordingSessionSeq,
			})
			.from(appointmentDocuments)
			.innerJoin(fileObjects, eq(fileObjects.id, appointmentDocuments.fileObjectId))
			.where(
				and(
					inArray(appointmentDocuments.appointmentId, appointmentIds),
					eq(fileObjects.purpose, "session_recording"),
					isNull(fileObjects.deletedAt)
				)
			)
			.orderBy(desc(appointmentDocuments.createdAt))

		const extensionStatuses = await this.recordingAccessExtensions.openProofStatusByRecording(
			ctx.userId,
			links.map(r => ({ appointmentId: r.appointmentId, fileObjectId: r.fileObjectId }))
		)

		return links.map((r, idx) => {
			const mimeRaw = r.mime
			const mimeType =
				typeof mimeRaw === "string" && mimeRaw.trim().length > 0
					? mimeRaw.trim()
					: "application/octet-stream"
			const key = typeof r.s3Key === "string" ? r.s3Key.trim() : ""
			const displayName =
				typeof r.displayName === "string" && r.displayName.trim().length > 0
					? r.displayName.trim()
					: undefined
			const fileName = displayName ?? (key ? fileNameFromS3Key(key) : "recording.webm")
			const sz = r.sizeBytes
			const sizeBytes =
				typeof sz === "number" && Number.isFinite(sz) && sz >= 0 ? Math.floor(sz) : undefined
			const appointmentTitle = titleByAppointmentId.get(r.appointmentId) ?? "Appointment"
			const accessUntil = resolveRecordingAccessUntil({
				linkedAt: r.linkedAt,
				accessUntil: r.accessUntil,
			})

			const out: MeetingRecording = {
				id: `${r.appointmentId}:${r.fileObjectId}:${idx}`,
				appointmentId: r.appointmentId,
				appointmentTitle,
				fileObjectId: r.fileObjectId,
				mimeType,
				linkedAt: dateToIsoOrEpoch(r.linkedAt),
				fileName,
				accessUntil: dateToIsoOrEpoch(accessUntil),
				extensionProofStatus: extensionStatuses.get(`${r.appointmentId}:${r.fileObjectId}`) ?? null,
				sessionRun: r.recordingSessionSeq ?? 1,
			}
			if (sizeBytes !== undefined) out.sizeBytes = sizeBytes
			return out
		})
	}

	async linkMeetingDocument(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		input: {
			fileObjectId: string
			documentName: string
			documentType: string
			enpDocumentTypeId?: string
			feePhp: number
			feeRemarks?: string | null
		}
	): Promise<AppointmentAttachment> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		// Authorize by appointment ownership first — session role can be stale ("none") on oRPC
		// when context hydration races, even for certified ENPs acting in a live meeting.
		if (row.enpUserId !== ctx.userId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the ENP for this appointment may upload session documents",
			})
		}
		if (row.status !== "in_session") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Documents can only be uploaded while the meeting is in session",
			})
		}
		await this.assertMeetingDocumentUploadAllowed(appointmentId)

		await this.assertEnpMeetingDocumentFile(ctx.userId, input.fileObjectId)

		const [file] = await db
			.select({ id: fileObjects.id, sha256: fileObjects.sha256 })
			.from(fileObjects)
			.where(and(eq(fileObjects.id, input.fileObjectId), isNull(fileObjects.deletedAt)))
			.limit(1)
		if (!file) {
			throw new ORPCError("BAD_REQUEST", { message: "File not found" })
		}

		const existingHashes = await db
			.select({ sha256: fileObjects.sha256 })
			.from(appointmentDocuments)
			.innerJoin(fileObjects, eq(fileObjects.id, appointmentDocuments.fileObjectId))
			.where(
				and(eq(appointmentDocuments.appointmentId, appointmentId), isNull(fileObjects.deletedAt))
			)
		if (existingHashes.some(row => row.sha256 === file.sha256)) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"This document is already attached to the session. Use the existing copy to create the signing project.",
			})
		}

		const displayName = input.documentName.trim()
		const documentType = await this.resolveLinkedInstrumentDocumentType(appointmentId, row.title, {
			documentType: input.documentType,
			documentName: displayName,
			enpDocumentTypeId: input.enpDocumentTypeId,
		})
		const notarizationType = resolveMeetingNotarizationType(row.notarizationType)
		const bookedType = await this.resolveBookedDocumentTypeForUpload(
			appointmentId,
			input.enpDocumentTypeId
		)

		const feePhp = Math.floor(input.feePhp)
		const isConsultation = (row.appointmentPurpose ?? "notarization") === "consultation"
		const feeRemarks = normalizeFeeRemarks(input.feeRemarks)
		if (!Number.isFinite(feePhp) || feePhp < 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: isConsultation
					? "Enter a valid fee in PHP (0 or greater)."
					: "Enter a notarization fee of zero or greater (PHP).",
			})
		}
		const uploadRemarksIssue = validateNotarialFeeRemarks({ feeRemarks, isConsultation })
		if (uploadRemarksIssue) {
			throw new ORPCError("BAD_REQUEST", { message: uploadRemarksIssue })
		}

		const now = new Date()

		const existing = await db
			.select({ fileObjectId: appointmentDocuments.fileObjectId })
			.from(appointmentDocuments)
			.where(
				and(
					eq(appointmentDocuments.appointmentId, appointmentId),
					eq(appointmentDocuments.fileObjectId, input.fileObjectId)
				)
			)
			.limit(1)

		const docValues = {
			displayName,
			documentType,
			notarizationType,
			feePhp,
			...(feeRemarks ? { feeRemarks } : {}),
			...(bookedType ? { enpDocumentTypeId: bookedType.enpDocumentTypeId } : {}),
		}

		if (!existing.length) {
			await db.insert(appointmentDocuments).values({
				appointmentId,
				fileObjectId: input.fileObjectId,
				...docValues,
				createdAt: now,
			})
		} else {
			await db
				.update(appointmentDocuments)
				.set(docValues)
				.where(
					and(
						eq(appointmentDocuments.appointmentId, appointmentId),
						eq(appointmentDocuments.fileObjectId, input.fileObjectId)
					)
				)
		}

		// qsign: only link the file here. Creating/stamping the project is the ENP's
		// explicit Initiate Signing Process step (createMeetingDocumentProject).
		const resolvedFileId =
			isConsultation || defaultSigningProviderForNewProjects() === "qsign"
				? input.fileObjectId
				: await this.ensureDoconchainProjectForMeetingDocument({
						appointmentId,
						enpUserId: ctx.userId,
						ctx,
						sessionMode: row.sessionMode,
						fileObjectId: input.fileObjectId,
						documentName: displayName,
						documentType,
						notarizationType,
						feePhp,
					})

		const list = await this.listAttachments(ctx, appointmentId)
		const linked = list.find(a => a.fileObjectId === resolvedFileId)
		if (!linked) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Document linked but could not be loaded",
			})
		}

		await this.invalidateMeetingPaymentAfterFeeChange(
			appointmentId,
			row.clientUserId,
			row.enpUserId
		)

		this.notifyMeetingDocumentParties(row, "appointments:meeting-document-added", {
			appointmentId,
			fileObjectId: resolvedFileId,
			uploadedByUserId: ctx.userId,
		})

		return linked
	}

	/**
	 * Resolve the ENP's sub-org id for the given appointment. Used when a principal/client
	 * uploads a meeting document — the file goes to the ENP's tenant so that downstream
	 * DocOnChain provisioning (initiated by the ENP) has the right tenancy context.
	 */
	async resolveEnpSubOrgIdForAppointment(appointmentId: string): Promise<{
		appointment: typeof appointments.$inferSelect
		enpSubOrgId: string
	}> {
		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })

		const [enp] = await db
			.select({ subOrgId: enpProfiles.subOrgId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, row.enpUserId))
			.limit(1)
		if (!enp?.subOrgId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "ENP for this appointment has no organization context yet",
			})
		}
		return { appointment: row, enpSubOrgId: enp.subOrgId }
	}

	/**
	 * Link a file uploaded by the principal/client during a live session.
	 * No DocOnChain project is created here — the ENP must call
	 * {@link createMeetingDocumentProject} explicitly before adding signers.
	 */
	async linkPrincipalMeetingDocument(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		input: {
			fileObjectId: string
			documentName: string
			documentType: string
			enpDocumentTypeId?: string
		}
	): Promise<AppointmentAttachment> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })

		if (row.clientUserId !== ctx.userId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the booking client may upload as the principal",
			})
		}
		if (row.status !== "in_session") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Documents can only be uploaded while the meeting is in session",
			})
		}
		await this.assertMeetingDocumentUploadAllowed(appointmentId)

		const [file] = await db
			.select({
				id: fileObjects.id,
				ownerUserId: fileObjects.ownerUserId,
				sha256: fileObjects.sha256,
			})
			.from(fileObjects)
			.where(
				and(
					eq(fileObjects.id, input.fileObjectId),
					eq(fileObjects.ownerUserId, ctx.userId),
					eq(fileObjects.purpose, "appointment_attachment"),
					isNull(fileObjects.deletedAt)
				)
			)
			.limit(1)
		if (!file) {
			throw new ORPCError("BAD_REQUEST", {
				message: "File is missing, not owned by you, or not marked as an appointment attachment",
			})
		}

		const existingHashes = await db
			.select({ sha256: fileObjects.sha256 })
			.from(appointmentDocuments)
			.innerJoin(fileObjects, eq(fileObjects.id, appointmentDocuments.fileObjectId))
			.where(
				and(eq(appointmentDocuments.appointmentId, appointmentId), isNull(fileObjects.deletedAt))
			)
		if (existingHashes.some(row => row.sha256 === file.sha256)) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"This document is already attached to the session (from your review). The notary can start signing.",
			})
		}

		const displayName = input.documentName.trim()
		const documentType = await this.resolveLinkedInstrumentDocumentType(appointmentId, row.title, {
			documentType: input.documentType,
			documentName: displayName,
			enpDocumentTypeId: input.enpDocumentTypeId,
		})
		const notarizationType = resolveMeetingNotarizationType(row.notarizationType)
		const bookedType = await this.resolveBookedDocumentTypeForUpload(
			appointmentId,
			input.enpDocumentTypeId
		)
		const now = new Date()

		const existing = await db
			.select({ fileObjectId: appointmentDocuments.fileObjectId })
			.from(appointmentDocuments)
			.where(
				and(
					eq(appointmentDocuments.appointmentId, appointmentId),
					eq(appointmentDocuments.fileObjectId, input.fileObjectId)
				)
			)
			.limit(1)

		const docValues = {
			displayName,
			documentType,
			notarizationType,
			...(bookedType
				? {
						enpDocumentTypeId: bookedType.enpDocumentTypeId,
						feePhp: bookedType.pricePhpSnapshot,
					}
				: {}),
		}

		if (!existing.length) {
			await db.insert(appointmentDocuments).values({
				appointmentId,
				fileObjectId: input.fileObjectId,
				...docValues,
				createdAt: now,
			})
		} else {
			await db
				.update(appointmentDocuments)
				.set(docValues)
				.where(
					and(
						eq(appointmentDocuments.appointmentId, appointmentId),
						eq(appointmentDocuments.fileObjectId, input.fileObjectId)
					)
				)
		}

		if (bookedType) {
			await this.invalidateMeetingPaymentAfterFeeChange(
				appointmentId,
				row.clientUserId,
				row.enpUserId
			)
		}

		this.notifyMeetingDocumentParties(row, "appointments:meeting-document-added", {
			appointmentId,
			fileObjectId: input.fileObjectId,
			uploadedByUserId: ctx.userId,
		})

		const list = await this.listAttachments(ctx, appointmentId)
		const linked = list.find(a => a.fileObjectId === input.fileObjectId)
		if (!linked) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Document linked but could not be loaded",
			})
		}
		return linked
	}

	/**
	 * Provision a DocOnChain project for a meeting document that was already linked
	 * (e.g. uploaded by the principal). Only the ENP for the appointment may call this.
	 */
	async createMeetingDocumentProject(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		input: {
			fileObjectId: string
			feePhp?: number
			feeRemarks?: string | null
			documentPassword?: string
		}
	): Promise<AppointmentAttachment> {
		const fileObjectId = input.fileObjectId
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })

		if (row.enpUserId !== ctx.userId) {
			const canSecretaryAct = await secretaryCanActForEnp(ctx.userId, row.enpUserId)
			if (!canSecretaryAct) {
				throw new ORPCError("FORBIDDEN", {
					message:
						"Only the ENP or an assigned secretary for this appointment may create the signing project",
				})
			}
		}
		if (
			!(await canPrepareMeetingSigning(
				{
					appointmentStatus: row.status,
					actorUserId: ctx.userId,
					enpUserId: row.enpUserId,
				},
				{ enpPreSession: true }
			))
		) {
			throw new ORPCError("BAD_REQUEST", { message: MEETING_SIGNING_PREP_WINDOW_MESSAGE })
		}
		if ((row.appointmentPurpose ?? "notarization") === "consultation") {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"DocOnChain signing is not available for consultation sessions. Documents are view-only.",
			})
		}

		const [link] = await db
			.select({
				fileObjectId: appointmentDocuments.fileObjectId,
				displayName: appointmentDocuments.displayName,
				documentType: appointmentDocuments.documentType,
				notarizationType: appointmentDocuments.notarizationType,
				feePhp: appointmentDocuments.feePhp,
				feeRemarks: appointmentDocuments.feeRemarks,
				s3Key: fileObjects.s3Key,
			})
			.from(appointmentDocuments)
			.innerJoin(fileObjects, eq(fileObjects.id, appointmentDocuments.fileObjectId))
			.where(
				and(
					eq(appointmentDocuments.appointmentId, appointmentId),
					eq(appointmentDocuments.fileObjectId, fileObjectId),
					isNull(fileObjects.deletedAt)
				)
			)
			.limit(1)

		if (!link) {
			throw new ORPCError("NOT_FOUND", {
				message: "Document is not linked to this appointment",
			})
		}

		const displayName =
			(typeof link.displayName === "string" && link.displayName.trim().length > 0
				? link.displayName.trim()
				: undefined) ??
			(typeof link.s3Key === "string" ? fileNameFromS3Key(link.s3Key) : "document.pdf")
		const documentType =
			typeof link.documentType === "string" && link.documentType.trim().length > 0
				? link.documentType.trim()
				: displayName
		const notarizationType = resolveMeetingNotarizationType(
			link.notarizationType ?? row.notarizationType
		)

		let feePhp = typeof link.feePhp === "number" && link.feePhp >= 0 ? link.feePhp : undefined
		if (input.feePhp !== undefined) {
			const nextFee = Math.floor(input.feePhp)
			if (!Number.isFinite(nextFee) || nextFee < 0) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Enter a notarization fee of zero or greater (PHP).",
				})
			}
			const feeRemarks =
				normalizeFeeRemarks(input.feeRemarks) ?? normalizeFeeRemarks(link.feeRemarks)
			const projectRemarksIssue = validateNotarialFeeRemarks({ feeRemarks })
			if (projectRemarksIssue) {
				const reusingSavedChargedFee =
					nextFee > 0 &&
					typeof link.feePhp === "number" &&
					link.feePhp === nextFee &&
					!normalizeFeeRemarks(link.feeRemarks)
				if (!reusingSavedChargedFee) {
					throw new ORPCError("BAD_REQUEST", { message: projectRemarksIssue })
				}
			}
			feePhp = nextFee
			await db
				.update(appointmentDocuments)
				.set({
					feePhp: nextFee,
					...(input.feeRemarks !== undefined ? { feeRemarks } : {}),
				})
				.where(
					and(
						eq(appointmentDocuments.appointmentId, appointmentId),
						eq(appointmentDocuments.fileObjectId, fileObjectId)
					)
				)
		}
		if (feePhp === undefined) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Set a notarization fee (PHP) before creating the signing project.",
			})
		}

		const resolvedFileId = await this.ensureDoconchainProjectForMeetingDocument({
			appointmentId,
			enpUserId: row.enpUserId,
			ctx,
			sessionMode: row.sessionMode,
			fileObjectId,
			documentName: displayName,
			documentType,
			notarizationType,
			feePhp,
			documentPassword: input.documentPassword,
		})

		const list = await this.listAttachments(ctx, appointmentId)
		const updated = list.find(a => a.fileObjectId === resolvedFileId)
		if (!updated) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Signing project created but document could not be loaded",
			})
		}
		return updated
	}

	async updateMeetingDocumentFee(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		fileObjectId: string,
		feePhpInput: number,
		feeRemarksInput?: string | null
	): Promise<AppointmentAttachment> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const row = await this.assertEnpInSessionForMeetingDocument(ctx, appointmentId)
		await this.assertMeetingDocumentFeesEditable(row)
		const feePhp = Math.floor(feePhpInput)
		const feeRemarks = normalizeFeeRemarks(feeRemarksInput)
		if (!Number.isFinite(feePhp) || feePhp < 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Enter a notarization fee of zero or greater (PHP).",
			})
		}
		const updateRemarksIssue = validateNotarialFeeRemarks({ feeRemarks })
		if (updateRemarksIssue) {
			throw new ORPCError("BAD_REQUEST", { message: updateRemarksIssue })
		}

		const [link] = await db
			.select({
				displayName: appointmentDocuments.displayName,
				documentType: appointmentDocuments.documentType,
				notarizationType: appointmentDocuments.notarizationType,
			})
			.from(appointmentDocuments)
			.where(
				and(
					eq(appointmentDocuments.appointmentId, appointmentId),
					eq(appointmentDocuments.fileObjectId, fileObjectId)
				)
			)
			.limit(1)
		if (!link) {
			throw new ORPCError("NOT_FOUND", { message: "Document is not linked to this appointment" })
		}

		await db
			.update(appointmentDocuments)
			.set({ feePhp, feeRemarks })
			.where(
				and(
					eq(appointmentDocuments.appointmentId, appointmentId),
					eq(appointmentDocuments.fileObjectId, fileObjectId)
				)
			)

		const documentType =
			typeof link.documentType === "string" && link.documentType.trim().length > 0
				? link.documentType.trim()
				: typeof link.displayName === "string" && link.displayName.trim().length > 0
					? link.displayName.trim()
					: "Document"

		const [qs] = await db
			.select({ id: quicksignProjects.id })
			.from(quicksignProjects)
			.where(
				and(
					eq(quicksignProjects.enpUserId, row.enpUserId),
					eq(quicksignProjects.documentFileObjectId, fileObjectId)
				)
			)
			.limit(1)

		if (qs) {
			await db
				.update(quicksignProjects)
				.set({
					description: meetingQuickSignDescription(documentType, feePhp),
					updatedAt: new Date(),
				})
				.where(eq(quicksignProjects.id, qs.id))
		}

		const list = await this.listAttachments(ctx, appointmentId)
		const updated = list.find(a => a.fileObjectId === fileObjectId)
		if (!updated) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Fee updated but document could not be loaded",
			})
		}

		await this.invalidateMeetingPaymentAfterFeeChange(
			appointmentId,
			row.clientUserId,
			row.enpUserId
		)

		return updated
	}

	async deleteMeetingDocument(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		fileObjectId: string
	): Promise<{ ok: true; fileObjectId: string }> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const row = await this.assertEnpInSessionForMeetingDocument(ctx, appointmentId)

		const [link] = await db
			.select({
				fileObjectId: appointmentDocuments.fileObjectId,
				ownerUserId: fileObjects.ownerUserId,
			})
			.from(appointmentDocuments)
			.innerJoin(fileObjects, eq(fileObjects.id, appointmentDocuments.fileObjectId))
			.where(
				and(
					eq(appointmentDocuments.appointmentId, appointmentId),
					eq(appointmentDocuments.fileObjectId, fileObjectId),
					isNull(fileObjects.deletedAt)
				)
			)
			.limit(1)
		if (!link) {
			throw new ORPCError("NOT_FOUND", { message: "Document is not linked to this appointment" })
		}

		const [signerCountRow] = await db
			.select({ n: count() })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, fileObjectId)
				)
			)
		const signerCount = Number(signerCountRow?.n ?? 0)
		if (signerCount > 0) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Remove signers before deleting this document, or delete only documents with no signers assigned yet.",
			})
		}

		const [qs] = await db
			.select({ id: quicksignProjects.id })
			.from(quicksignProjects)
			.where(
				and(
					eq(quicksignProjects.enpUserId, row.enpUserId),
					eq(quicksignProjects.documentFileObjectId, fileObjectId)
				)
			)
			.limit(1)

		if (qs) {
			await db.delete(quicksignSigners).where(eq(quicksignSigners.projectId, qs.id))
			await db.delete(quicksignProjects).where(eq(quicksignProjects.id, qs.id))
		}

		await db
			.delete(appointmentDocuments)
			.where(
				and(
					eq(appointmentDocuments.appointmentId, appointmentId),
					eq(appointmentDocuments.fileObjectId, fileObjectId)
				)
			)

		if (link.ownerUserId === row.enpUserId) {
			try {
				await this.files.softDelete(fileObjectId, ctx)
			} catch {
				// Unlink succeeded; storage row may already be gone.
			}
		}

		this.notifyMeetingDocumentParties(row, "appointments:meeting-document-removed", {
			appointmentId,
			fileObjectId,
		})

		await this.invalidateMeetingPaymentAfterFeeChange(
			appointmentId,
			row.clientUserId,
			row.enpUserId
		)

		return { ok: true as const, fileObjectId }
	}

	async linkMeetingRecording(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		input: { fileObjectId: string; fileName: string }
	): Promise<MeetingRecording> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })

		const isAssignedEnp = row.enpUserId === ctx.userId
		const isAssignedPrincipal = row.clientUserId === ctx.userId
		if (!isAssignedEnp && !isAssignedPrincipal) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the assigned ENP or principal may link session recordings",
			})
		}
		const linkerRole = isAssignedEnp ? "enp" : "client"
		if (
			!canAccessRenSessionRecording({
				sessionMode: row.sessionMode,
				appointmentPurpose: row.appointmentPurpose,
				kind: row.kind,
				viewerRole: linkerRole,
				clientRecordingRequested: row.clientRecordingRequested,
				enpRecordingRequested: row.enpRecordingRequested,
			})
		) {
			throw new ORPCError("FORBIDDEN", {
				message: "Session recording is only available to parties who opted into recording",
			})
		}
		if (row.status !== "in_session" && row.status !== "ended") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Recordings can only be linked during or immediately after a live session",
			})
		}

		const [file] = await db
			.select({ id: fileObjects.id })
			.from(fileObjects)
			.where(
				and(
					eq(fileObjects.id, input.fileObjectId),
					eq(fileObjects.ownerUserId, ctx.userId),
					eq(fileObjects.purpose, "session_recording"),
					isNull(fileObjects.deletedAt)
				)
			)
			.limit(1)

		if (!file) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Recording file is missing, not owned by you, or not marked as a session recording",
			})
		}

		const displayName = input.fileName.trim().slice(0, 255)
		const now = new Date()
		const existing = await db
			.select({ fileObjectId: appointmentDocuments.fileObjectId })
			.from(appointmentDocuments)
			.where(
				and(
					eq(appointmentDocuments.appointmentId, appointmentId),
					eq(appointmentDocuments.fileObjectId, input.fileObjectId)
				)
			)
			.limit(1)

		if (!existing.length) {
			await db.insert(appointmentDocuments).values({
				appointmentId,
				fileObjectId: input.fileObjectId,
				displayName,
				documentType: "SESSION_RECORDING",
				createdAt: now,
			})
		} else {
			await db
				.update(appointmentDocuments)
				.set({ displayName, documentType: "SESSION_RECORDING" })
				.where(
					and(
						eq(appointmentDocuments.appointmentId, appointmentId),
						eq(appointmentDocuments.fileObjectId, input.fileObjectId)
					)
				)
		}

		this.notifyMeetingRecordingParties(row, "appointments:meeting-recording-added", {
			appointmentId,
			fileObjectId: input.fileObjectId,
			uploadedByUserId: ctx.userId,
		})

		const list = await this.listMeetingRecordings(ctx, appointmentId)
		const linked = list.find(r => r.fileObjectId === input.fileObjectId)
		if (!linked) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Recording linked but could not be loaded",
			})
		}
		return linked
	}

	async deleteMeetingRecording(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		fileObjectId: string
	): Promise<{ ok: boolean }> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		if (row.enpUserId !== ctx.userId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the ENP for this appointment may delete meeting recordings",
			})
		}

		const [link] = await db
			.select({ fileObjectId: appointmentDocuments.fileObjectId })
			.from(appointmentDocuments)
			.innerJoin(fileObjects, eq(fileObjects.id, appointmentDocuments.fileObjectId))
			.where(
				and(
					eq(appointmentDocuments.appointmentId, appointmentId),
					eq(appointmentDocuments.fileObjectId, fileObjectId),
					eq(fileObjects.purpose, "session_recording"),
					isNull(fileObjects.deletedAt)
				)
			)
			.limit(1)
		if (!link) {
			throw new ORPCError("NOT_FOUND", { message: "Recording not found for this appointment" })
		}

		await this.files.softDelete(fileObjectId, ctx)

		this.notifyMeetingRecordingParties(row, "appointments:meeting-recording-removed", {
			appointmentId,
			fileObjectId,
		})

		return { ok: true }
	}

	async create(ctx: QlegalSessionContext | null, input: CreateAppointment): Promise<Appointment> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		// RON-143: inspection and reproduction start from Notarized, never a new booking.
		assertNotarialActForNewWork([input.notarizationType])
		await assertNotarizeModuleEnabled()
		let canBookAsClient = ctx.role === "client"

		if (!canBookAsClient) {
			const [existingClient] = await db
				.select({ userId: clientProfiles.userId })
				.from(clientProfiles)
				.where(eq(clientProfiles.userId, ctx.userId))
				.limit(1)
			canBookAsClient = Boolean(existingClient)
		}

		// If account has not bootstrapped client profile yet, create a minimal one on first booking attempt.
		// This prevents false 403s for sessions still carrying role "none" during onboarding edges.
		if (!canBookAsClient && ctx.role === "none") {
			const [user] = await db
				.select({ name: users.name })
				.from(users)
				.where(eq(users.id, ctx.userId))
				.limit(1)
			if (user) {
				const { firstName, lastName } = splitDisplayName(user.name ?? "")
				await db
					.insert(clientProfiles)
					.values({
						userId: ctx.userId,
						firstName,
						lastName,
						updatedAt: new Date(),
					})
					.onConflictDoNothing({ target: clientProfiles.userId })
				canBookAsClient = true
			}
		}

		if (!canBookAsClient) {
			throw new ORPCError("FORBIDDEN", { message: "Only clients can request appointments" })
		}

		// ENPs booking as a principal verified identity on their ENP profile, not the client one.
		const bookerKyc =
			ctx.role === "enp"
				? await assertProfileKycVerified(ctx.userId, "enp", "booking")
				: await assertProfileKycVerified(ctx.userId, "client", "booking")
		if (!bookerKyc.ok) {
			throw new ORPCError("FORBIDDEN", { message: bookerKyc.detail })
		}
		const clientGovId = await assertGovernmentIdAllowsNotarialActs(ctx.userId)
		if (!clientGovId.ok) {
			throw new ORPCError("FORBIDDEN", { message: clientGovId.detail })
		}

		const [enp] = await db
			.select()
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, input.enpId))
			.limit(1)
		const isConsultation = (input.appointmentPurpose ?? "notarization") === "consultation"
		const canAcceptBooking = isConsultation
			? Boolean(enp?.courseCompletedAt)
			: enp?.certificateStatus === "certified"
		if (!enp || !canAcceptBooking) {
			throw new ORPCError(
				"NOT_FOUND",
				isConsultation
					? { message: "Lawyer not found or certification course not completed" }
					: { message: "ENP not found or not certified" }
			)
		}

		const pairingBasis = await assertSameFirmOrIndependent(ctx.userId, input.enpId, {
			clientActiveContext: ctx.activeContext,
		})
		const pairingStamp = await jobPairingStamp(input.enpId, pairingBasis)

		const selectedDocTypes = await this.enpDocTypes.resolveAndValidateSelection({
			enpId: input.enpId,
			documentTypeIds: input.documentTypeIds,
		})

		if (input.bookingInviteToken) {
			await this.assertValidBookingInvite(input.enpId, input.bookingInviteToken)
		}

		const bookingDocs = input.bookingDocuments
		const fileIds = bookingDocs.map(d => d.fileObjectId)
		await this.assertAppointmentFiles(ctx.userId, fileIds)

		const seenFileIds = new Set<string>()
		const uniqueBookingDocs = bookingDocs.filter(doc => {
			if (seenFileIds.has(doc.fileObjectId)) return false
			seenFileIds.add(doc.fileObjectId)
			return true
		})

		// A lawyer (or any non-ENP) can take a consultation, never a notarization.
		if (!isConsultation) await assertEnpCanNotarize(input.enpId)

		if (!isConsultation) {
			await assertNotarizationSlotsOpen({
				enpId: input.enpId,
				starts: [input.scheduledAt],
				holdMinutes: input.durationMinutes,
				sessionMode: input.sessionMode,
			})
		}

		const now = new Date()
		const [inserted] = await db
			.insert(appointments)
			.values({
				clientUserId: ctx.userId,
				enpUserId: input.enpId,
				workspaceSubOrgId: ctx.activeSubOrgId ?? null,
				enpFirmSubOrgId: pairingStamp.enpFirmSubOrgId,
				pairingBasis: pairingStamp.pairingBasis,
				title: input.title,
				description: input.description ?? null,
				status: "pending",
				kind: "standard",
				scheduledAt: new Date(input.scheduledAt),
				durationMinutes: input.durationMinutes,
				location: input.location ?? null,
				meetingUrl: input.meetingUrl ?? null,
				notes: input.notes ?? null,
				notarizationType: input.notarizationType,
				sessionMode: input.sessionMode,
				appointmentPurpose: input.appointmentPurpose ?? "notarization",
				clientAppearanceMode: resolveClientAppearanceModeForSession({
					sessionMode: input.sessionMode,
					preferred: input.clientAppearanceMode,
				}),
				clientRecordingRequested:
					sessionUsesVideoMeeting(input.sessionMode) && Boolean(input.clientRecordingRequested),
				enpRecordingRequested: false,
				expectedSessionSignerCount: input.expectedSessionSignerCount ?? 2,
				createdAt: now,
				updatedAt: now,
			})
			.returning()

		if (!inserted) throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Create failed" })
		await this.messages.ensureDirectContact(ctx.userId, input.enpId)

		await db.insert(appointmentDocuments).values(
			uniqueBookingDocs.map(doc => ({
				appointmentId: inserted.id,
				fileObjectId: doc.fileObjectId,
				displayName: doc.displayName?.trim() || null,
				documentType: resolveInstrumentDocumentType({
					appointmentTitle: input.title,
					fallbackTitle: doc.displayName,
				}),
				createdAt: now,
			}))
		)

		await db.insert(appointmentDocumentTypes).values(
			selectedDocTypes.map(t => ({
				appointmentId: inserted.id,
				enpDocumentTypeId: t.id,
				pricePhpSnapshot: Math.floor(t.pricePhp),
				createdAt: now,
			}))
		)

		const shaped = (await this.shapeMany([inserted]))[0]!

		// Booking acknowledgement: previously nothing was sent until the ENP confirmed or
		// declined, so a client had no record that the request had gone through.
		await this.notifyAppointmentLifecycle(inserted, "appointment_requested", {
			enpName: shaped.enpName,
			notifyEnp: true,
		})

		this.events.emitToUser(input.enpId, "appointments:pending", {
			appointmentId: inserted.id,
			clientId: ctx.userId,
		})
		this.notifySecretaryUsersForEnp(input.enpId, "appointments:pending", {
			appointmentId: inserted.id,
			clientId: ctx.userId,
		})

		return shaped
	}

	async sendBookingQuote(
		ctx: QlegalSessionContext | null,
		input: SendBookingQuote
	): Promise<Appointment> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const appointmentId = input.id
		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		if (ctx.userId !== row.enpUserId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the assigned ENP can send a booking quote",
			})
		}
		if (row.status !== "pending") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Only pending appointments awaiting a quote can be quoted",
			})
		}

		const enpKyc = await assertProfileKycVerified(ctx.userId, "enp")
		if (!enpKyc.ok) throw new ORPCError("FORBIDDEN", { message: enpKyc.detail })
		const enpGovId = await assertGovernmentIdAllowsNotarialActs(ctx.userId)
		if (!enpGovId.ok) throw new ORPCError("FORBIDDEN", { message: enpGovId.detail })
		const isConsultation = (row.appointmentPurpose ?? "notarization") === "consultation"
		if (!isConsultation) {
			const enpCommission = await assertEnpCommissionAllowsNotarialActs(ctx.userId)
			if (!enpCommission.ok) throw new ORPCError("FORBIDDEN", { message: enpCommission.detail })
		}

		const linkedDocs = await db
			.select({ fileObjectId: appointmentDocuments.fileObjectId })
			.from(appointmentDocuments)
			.innerJoin(fileObjects, eq(fileObjects.id, appointmentDocuments.fileObjectId))
			.where(
				and(
					eq(appointmentDocuments.appointmentId, appointmentId),
					eq(fileObjects.purpose, "appointment_attachment"),
					isNull(fileObjects.deletedAt)
				)
			)
		if (linkedDocs.length === 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This appointment has no booking documents to quote",
			})
		}

		const linkedIds = new Set(linkedDocs.map(d => d.fileObjectId))
		const lineIds = new Set(input.lineItems.map(li => li.fileObjectId))
		if (linkedIds.size !== lineIds.size || [...linkedIds].some(id => !lineIds.has(id))) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Quote must include exactly one line item per uploaded booking document",
			})
		}

		const bookedTypes = await this.loadBookedDocumentTypes(appointmentId)
		const bookedTypeIds = new Set(bookedTypes.map(t => t.id))

		const quotedTotalPhp = input.lineItems.reduce(
			(sum, li) =>
				sum +
				resolveQuotedFeeAndEdst(li.feePhp, li.edstCount, li.edstAmountPhp, li.edstStamps).feePhp,
			0
		)
		/** ₱0 quotes never need a client payment step — lock as waived (except billing). */
		const resolvedPaymentChannel =
			quotedTotalPhp === 0
				? input.paymentChannel === "billing_arrangement"
					? "billing_arrangement"
					: "waived"
				: input.paymentChannel
		let quoteExternalPaidFeePhp: number | null
		try {
			quoteExternalPaidFeePhp = resolveQuoteExternalPaidFeePhp({
				platformTotalPhp: quotedTotalPhp,
				externalPaidFeePhp: input.externalPaidFeePhp,
				paymentChannel: resolvedPaymentChannel,
			})
		} catch (error) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					error instanceof Error
						? error.message
						: "Enter the fee the client already paid outside QLegal.",
			})
		}
		const isBillingArrangement = resolvedPaymentChannel === "billing_arrangement"
		const isWaived = resolvedPaymentChannel === "waived"
		const isCash = resolvedPaymentChannel === "cash"
		/** ENP omitted the channel — client picks among available methods after send. */
		const clientChoosesPayment =
			quotedTotalPhp > 0 && !resolvedPaymentChannel && !isBillingArrangement
		if (isCash) {
			const isRen =
				row.sessionMode === "remote" &&
				(row.appointmentPurpose ?? "notarization") === "notarization"
			if (!isRen) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Cash quotes are available for remote notarization only",
				})
			}
		}
		if (isWaived && quotedTotalPhp > 0) {
			throw new ORPCError("BAD_REQUEST", { message: WAIVED_FEE_PLATFORM_BALANCE_MESSAGE })
		}
		const billingCompanyId = input.billingCompanyId?.trim() || null
		if (isBillingArrangement) {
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
			if (quotedTotalPhp > 0) {
				await this.clientBilling.assertRetainerCoverage(
					row.enpUserId,
					billingCompanyId,
					quotedTotalPhp
				)
			} else {
				await this.clientBilling.assertActiveRetainerForCompany(row.enpUserId, billingCompanyId)
			}
			quoteExternalPaidFeePhp = null
		}
		const needsOnlinePayment =
			quotedTotalPhp > 0 &&
			row.bookingPaymentMethod !== "cash" &&
			!isBillingArrangement &&
			!isWaived &&
			!isCash &&
			!clientChoosesPayment
		const useExternalPayment = needsOnlinePayment && resolvedPaymentChannel === "external"
		const usePaymongo = needsOnlinePayment && resolvedPaymentChannel === "paymongo"
		if (useExternalPayment) {
			await this.quoteExternalPayment.saveEnpDetails(row.enpUserId, input.externalPayment!)
		} else if (clientChoosesPayment && input.externalPayment) {
			/** Save account details for the client picker without locking the channel. */
			await this.quoteExternalPayment.saveEnpDetails(row.enpUserId, input.externalPayment)
		} else if (usePaymongo) {
			try {
				await this.quotePaymongo.assertCanIssue(row.enpUserId, row.workspaceSubOrgId)
			} catch (error) {
				throw new ORPCError("SERVICE_UNAVAILABLE", {
					message:
						error instanceof Error
							? error.message
							: "PayMongo is not configured on this server",
				})
			}
		} else if (needsOnlinePayment) {
			await this.quoteEinvoice.assertCanInvoiceQuote(row.enpUserId, row.workspaceSubOrgId)
		}

		const now = new Date()
		for (const item of input.lineItems) {
			const enpDocTypeId = item.enpDocumentTypeId?.trim()
			if (enpDocTypeId && !bookedTypeIds.has(enpDocTypeId)) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Document type is not part of this appointment booking",
				})
			}
			const { feePhp, edstCount, edstAmountPhp } = resolveQuotedFeeAndEdst(
				item.feePhp,
				item.edstCount,
				item.edstAmountPhp,
				item.edstStamps
			)
			const quoteRemarksIssue = validateNotarialFeeRemarks({
				feeRemarks: item.feeRemarks,
				isConsultation,
			})
			if (quoteRemarksIssue) {
				throw new ORPCError("BAD_REQUEST", { message: quoteRemarksIssue })
			}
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
			await db
				.update(appointmentDocuments)
				.set({
					notarizationType: item.notarizationType,
					feePhp,
					feeRemarks,
					enpDocumentTypeId: enpDocTypeId ?? null,
					edstCount: edst.edstCount,
					edstAmountCentavos: edst.edstAmountCentavos,
					edstAtcCode: edst.edstAtcCode,
					edstStamps: edst.edstStamps,
				})
				.where(
					and(
						eq(appointmentDocuments.appointmentId, appointmentId),
						eq(appointmentDocuments.fileObjectId, item.fileObjectId)
					)
				)
		}

		const primaryAct = input.lineItems[0]!.notarizationType
		const quoteVatApplied = await resolveEnpQuoteVatApplied(row.enpUserId)
		const [updated] = await db
			.update(appointments)
			.set({
				status: "quote_sent",
				notarizationType: primaryAct,
				quoteSentAt: now,
				quoteExpiresAt: null,
				quoteVatApplied,
				quoteNotes: input.notes?.trim() || null,
				quoteSecretaryName: input.secretaryName.trim() || null,
				quoteSecretaryPhone: input.secretaryPhone.trim() || null,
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
			.where(eq(appointments.id, appointmentId))
			.returning()
		if (!updated) throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Quote update failed" })

		if (!clientChoosesPayment) {
			await this.issueQuoteEinvoice(appointmentId)
		}

		const shaped = (await this.shapeMany([updated]))[0]!
		this.events.emitToUser(row.clientUserId, "appointments:updated", {
			appointmentId,
			status: "quote_sent",
		})
		this.notifySecretaryUsersForEnp(row.enpUserId, "appointments:updated", {
			appointmentId,
			status: "quote_sent",
		})
		void this.notifyBookingQuoteSent(updated, {
			enpName: shaped.enpName,
			clientName: shaped.clientName,
			totalPhp: shaped.quoteTotalPhp,
		}).catch(err => {
			this.log.error(
				`quote-sent email failed for appointment ${appointmentId}: ${
					err instanceof Error ? err.message : String(err)
				}`
			)
		})
		return shaped
	}

	/**
	 * Client chooses a payment method on a quote the ENP left open (`quotePaymentChannel` null).
	 * Issues PayMongo / AltPayNet / external payment afterward; cash waits for accept.
	 */
	async selectBookingQuotePaymentChannel(
		ctx: QlegalSessionContext | null,
		input: SelectBookingQuotePaymentChannel
	): Promise<Appointment> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const appointmentId = input.id
		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		if (ctx.userId !== row.clientUserId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the client can choose a payment method for this quote",
			})
		}
		if (row.status !== "quote_sent") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Payment method can only be chosen while a quote is open",
			})
		}
		if (row.quotePaymentChannel) {
			if (row.quotePaymentChannel === input.paymentChannel) {
				return (await this.shapeMany([row]))[0]!
			}
			throw new ORPCError("BAD_REQUEST", {
				message: "A payment method is already set for this quote",
			})
		}

		const available = await this.resolveClientSelectableQuoteChannels(row)
		if (!available.includes(input.paymentChannel)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "That payment method is not available for this quote",
			})
		}

		if (input.paymentChannel === "paymongo") {
			try {
				await this.quotePaymongo.assertCanIssue(row.enpUserId, row.workspaceSubOrgId)
			} catch (error) {
				throw new ORPCError("SERVICE_UNAVAILABLE", {
					message:
						error instanceof Error
							? error.message
							: "PayMongo is not configured on this server",
				})
			}
			if (!(await this.quotePaymongo.isEnpPaymongoLinked(row.enpUserId))) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"This notary hasn't set up PayMongo yet. Choose another payment method.",
				})
			}
		} else if (input.paymentChannel === "external") {
			const [enp] = await db
				.select({ details: enpProfiles.externalPaymentDetails })
				.from(enpProfiles)
				.where(eq(enpProfiles.userId, row.enpUserId))
				.limit(1)
			if (!enp?.details) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"Your notary has not set up GCash, Maya, or bank transfer details yet. Choose another method.",
				})
			}
		} else if (input.paymentChannel === "altpaynet") {
			try {
				await this.quoteEinvoice.assertCanInvoiceQuote(row.enpUserId, row.workspaceSubOrgId)
			} catch (error) {
				throw new ORPCError("SERVICE_UNAVAILABLE", {
					message:
						error instanceof Error
							? error.message
							: "AltPayNet e-invoice is not available for this quote",
				})
			}
		} else if (input.paymentChannel === "cash") {
			const purpose = row.appointmentPurpose ?? "notarization"
			const isRen = row.sessionMode === "remote" && purpose === "notarization"
			if (row.sessionMode !== "in_person" && !isRen) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Cash is only available for in-person or remote notarization quotes",
				})
			}
		}

		const now = new Date()
		const [updated] = await db
			.update(appointments)
			.set({
				quotePaymentChannel: input.paymentChannel,
				updatedAt: now,
			})
			.where(eq(appointments.id, appointmentId))
			.returning()
		if (!updated) throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not save payment method" })

		const linkedReviews = await db
			.update(documentReviewRequests)
			.set({
				quotePaymentChannel: input.paymentChannel,
				updatedAt: now,
			})
			.where(eq(documentReviewRequests.quoteAppointmentId, appointmentId))
			.returning({ id: documentReviewRequests.id })

		if (input.paymentChannel === "cash") {
			await this.quoteEinvoice.supersedeOpen({ appointmentId }, "Client chose cash")
			await this.quotePaymongo.supersedeOpen(appointmentId, "Client chose cash")
			await this.quoteExternalPayment.supersedeOpen(appointmentId, "Client chose cash")
		} else {
			await this.issueQuoteEinvoice(appointmentId)
		}

		const shaped = (await this.shapeMany([updated]))[0]!
		this.events.emitToUser(row.clientUserId, "appointments:updated", {
			appointmentId,
			status: "quote_sent",
		})
		this.notifySecretaryUsersForEnp(row.enpUserId, "appointments:updated", {
			appointmentId,
			status: "quote_sent",
		})
		for (const review of linkedReviews) {
			this.events.emitToUser(row.clientUserId, "document-review:updated", {
				reviewRequestId: review.id,
				status: "quote_sent",
			})
			this.notifySecretaryUsersForEnp(row.enpUserId, "document-review:updated", {
				reviewRequestId: review.id,
				status: "quote_sent",
			})
		}
		return shaped
	}

	async acceptBookingQuote(
		ctx: QlegalSessionContext | null,
		input: AcceptBookingQuote
	): Promise<Appointment> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const appointmentId = input.id
		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		if (ctx.userId !== row.clientUserId) {
			throw new ORPCError("FORBIDDEN", { message: "Only the client can accept a booking quote" })
		}
		if (row.status === "confirmed" && row.bookingPaymentMethod) {
			return (await this.shapeMany([row]))[0]!
		}
		if (row.status !== "quote_sent") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Only appointments with a sent quote can be accepted",
			})
		}
		if (row.quoteExpiresAt && row.quoteExpiresAt < new Date()) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"This quote has expired. The notary will need to send a new quote for you to accept.",
			})
		}
		// T-007: the client accepting is checked against the assigned ENP, not the caller.
		await assertAppointmentNotarizationNotFrozen(row)
		await assertQuoteAppointmentHybridSetupConfirmed(row.id)

		// RON-188: CTC quote shells cannot be marked paid via cash / billed / waived accept.
		const ctcReview = await findCtcReviewForQuoteAppointment(row.id)
		if (ctcReview) {
			const succeeded = await this.findSucceededMeetingPaymentIntent(appointmentId)
			const externalConfirmed =
				succeeded?.provider === "external" &&
				Boolean(
					succeeded.metadata &&
						typeof succeeded.metadata === "object" &&
						(succeeded.metadata as { confirmedByUserId?: string }).confirmedByUserId
				)
			const onlineSettled =
				succeeded?.status === "succeeded" &&
				succeeded.provider !== "cash" &&
				succeeded.provider !== "external"
			if (!externalConfirmed && !onlineSettled) {
				throw new ORPCError("BAD_REQUEST", { message: CTC_CASH_ACCEPT_BLOCKED_MESSAGE })
			}
			return this.finalizeBookingQuoteAcceptance(row, "online")
		}

		const { notarialFeePhp } = await this.resolveMeetingPaymentFees(appointmentId)
		if (row.quotePaymentChannel === "waived") {
			if (notarialFeePhp > 0) {
				throw new ORPCError("BAD_REQUEST", { message: WAIVED_FEE_PLATFORM_BALANCE_MESSAGE })
			}
			// Mark settled so mid-session fee edits cannot reopen payment on a pro bono quote.
			return this.finalizeBookingQuoteAcceptance(row, "waived")
		}

		if (row.quotePaymentChannel === "billing_arrangement") {
			const companyId = row.quoteBillingCompanyId?.trim()
			if (!companyId) {
				throw new ORPCError("BAD_REQUEST", {
					message: "This quote is missing a billing company. Ask the notary to resend it.",
				})
			}
			if (notarialFeePhp > 0) {
				await this.clientBilling.recordRetainerUsage({
					enpUserId: row.enpUserId,
					billingCompanyId: companyId,
					clientUserId: row.clientUserId,
					appointmentId: row.id,
					amountPhp: notarialFeePhp,
					description: row.title?.trim() || "Retainer usage",
					actorUserId: ctx.userId,
				})
			} else {
				await this.clientBilling.assertActiveRetainerForCompany(row.enpUserId, companyId)
			}
			return this.finalizeBookingQuoteAcceptance(row, "billed")
		}

		if (notarialFeePhp <= 0) {
			// ₱0 / pro bono acceptance still locks quote fees for the live session.
			return this.finalizeBookingQuoteAcceptance(row, "waived")
		}

		if (!row.quotePaymentChannel) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Choose how you will pay this quote before accepting",
			})
		}

		const paymentMethod = input.paymentMethod
		if (paymentMethod === "cash") {
			if (!bookingQuoteCashAllowed(row.sessionMode, row.quotePaymentChannel)) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Remote appointments must be paid through the e-invoice before confirmation",
				})
			}
			await this.quoteEinvoice.supersedeOpen(
				{ appointmentId },
				"Client chose to pay cash in person"
			)
			return this.finalizeBookingQuoteAcceptance(row, "cash")
		}

		const payFirstMessage = "Pay the e-invoice emailed to you before accepting this quote"
		if (bookingQuoteRequiresOnlinePayment(row.sessionMode) && paymentMethod !== "online") {
			throw new ORPCError("BAD_REQUEST", { message: payFirstMessage })
		}

		const succeeded = await this.findSucceededMeetingPaymentIntent(appointmentId)
		if (!succeeded) {
			throw new ORPCError("BAD_REQUEST", { message: payFirstMessage })
		}

		return this.finalizeBookingQuoteAcceptance(row, "online")
	}

	/**
	 * Email the appointment lifecycle notice to the client and, optionally, the notary.
	 *
	 * Centralised so every lifecycle event sends the same fields. Failures are logged and
	 * swallowed: a notification must never roll back a booking, a cancellation or a decline that
	 * has already been committed.
	 */
	/**
	 * Email one participant that their signing window moved.
	 *
	 * Complements the existing in-app DM: a DM is only seen on next sign-in, which is no use when
	 * the point of the message is that a time has changed. Failures are logged and swallowed so a
	 * mail problem cannot fail the reschedule itself.
	 */
	private async emailSignerScheduleChange(args: {
		userId: string
		documentTitle: string
		scheduledAt: string
		url?: string
	}): Promise<void> {
		try {
			const [recipient] = await db
				.select({ email: users.email })
				.from(users)
				.where(eq(users.id, args.userId))
				.limit(1)
			if (!recipient?.email) return
			await this.email.sendTransactional(recipient.email, "appointment_signing_slot_rescheduled", {
				appointmentTitle: args.documentTitle,
				scheduledAt: args.scheduledAt,
				appointmentUrl: args.url ?? "",
			})
		} catch (error) {
			this.log.warn(
				`Failed signing-schedule email for user ${args.userId}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
		}
	}

	private confirmedAppointmentIcs(row: typeof appointments.$inferSelect, enpName?: string | null) {
		return [
			appointmentIcsAttachment({
				appointmentId: row.id,
				title: row.title,
				scheduledAt: row.scheduledAt,
				durationMinutes: row.durationMinutes,
				description: row.description,
				location: row.location,
				meetingUrl: row.meetingUrl,
				enpName,
				appointmentUrl: `${publicAppUrl()}/appointments/${encodeURIComponent(row.id)}`,
				uidDomain: new URL(publicAppUrl()).host,
			}),
		]
	}

	/** Client + ENP: booking quote was just sent. */
	private async notifyBookingQuoteSent(
		row: typeof appointments.$inferSelect,
		opts: {
			enpName?: string | null
			clientName?: string | null
			totalPhp?: number | null
		} = {}
	): Promise<void> {
		try {
			const recipientIds = [row.clientUserId, row.enpUserId].filter(
				(id, i, all) => Boolean(id) && all.indexOf(id) === i
			)
			const recipients = await db
				.select({ id: users.id, email: users.email })
				.from(users)
				.where(inArray(users.id, recipientIds))

			const appointmentUrl = `${publicAppUrl()}/appointments/${encodeURIComponent(row.id)}`
			const totalPhp =
				typeof opts.totalPhp === "number" && opts.totalPhp > 0
					? opts.totalPhp.toLocaleString("en-PH")
					: ""
			const enpName = opts.enpName?.trim() || "Your notary"
			const clientName = opts.clientName?.trim() || "the client"
			const title = row.title

			for (const recipient of recipients) {
				if (!recipient.email) continue
				if (recipient.id === row.clientUserId) {
					await this.email.sendTransactional(recipient.email, "quote_sent", {
						name: clientName,
						enpName,
						title,
						totalPhp,
						reviewUrl: appointmentUrl,
					})
				} else if (recipient.id === row.enpUserId) {
					await this.email.sendTransactional(recipient.email, "quote_sent_enp", {
						name: enpName,
						clientName,
						title,
						totalPhp,
						reviewUrl: appointmentUrl,
					})
				}
			}
		} catch (error) {
			this.log.error(
				`Failed to send quote-sent email for appointment ${row.id}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
		}
	}

	private async notifyQuotePaymentDeadline(
		row: typeof appointments.$inferSelect,
		quoteExpiresAt: Date,
		durationMinutes: number
	): Promise<void> {
		try {
			const [client] = await db
				.select({ email: users.email, name: users.name })
				.from(users)
				.where(eq(users.id, row.clientUserId))
				.limit(1)
			if (!client?.email) return
			const [enp] = await db
				.select({ name: users.name })
				.from(users)
				.where(eq(users.id, row.enpUserId))
				.limit(1)
			const deadlineAt = new Intl.DateTimeFormat("en-PH", {
				dateStyle: "medium",
				timeStyle: "short",
				timeZone: "Asia/Manila",
			}).format(quoteExpiresAt)
			await this.email.sendTransactional(client.email, "quote_payment_deadline", {
				name: client.name.trim() || "there",
				enpName: enp?.name.trim() || "Your notary",
				title: row.title,
				windowLabel: formatQuotePaymentWindow(durationMinutes),
				deadlineAt,
				replaced: row.quoteExpiresAt ? "yes" : "no",
				reviewUrl: `${publicAppUrl()}/appointments/${encodeURIComponent(row.id)}`,
			})
		} catch (error) {
			this.log.error(
				`Failed to send payment-deadline email for appointment ${row.id}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
		}
	}

	private async notifyAppointmentLifecycle(
		row: typeof appointments.$inferSelect,
		template:
			| "appointment_requested"
			| "appointment_confirmed"
			| "appointment_declined"
			| "appointment_cancelled",
		opts: { enpName?: string | null; reason?: string; notifyEnp?: boolean } = {}
	): Promise<void> {
		try {
			const recipientIds = [row.clientUserId, ...(opts.notifyEnp ? [row.enpUserId] : [])].filter(
				(id, i, all) => all.indexOf(id) === i
			)
			const recipients = await db
				.select({ email: users.email })
				.from(users)
				.where(inArray(users.id, recipientIds))

			const vars: Record<string, string> = {
				appointmentTitle: row.title,
				scheduledAt: row.scheduledAt.toISOString(),
				enpName: opts.enpName ?? "",
				location: row.location ?? "",
				appointmentUrl: `${publicAppUrl()}/appointments/${encodeURIComponent(row.id)}`,
				reason: opts.reason ?? "",
				declineReason: template === "appointment_declined" ? (opts.reason ?? "") : "",
				appointmentPurpose: row.appointmentPurpose ?? "notarization",
			}
			// Only a confirmed appointment is worth adding to a calendar.
			const attachments =
				template === "appointment_confirmed"
					? this.confirmedAppointmentIcs(row, opts.enpName)
					: undefined

			for (const recipient of recipients) {
				if (!recipient.email) continue
				await this.email.sendTransactional(
					recipient.email,
					template,
					vars,
					attachments ? { attachments } : undefined
				)
			}
		} catch (error) {
			this.log.error(
				`Failed to send ${template} email for appointment ${row.id}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
		}
	}

	/** Debit session Qredits at quote pay/accept; never fails the payment path. */
	private enqueueQuotePaidQreditCharge(appointmentId: string): void {
		void this.tokens.chargeEnpQreditsForPaidQuote(appointmentId).catch(error => {
			this.log.warn(
				`Quote-paid Qredit charge failed for appointment ${appointmentId}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
		})
	}

	private async finalizeBookingQuoteAcceptance(
		row: typeof appointments.$inferSelect,
		bookingPaymentMethod: "cash" | "online" | "billed" | "waived" | null
	): Promise<Appointment> {
		if (row.status === "confirmed") {
			this.enqueueQuotePaidQreditCharge(row.id)
			return (await this.shapeMany([row]))[0]!
		}

		const now = new Date()
		const canStart = computeCanStart({
			status: "confirmed",
			scheduledAt: row.scheduledAt,
			durationMinutes: row.durationMinutes,
			now,
			leadMinutes: env.APPOINTMENT_SESSION_LEAD_MINUTES,
			appointmentPurpose: row.appointmentPurpose,
		})

		const [updated] = await db
			.update(appointments)
			.set({
				status: "confirmed",
				bookingPaymentMethod,
				confirmedAt: now,
				canStart,
				updatedAt: now,
			})
			.where(eq(appointments.id, row.id))
			.returning()
		if (!updated) throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Update failed" })

		const shaped = (await this.shapeMany([updated]))[0]!
		const payload = { appointmentId: row.id, status: "confirmed" as const }
		this.events.emitToUser(row.clientUserId, "appointments:updated", payload)
		if (row.enpUserId !== row.clientUserId) {
			this.events.emitToUser(row.enpUserId, "appointments:updated", payload)
		}
		this.notifySecretaryUsersForEnp(row.enpUserId, "appointments:updated", payload)

		await this.notifyAppointmentLifecycle(row, "appointment_confirmed", {
			enpName: shaped.enpName,
			notifyEnp: true,
		})

		await tryReserveEnbEntriesForPaidQuote(row.id)

		await tryFinalizeDocumentReviewAfterQuotePayment(
			row.id,
			(clientId, enpId, payload) => {
				this.events.emitToUser(clientId, "document-review:updated", payload)
				if (enpId && enpId !== clientId) {
					this.events.emitToUser(enpId, "document-review:updated", payload)
				}
			},
			{
				bootstrapQuicksignMeetings: args =>
					this.documentReviewRequests.bootstrapQuicksignAfterQuoteFinalize(args),
			}
		)
		await this.documentReviewRequests.finalizeInPersonQuoteAfterOnlinePayment(row.id)
		this.enqueueQuotePaidQreditCharge(row.id)

		return shaped
	}

	async declineBookingQuote(
		ctx: QlegalSessionContext | null,
		_input: DeclineBookingQuote
	): Promise<Appointment> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		throw new ORPCError("FORBIDDEN", {
			message:
				"Only the assigned notary can cancel this appointment. Contact your ENP if you need changes.",
		})
	}

	async cancelAppointment(
		ctx: QlegalSessionContext | null,
		input: CancelAppointment
	): Promise<Appointment> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db.select().from(appointments).where(eq(appointments.id, input.id)).limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Appointment ${input.id} not found` })

		const isEnp = ctx.userId === row.enpUserId
		const isClient = ctx.userId === row.clientUserId
		if (!isEnp && !isClient) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the assigned ENP or client can cancel this appointment",
			})
		}

		if (isEnp) {
			const enpKyc = await assertProfileKycVerified(ctx.userId, "enp")
			if (!enpKyc.ok) throw new ORPCError("FORBIDDEN", { message: enpKyc.detail })
			const enpGovId = await assertGovernmentIdAllowsNotarialActs(ctx.userId)
			if (!enpGovId.ok) throw new ORPCError("FORBIDDEN", { message: enpGovId.detail })
			// Cancelling is allowed without an approved commission certificate (Ken, T-007).

			if (!canEnpCancelAppointment(row.status)) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"Only pending, quote-sent, confirmed, or in-session appointments can be cancelled",
				})
			}

			const succeeded = await this.findSucceededMeetingPaymentIntent(input.id)
			const blockReason = enpCancelBlockedReason(row.status, succeeded?.settlementStatus, {
				appointmentPurpose: row.appointmentPurpose,
				enbSigningStatus: row.enbSigningStatus,
			})
			if (blockReason) {
				throw new ORPCError("BAD_REQUEST", { message: blockReason })
			}
		} else if (!canClientCancelAppointment(row.status, row.sessionMode)) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Only pending, quote-sent, confirmed, or live REN/hybrid sessions can be cancelled by clients",
			})
		} else if (
			notarizationCompleteBlocksCancel({
				appointmentPurpose: row.appointmentPurpose,
				enbSigningStatus: row.enbSigningStatus,
			})
		) {
			throw new ORPCError("BAD_REQUEST", {
				message: NOTARIZATION_COMPLETE_CANCEL_BLOCKED_REASON,
			})
		}

		const actor = isEnp ? "enp" : "client"
		if (!validAppointmentCancellationReason(input.reasonCode, input.reason, actor)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Select Expensive, Conflict of Time / Schedule, or Other with an explanation",
			})
		}

		if (isEnp) {
			// Charge before the appointment closes. A shortfall throws and leaves it open.
			// Client cancellation and reschedule do not call this. No-show uses
			// finalizeCancellation directly and does not debit a Qredit.
			await this.tokens.chargeEnpFullCancellationToken({
				userId: ctx.userId,
				appointmentId: input.id,
			})
			const cancelled = await this.finalizeCancellation(ctx, row, input.reason, "enp", {
				reasonCode: input.reasonCode,
			})
			if (!cancelled) {
				throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Update failed" })
			}
			return cancelled
		}

		await db
			.update(clientProfiles)
			.set({
				appointmentCancellationCount: sql`${clientProfiles.appointmentCancellationCount} + 1`,
				updatedAt: new Date(),
			})
			.where(eq(clientProfiles.userId, row.clientUserId))

		const cancelled = await this.finalizeCancellation(ctx, row, input.reason, "client", {
			reasonCode: input.reasonCode,
		})
		if (!cancelled) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Update failed" })
		}
		return cancelled
	}

	async getClientCancelPreview(ctx: QlegalSessionContext | null, appointmentId: string) {
		return this.wallet.getClientCancelPreview(ctx, appointmentId)
	}

	/**
	 * Permanently closes an ENP-cancelled appointment when its secretary decides not to
	 * request a replacement. The appointment remains cancelled, but leaves the reassignment
	 * queue; any held session payment or quote credit is released using the same idempotent
	 * cancellation-credit paths as a client-denied reassignment.
	 */
	async finalizeSecretaryCancellation(
		ctx: QlegalSessionContext | null,
		input: FinalizeSecretaryCancellationInput
	): Promise<Appointment> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		if (ctx.role !== "secretary") {
			throw new ORPCError("FORBIDDEN", {
				message: "Only a secretary can finalize this cancellation",
			})
		}

		const [row] = await db
			.select()
			.from(appointments)
			.innerJoin(enpProfiles, eq(enpProfiles.userId, appointments.enpUserId))
			.innerJoin(secretarySubOrgMemberships, enpInSecretaryOrg())
			.where(
				and(
					eq(appointments.id, input.appointmentId),
					eq(secretarySubOrgMemberships.secretaryUserId, ctx.userId),
					eq(appointments.status, "cancelled"),
					eq(appointments.cancelledBy, "enp")
				)
			)
			.limit(1)
		const appointment = row?.appointments
		if (!appointment) {
			throw new ORPCError("NOT_FOUND", {
				message: "ENP-cancelled appointment is not available for final cancellation",
			})
		}

		if (appointment.reassignmentClosedAt) {
			return (await this.shapeMany([appointment]))[0]!
		}

		const reason =
			input.reason?.trim() || "Secretary cancelled the appointment without reassignment"

		const now = new Date()
		await db.transaction(async tx => {
			await tx
				.update(appointments)
				.set({ reassignmentClosedAt: now, updatedAt: now })
				.where(and(eq(appointments.id, appointment.id), isNull(appointments.reassignmentClosedAt)))
			await tx
				.update(appointmentReassignmentProposals)
				.set({
					status: "withdrawn",
					clientDecisionReason: reason,
					decidedByUserId: ctx.userId,
					decidedAt: now,
					updatedAt: now,
				})
				.where(
					and(
						eq(appointmentReassignmentProposals.appointmentId, appointment.id),
						eq(appointmentReassignmentProposals.status, "pending")
					)
				)
		})

		const payload = { appointmentId: appointment.id, status: "cancelled" as const }
		this.events.emitToUser(appointment.clientUserId, "appointments:updated", payload)
		if (appointment.enpUserId !== appointment.clientUserId) {
			this.events.emitToUser(appointment.enpUserId, "appointments:updated", payload)
		}
		this.notifySecretaryUsersForEnp(appointment.enpUserId, "appointments:updated", payload)
		return (await this.shapeMany([appointment]))[0]!
	}

	async acceptEnpReassignment(
		ctx: QlegalSessionContext | null,
		input: DecideAppointmentReassignmentInput
	): Promise<Appointment> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const result = await db.transaction(async tx => {
			const [proposal] = await tx
				.select()
				.from(appointmentReassignmentProposals)
				.where(
					and(
						eq(appointmentReassignmentProposals.id, input.proposalId),
						eq(appointmentReassignmentProposals.appointmentId, input.id)
					)
				)
				.limit(1)
			if (!proposal) {
				throw new ORPCError("NOT_FOUND", { message: "ENP change request not found" })
			}

			if (proposal.status === "accepted" && proposal.acceptedReplacementAppointmentId) {
				const [replacement] = await tx
					.select()
					.from(appointments)
					.where(eq(appointments.id, proposal.acceptedReplacementAppointmentId))
					.limit(1)
				if (replacement) {
					const [reviewRequest] = await tx
						.select({
							id: documentReviewRequests.id,
							pairingBasis: documentReviewRequests.pairingBasis,
						})
						.from(documentReviewRequests)
						.where(eq(documentReviewRequests.approvedAppointmentId, proposal.appointmentId))
						.limit(1)
					if (reviewRequest) {
						const stamp = await reviewStampFromReplacement(replacement, reviewRequest)
						await tx
							.update(documentReviewRequests)
							.set({
								approvedAppointmentId: replacement.id,
								enpUserId: replacement.enpUserId,
								// MED2: the review follows the replacement ENP's firm.
								enpFirmSubOrgId: stamp.enpFirmSubOrgId,
								pairingBasis: stamp.pairingBasis,
								updatedAt: new Date(),
							})
							.where(eq(documentReviewRequests.id, reviewRequest.id))
					}
					return {
						appointment: replacement,
						requestedByUserId: proposal.requestedByUserId,
						reviewRequestId: reviewRequest?.id ?? null,
					}
				}
			}

			if (proposal.status !== "pending") {
				throw new ORPCError("BAD_REQUEST", {
					message: "This ENP change request is no longer pending",
				})
			}

			const [source] = await tx
				.select()
				.from(appointments)
				.where(eq(appointments.id, input.id))
				.limit(1)
			if (!source) throw new ORPCError("NOT_FOUND", { message: "Appointment not found" })
			if (source.clientUserId !== ctx.userId) {
				throw new ORPCError("FORBIDDEN", {
					message: "Only the appointment client can accept this ENP change",
				})
			}
			if (source.status !== "cancelled" || source.cancelledBy !== "enp") {
				throw new ORPCError("BAD_REQUEST", {
					message: "Only ENP-cancelled appointments can be reassigned",
				})
			}
			// T-007: the replacement ENP is re-checked live, so notarization never moves to an ENP
			// who can't notarize right now (e.g. revoked since the proposal was made).
			if (isNotarialAppointment(source)) await assertEnpCanNotarize(proposal.proposedEnpUserId)

			const now = new Date()

			// Claim the proposal atomically before creating anything. The status check
			// above is a plain read, so without this two concurrent accepts (or an
			// accept racing a deny) both pass it and each inserts a replacement
			// appointment — the proposal row is only written at the end, so neither
			// transaction blocks the other. The guarded UPDATE makes the second
			// decider match zero rows and fail cleanly instead.
			const [claimedProposal] = await tx
				.update(appointmentReassignmentProposals)
				.set({
					status: "accepted",
					decidedByUserId: ctx.userId,
					decidedAt: now,
					updatedAt: now,
				})
				.where(
					and(
						eq(appointmentReassignmentProposals.id, proposal.id),
						eq(appointmentReassignmentProposals.status, "pending")
					)
				)
				.returning({ id: appointmentReassignmentProposals.id })
			if (!claimedProposal) {
				throw new ORPCError("CONFLICT", {
					message: "This ENP change request was already decided",
				})
			}

			const [succeeded] = await tx
				.select()
				.from(paymentIntents)
				.where(
					and(
						eq(paymentIntents.appointmentId, source.id),
						eq(paymentIntents.purpose, "meeting_session"),
						eq(paymentIntents.status, "succeeded")
					)
				)
				.orderBy(desc(paymentIntents.paidAt))
				.limit(1)
			const replacementStatus =
				succeeded || source.bookingPaymentMethod === "cash"
					? "confirmed"
					: source.quoteSentAt
						? "quote_sent"
						: "pending"
			// MED2: restamp the firm to the replacement ENP's firm and carry the pairing basis.
			const replacementStamp = await reassignedJobStamp(proposal.proposedEnpUserId, source)
			const [replacement] = await tx
				.insert(appointments)
				.values({
					clientUserId: source.clientUserId,
					enpUserId: proposal.proposedEnpUserId,
					workspaceSubOrgId: source.workspaceSubOrgId ?? null,
					enpFirmSubOrgId: replacementStamp.enpFirmSubOrgId,
					pairingBasis: replacementStamp.pairingBasis,
					title: source.title,
					description: source.description,
					status: replacementStatus,
					scheduledAt: source.scheduledAt,
					durationMinutes: source.durationMinutes,
					location: source.location,
					meetingUrl: source.meetingUrl,
					notes: source.notes,
					kind: source.kind,
					notarizationType: source.notarizationType,
					sessionMode: source.sessionMode,
					appointmentPurpose: source.appointmentPurpose,
					clientAppearanceMode: source.clientAppearanceMode ?? null,
					clientRecordingRequested: source.clientRecordingRequested,
					enpRecordingRequested: source.enpRecordingRequested,
					quoteSentAt: source.quoteSentAt,
					quoteVatApplied: source.quoteVatApplied,
					quoteNotes: source.quoteNotes,
					quoteSecretaryName: source.quoteSecretaryName,
					quoteSecretaryPhone: source.quoteSecretaryPhone,
					quoteExternalPaidFeePhp: source.quoteExternalPaidFeePhp,
					quoteBillingCompanyId: source.quoteBillingCompanyId,
					quotePaymentChannel: source.quotePaymentChannel,
					bookingPaymentMethod:
						succeeded || source.bookingPaymentMethod === "cash"
							? (source.bookingPaymentMethod ?? "online")
							: null,
					confirmedAt:
						succeeded || source.bookingPaymentMethod === "cash"
							? (source.confirmedAt ?? now)
							: null,
					canStart: false,
					canRejoin: false,
					expectedSessionSignerCount: source.expectedSessionSignerCount,
					sessionSignerRoles: source.sessionSignerRoles,
					sessionSignerSlots: source.sessionSignerSlots,
					createdAt: now,
					updatedAt: now,
				})
				.returning()
			if (!replacement) {
				throw new ORPCError("INTERNAL_SERVER_ERROR", {
					message: "Could not create replacement appointment",
				})
			}
			await this.messages.ensureDirectContact(source.clientUserId, proposal.proposedEnpUserId)

			const [reviewRequest] = await tx
				.select({ id: documentReviewRequests.id })
				.from(documentReviewRequests)
				.where(eq(documentReviewRequests.approvedAppointmentId, source.id))
				.limit(1)
			if (reviewRequest) {
				await tx
					.update(documentReviewRequests)
					.set({
						approvedAppointmentId: replacement.id,
						enpUserId: replacement.enpUserId,
						// MED2: the review follows the replacement ENP's firm.
						enpFirmSubOrgId: replacement.enpFirmSubOrgId,
						pairingBasis: replacement.pairingBasis,
						updatedAt: now,
					})
					.where(eq(documentReviewRequests.id, reviewRequest.id))
			}

			if (succeeded) {
				const existingMeta =
					succeeded.metadata && typeof succeeded.metadata === "object" ? succeeded.metadata : {}
				await tx
					.update(paymentIntents)
					.set({
						appointmentId: replacement.id,
						metadata: {
							...existingMeta,
							reassignedFromAppointmentId: source.id,
							reassignedToAppointmentId: replacement.id,
							reassignmentProposalId: proposal.id,
							reassignedAt: now.toISOString(),
						},
						updatedAt: now,
					})
					.where(eq(paymentIntents.id, succeeded.id))
			}

			const documents = await tx
				.select()
				.from(appointmentDocuments)
				.where(eq(appointmentDocuments.appointmentId, source.id))
			const documentTypeIds = [
				...new Set(documents.map(doc => doc.enpDocumentTypeId).filter(Boolean) as string[]),
			]
			const proposedOwnedTypeRows = documentTypeIds.length
				? await tx
						.select({ id: enpDocumentTypes.id })
						.from(enpDocumentTypes)
						.where(
							and(
								inArray(enpDocumentTypes.id, documentTypeIds),
								eq(enpDocumentTypes.enpUserId, proposal.proposedEnpUserId)
							)
						)
				: []
			const proposedOwnedTypeIds = new Set(proposedOwnedTypeRows.map(row => row.id))

			if (documents.length > 0) {
				await tx.insert(appointmentDocuments).values(
					documents.map(doc => ({
						appointmentId: replacement.id,
						fileObjectId: doc.fileObjectId,
						displayName: doc.displayName,
						documentType: doc.documentType,
						notarizationType: doc.notarizationType,
						enpDocumentTypeId:
							doc.enpDocumentTypeId && proposedOwnedTypeIds.has(doc.enpDocumentTypeId)
								? doc.enpDocumentTypeId
								: null,
						feePhp: doc.feePhp,
						edstCount: doc.edstCount,
						edstAmountCentavos: doc.edstAmountCentavos,
						edstAtcCode: doc.edstAtcCode,
						expectedSessionSignerCount: doc.expectedSessionSignerCount,
						sessionSignerRoles: doc.sessionSignerRoles,
						sessionSignerSlots: doc.sessionSignerSlots,
						createdAt: now,
					}))
				)
			}

			const typeRows = await tx
				.select()
				.from(appointmentDocumentTypes)
				.where(eq(appointmentDocumentTypes.appointmentId, source.id))
			const copyableTypeRows = typeRows.filter(row =>
				proposedOwnedTypeIds.has(row.enpDocumentTypeId)
			)
			if (copyableTypeRows.length > 0) {
				await tx.insert(appointmentDocumentTypes).values(
					copyableTypeRows.map(row => ({
						appointmentId: replacement.id,
						enpDocumentTypeId: row.enpDocumentTypeId,
						pricePhpSnapshot: row.pricePhpSnapshot,
						createdAt: now,
					}))
				)
			}

			const sourceQuicksignProjects = await tx
				.select()
				.from(quicksignProjects)
				.where(eq(quicksignProjects.appointmentId, source.id))
			for (const project of sourceQuicksignProjects) {
				const [replacementProject] = await tx
					.insert(quicksignProjects)
					.values({
						enpUserId: proposal.proposedEnpUserId,
						documentFileObjectId: project.documentFileObjectId,
						title: project.title,
						description: project.description,
						status: "draft",
						signingMode: project.signingMode,
						doconchainProjectUuid: null,
						documentPassword: null,
						notarizedFileObjectId: null,
						plotCompletedAt: null,
						principalSigningInviteSentAt: null,
						witnessSigningInvitesSentAt: null,
						enpSigningInviteSentAt: null,
						appointmentId: replacement.id,
						expiresAt: project.expiresAt,
						completedAt: null,
						notarizedPdfEmailedAt: null,
						createdAt: now,
						updatedAt: now,
					})
					.returning()
				if (!replacementProject) continue

				const signers = await tx
					.select()
					.from(quicksignSigners)
					.where(eq(quicksignSigners.projectId, project.id))
				if (signers.length > 0) {
					await tx.insert(quicksignSigners).values(
						signers.map(signer => ({
							projectId: replacementProject.id,
							firstName: signer.firstName,
							lastName: signer.lastName,
							email: signer.email,
							role: signer.role,
							sequenceOrder: signer.sequenceOrder,
							signedAt: null,
							createdAt: now,
							updatedAt: now,
						}))
					)
				}
			}

			await tx
				.update(appointmentReassignmentProposals)
				.set({
					status: "accepted",
					acceptedReplacementAppointmentId: replacement.id,
					decidedByUserId: ctx.userId,
					decidedAt: now,
					updatedAt: now,
				})
				.where(eq(appointmentReassignmentProposals.id, proposal.id))

			return {
				appointment: replacement,
				requestedByUserId: proposal.requestedByUserId,
				reviewRequestId: reviewRequest?.id ?? null,
			}
		})

		const payload = { appointmentId: result.appointment.id, status: result.appointment.status }
		this.events.emitToUser(result.appointment.clientUserId, "appointments:updated", payload)
		if (result.appointment.enpUserId !== result.appointment.clientUserId) {
			this.events.emitToUser(result.appointment.enpUserId, "appointments:updated", payload)
		}
		this.notifySecretaryUsersForEnp(result.appointment.enpUserId, "appointments:updated", payload)
		if (result.requestedByUserId !== result.appointment.clientUserId) {
			this.events.emitToUser(result.requestedByUserId, "appointments:updated", payload)
		}
		if (result.reviewRequestId) {
			const reviewPayload = {
				reviewRequestId: result.reviewRequestId,
				status: "approved" as const,
			}
			this.events.emitToUser(
				result.appointment.clientUserId,
				"document-review:updated",
				reviewPayload
			)
			if (result.requestedByUserId !== result.appointment.clientUserId) {
				this.events.emitToUser(result.requestedByUserId, "document-review:updated", reviewPayload)
			}
		}
		return (await this.shapeMany([result.appointment]))[0]!
	}

	async denyEnpReassignment(
		ctx: QlegalSessionContext | null,
		input: DecideAppointmentReassignmentInput
	): Promise<Appointment> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db.select().from(appointments).where(eq(appointments.id, input.id)).limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: "Appointment not found" })
		if (row.clientUserId !== ctx.userId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the appointment client can deny this ENP change",
			})
		}

		const [proposal] = await db
			.select()
			.from(appointmentReassignmentProposals)
			.where(
				and(
					eq(appointmentReassignmentProposals.id, input.proposalId),
					eq(appointmentReassignmentProposals.appointmentId, input.id)
				)
			)
			.limit(1)
		if (!proposal) throw new ORPCError("NOT_FOUND", { message: "ENP change request not found" })
		if (proposal.status !== "pending") {
			throw new ORPCError("BAD_REQUEST", {
				message: "This ENP change request is no longer pending",
			})
		}

		// Claim the denial before any money moves. The old order (wallet credit
		// first, unguarded status flip last) let a deny racing an accept refund the
		// client while the accept's replacement appointment went live — and let a
		// double-submitted deny credit twice. The guarded flip means exactly one
		// decision wins; a racing accept's own guarded claim then matches zero rows.
		const now = new Date()
		const [claimedDenial] = await db
			.update(appointmentReassignmentProposals)
			.set({
				status: "denied",
				clientDecisionReason: input.reason?.trim() || null,
				decidedByUserId: ctx.userId,
				decidedAt: now,
				updatedAt: now,
			})
			.where(
				and(
					eq(appointmentReassignmentProposals.id, proposal.id),
					eq(appointmentReassignmentProposals.status, "pending")
				)
			)
			.returning({ id: appointmentReassignmentProposals.id })
		if (!claimedDenial) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This ENP change request is no longer pending",
			})
		}

		const payload = { appointmentId: row.id, status: row.status }
		this.events.emitToUser(row.clientUserId, "appointments:updated", payload)
		if (row.enpUserId !== row.clientUserId) {
			this.events.emitToUser(row.enpUserId, "appointments:updated", payload)
		}
		this.notifySecretaryUsersForEnp(row.enpUserId, "appointments:updated", payload)
		if (proposal.requestedByUserId !== row.clientUserId) {
			this.events.emitToUser(proposal.requestedByUserId, "appointments:updated", payload)
		}
		return (await this.shapeMany([row]))[0]!
	}

	private async findSucceededCancellationFeeIntent(appointmentId: string, userId: string) {
		const [row] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.userId, userId),
					eq(paymentIntents.purpose, "cancellation_fee"),
					eq(paymentIntents.status, "succeeded"),
					/** Stub intents never count — they previously waived the wallet fee. */
					ne(paymentIntents.provider, "stub")
				)
			)
			.orderBy(desc(paymentIntents.paidAt))
			.limit(1)
		return row ?? null
	}

	private async finalizeCancellation(
		ctx: QlegalSessionContext,
		row: typeof appointments.$inferSelect,
		reason: string,
		cancelledBy: "client" | "enp",
		opts?: {
			reasonCode?: string
			/** Do not cancel if the appointment already left this status (payment won the race). */
			onlyWhileStatus?: "quote_sent"
		}
	): Promise<Appointment | null> {
		const now = new Date()
		const cancelReasonCode = normalizePersistedCancelReasonCode(opts?.reasonCode, cancelledBy)
		const cancelPatch = {
			status: "cancelled" as const,
			declineReason: reason.trim(),
			cancelledBy,
			cancelReasonCode,
			canStart: false,
			canRejoin: false,
			updatedAt: now,
		}

		// Payment can confirm the quote while this job is in flight. Claim the row first
		// so a lost race does not cancel after payment already went through.
		let updated: typeof appointments.$inferSelect | undefined
		if (opts?.onlyWhileStatus) {
			const [claimed] = await db
				.update(appointments)
				.set(cancelPatch)
				.where(and(eq(appointments.id, row.id), eq(appointments.status, opts.onlyWhileStatus)))
				.returning()
			if (!claimed) return null
			updated = claimed
		}

		await this.quoteEinvoice.supersedeOpen(
			{ appointmentId: row.id },
			`Appointment cancelled by ${cancelledBy}`
		)

		if (!updated) {
			const [written] = await db
				.update(appointments)
				.set(cancelPatch)
				.where(eq(appointments.id, row.id))
				.returning()
			if (!written) throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Update failed" })
			updated = written
		}

		// Split-REN parents cancel every open child so Client Transactions and the ENP
		// calendar cannot disagree on sibling meetings.
		const cancelledChildIds: string[] = []
		if (!row.parentAppointmentId) {
			const openChildren = await db
				.select({ id: appointments.id, status: appointments.status })
				.from(appointments)
				.where(
					and(
						eq(appointments.parentAppointmentId, row.id),
						inArray(appointments.status, ["pending", "quote_sent", "confirmed", "in_session"])
					)
				)
			if (openChildren.length > 0) {
				await db
					.update(appointments)
					.set(cancelPatch)
					.where(
						inArray(
							appointments.id,
							openChildren.map(child => child.id)
						)
					)
				for (const child of openChildren) {
					cancelledChildIds.push(child.id)
					if (child.status === "in_session") {
						await this.sessions.endRoomForAppointment(child.id)
					}
				}
			}
		}

		if (row.status === "in_session") {
			await this.sessions.endRoomForAppointment(row.id)
		}

		// Before finalize, a plotted IEN project belongs to the review booking but has
		// no appointmentId yet. Cancel those projects too, for either ENP or client.
		const reviewProjects = db
			.select({ id: documentReviewRequestFiles.quicksignProjectId })
			.from(documentReviewRequestFiles)
			.innerJoin(
				documentReviewRequests,
				eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
			)
			.where(
				and(
					eq(documentReviewRequests.enpUserId, row.enpUserId),
					eq(documentReviewRequests.clientUserId, row.clientUserId),
					eq(documentReviewRequests.sessionMode, "in_person"),
					or(
						eq(documentReviewRequests.approvedAppointmentId, row.id),
						eq(documentReviewRequests.quoteAppointmentId, row.id)
					)
				)
			)
		const cancelledQuicksign = await db
			.update(quicksignProjects)
			.set({ status: "cancelled", updatedAt: now })
			.where(
				and(
					or(
						eq(quicksignProjects.appointmentId, row.id),
						and(
							isNull(quicksignProjects.appointmentId),
							eq(quicksignProjects.enpUserId, row.enpUserId),
							inArray(quicksignProjects.id, reviewProjects)
						)
					),
					ne(quicksignProjects.status, "cancelled"),
					ne(quicksignProjects.status, "completed")
				)
			)
			.returning({ id: quicksignProjects.id })
		// Close the approved IEN review too (REN-consistent: cancelled booking = cancelled card).
		await cancelIenReviewRequestsForProjects(
			cancelledQuicksign.map(project => project.id),
			{ reason, now, appointmentId: row.id }
		)
		await this.cancelLinkedReviewRequestsForAppointment(row.id, reason, now)
		if (cancelledQuicksign.length > 0) {
			await db
				.update(documentReviewRequestFiles)
				.set({ quicksignProjectId: null })
				.where(
					inArray(
						documentReviewRequestFiles.quicksignProjectId,
						cancelledQuicksign.map(project => project.id)
					)
				)
		}

		// Close approved REN/hybrid meeting reviews so the Document reviews card
		// leaves "Scheduled" / "REN meeting ready" and View details is suppressed.
		// Include the parent id when a split child is cancelled — reviews point at the parent.
		const cancelledMeetingReviews = await cancelMeetingReviewRequestsForAppointment(
			[row.id, row.parentAppointmentId, ...cancelledChildIds].filter((id): id is string =>
				Boolean(id)
			),
			{ reason, now }
		)
		for (const review of cancelledMeetingReviews) {
			const reviewPayload = { reviewRequestId: review.id, status: "cancelled" as const }
			this.events.emitToUser(review.clientUserId, "document-review:updated", reviewPayload)
			if (review.enpUserId && review.enpUserId !== review.clientUserId) {
				this.events.emitToUser(review.enpUserId, "document-review:updated", reviewPayload)
			}
			if (review.enpUserId) {
				this.notifySecretaryUsersForEnp(review.enpUserId, "document-review:updated", reviewPayload)
			}
		}

		/** Paid/confirmed (and in-session) notarizations keep reserved ENB numbers in the book. */
		if (
			(row.status === "in_session" || row.status === "confirmed") &&
			row.appointmentPurpose !== "consultation"
		) {
			try {
				await this.registry.recordCancelledInSessionAct({
					enpUserId: row.enpUserId,
					appointmentId: row.id,
					reason: reason.trim(),
					title: row.title?.trim() || "Cancelled notarization session",
					notarizationType: row.notarizationType,
				})
			} catch (error) {
				this.log.warn(
					`Cancelled booking was not written to the notarial book for ${row.id}: ${
						error instanceof Error ? error.message : String(error)
					}`
				)
			}
		}

		const shaped = (await this.shapeMany([updated]))[0]!
		const payload = { appointmentId: row.id, status: "cancelled" as const }
		this.events.emitToUser(row.clientUserId, "appointments:updated", payload)
		if (row.enpUserId !== row.clientUserId) {
			this.events.emitToUser(row.enpUserId, "appointments:updated", payload)
		}
		this.notifySecretaryUsersForEnp(row.enpUserId, "appointments:updated", payload)
		for (const childId of cancelledChildIds) {
			const childPayload = { appointmentId: childId, status: "cancelled" as const }
			this.events.emitToUser(row.clientUserId, "appointments:updated", childPayload)
			if (row.enpUserId !== row.clientUserId) {
				this.events.emitToUser(row.enpUserId, "appointments:updated", childPayload)
			}
			this.notifySecretaryUsersForEnp(row.enpUserId, "appointments:updated", childPayload)
		}
		// This is the real cancellation path for every caller — both UI buttons and the two
		// system-initiated cancellations. It writes the status directly rather than going through
		// updateStatus, so the email must be sent here or a cancellation emails nobody.
		await this.notifyAppointmentLifecycle(updated, "appointment_cancelled", {
			enpName: shaped.enpName,
			reason: reason.trim(),
			notifyEnp: true,
		})
		/**
		 * Consultation principals often miss the cancel email (portal + QChat is where they live).
		 * Mirror reschedule: when the ENP cancels, send a direct message so the principal is told.
		 */
		if (cancelledBy === "enp" && (row.appointmentPurpose ?? "notarization") === "consultation") {
			await this.notifyConsultationCancelledByEnp({
				enpUserId: row.enpUserId,
				clientUserId: row.clientUserId,
				appointmentId: row.id,
				title: row.title,
				scheduledAt: row.scheduledAt,
				reason: reason.trim(),
				enpName: shaped.enpName,
			})
		}
		return shaped
	}

	/** Keep regular REN/hybrid/consultation review cards in sync with appointment cancellation. */
	private async cancelLinkedReviewRequestsForAppointment(
		appointmentId: string,
		reason: string,
		now: Date
	): Promise<void> {
		const cancelled = await db
			.update(documentReviewRequests)
			.set({
				status: "cancelled",
				rejectionReason: reason.trim() || null,
				updatedAt: now,
			})
			.where(
				and(
					or(
						eq(documentReviewRequests.approvedAppointmentId, appointmentId),
						eq(documentReviewRequests.quoteAppointmentId, appointmentId)
					),
					inArray(documentReviewRequests.status, ["approved", "quote_sent", "pending"])
				)
			)
			.returning({
				id: documentReviewRequests.id,
				clientUserId: documentReviewRequests.clientUserId,
				enpUserId: documentReviewRequests.enpUserId,
			})

		for (const review of cancelled) {
			const payload = { reviewRequestId: review.id, status: "cancelled" as const }
			this.events.emitToUser(review.clientUserId, "document-review:updated", payload)
			if (review.enpUserId) {
				this.events.emitToUser(review.enpUserId, "document-review:updated", payload)
				this.notifySecretaryUsersForEnp(review.enpUserId, "document-review:updated", payload)
			}
		}
	}

	/** Cancel quotes whose ENP-set payment deadline has passed. Quotes with no deadline stay open. */
	async expireUnpaidQuotes(now = new Date()): Promise<number> {
		const rows = await db
			.select()
			.from(appointments)
			.where(
				and(
					eq(appointments.status, "quote_sent"),
					isNotNull(appointments.quoteExpiresAt),
					lte(appointments.quoteExpiresAt, now)
				)
			)

		const reason = "Quote expired because the payment deadline passed without payment"
		let expired = 0
		for (const row of rows) {
			const hold = await this.quoteExternalPayment.quoteExpiryHold(row.id)
			if (hold === "settle") {
				try {
					await this.healOnlineBookingPaymentSideEffects(row.id, row.clientUserId, row.enpUserId)
				} catch (error) {
					this.log.error(
						`Failed to finish paid quote ${row.id}: ${error instanceof Error ? error.message : String(error)}`
					)
				}
				continue
			}
			if (hold === "pause") continue

			const systemCtx: QlegalSessionContext = {
				userId: row.enpUserId,
				sessionId: "system:quote-expiry",
				role: "enp",
				subOrgIds: [],
				complianceAuditAccess: false,
				activeContext: "personal",
				activeSubOrgId: null,
				availableContexts: { personal: true, firm: null },
			}

			try {
				const cancelled = await this.finalizeCancellation(systemCtx, row, reason, "enp", {
					reasonCode: "other",
					onlyWhileStatus: "quote_sent",
				})
				if (!cancelled) continue
				await this.documentReviewRequests.expireQuoteForAppointment(row.id, reason)
				expired += 1
			} catch (error) {
				this.log.error(
					`Failed to expire quote ${row.id}: ${error instanceof Error ? error.message : String(error)}`
				)
			}
		}

		return expired
	}

	/**
	 * ENP confirms client no-show after the grace window (no silent auto-cancel).
	 * Deducts the fixed no-show fee from any held meeting payment and credits the remainder.
	 */
	async publishIenToNotarialBookForEnp(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<{ ended: boolean; reason: string | null }> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const [row] = await db
			.select({ enpUserId: appointments.enpUserId })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row) {
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		}
		if (ctx.userId !== row.enpUserId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the assigned ENP can publish this session.",
			})
		}
		return this.publishIenQuicksignAppointmentToNotarialBook(appointmentId, row.enpUserId)
	}

	async applyClientNoShow(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<Appointment> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		if (ctx.userId !== row.enpUserId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the assigned ENP can cancel this appointment as a client no-show",
			})
		}

		const enpKyc = await assertProfileKycVerified(ctx.userId, "enp")
		if (!enpKyc.ok) throw new ORPCError("FORBIDDEN", { message: enpKyc.detail })
		const enpGovId = await assertGovernmentIdAllowsNotarialActs(ctx.userId)
		if (!enpGovId.ok) throw new ORPCError("FORBIDDEN", { message: enpGovId.detail })
		const isConsultation = (row.appointmentPurpose ?? "notarization") === "consultation"
		if (!isConsultation) {
			const enpCommission = await assertEnpCommissionAllowsNotarialActs(ctx.userId)
			if (!enpCommission.ok) throw new ORPCError("FORBIDDEN", { message: enpCommission.detail })
		}

		const result = await this.applyClientNoShowIfEligible(appointmentId)
		if (result.status === "skipped") {
			throw new ORPCError("BAD_REQUEST", { message: result.reason })
		}

		const [updated] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!updated) {
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		}
		return (await this.shapeMany([updated]))[0]!
	}

	/**
	 * Live meetings whose booked time is up: the room's `meeting_ends_at` has passed.
	 * Remote consultations are included: their booked end time is saved on the room.
	 * Notarization meetings are listed only when ENB signing is already completed — unfinished
	 * notarizations stay open past the clock so the ENP can extend or finish signing.
	 * Meetings paused because the ENP left mid-session are skipped until they rejoin (the
	 * countdown is frozen and `meeting_ends_at` is extended on resume).
	 * In-person sessions have no end time and are never listed.
	 */
	async listMeetingsPastTimeLimit(now = new Date()): Promise<string[]> {
		// Leave a short window after the clock hits zero so the ENP can add another 30 minutes.
		const endBefore = new Date(now.getTime() - REN_MEETING_EXTENSION_DECISION_MS)
		const rows = await db
			.select({
				appointmentId: appointments.id,
				appointmentPurpose: appointments.appointmentPurpose,
				enbSigningStatus: appointments.enbSigningStatus,
			})
			.from(appointments)
			.innerJoin(sessionRooms, eq(sessionRooms.appointmentId, appointments.id))
			.where(
				and(
					eq(appointments.status, "in_session"),
					isNull(sessionRooms.endedAt),
					isNull(sessionRooms.meetingPausedAt),
					isNull(sessionRooms.extensionRequestedAt),
					lte(sessionRooms.meetingEndsAt, endBefore)
				)
			)
		const eligible = rows.filter(row => {
			if ((row.appointmentPurpose ?? "notarization") === "consultation") return true
			return row.enbSigningStatus === "completed"
		})
		const ids = eligible.map(r => r.appointmentId)
		if (ids.length === 0) return []
		const pending = await db
			.select({ appointmentId: meetingExtensionRequests.appointmentId })
			.from(meetingExtensionRequests)
			.where(
				and(
					inArray(meetingExtensionRequests.appointmentId, ids),
					eq(meetingExtensionRequests.kind, "client_request"),
					eq(meetingExtensionRequests.status, "pending")
				)
			)
		const pendingIds = [...new Set(pending.map(row => row.appointmentId))]
		if (pendingIds.length === 0) return ids
		const notarized = await this.notarizedAppointmentIds(pendingIds)
		return ids.filter(id => !pendingIds.includes(id) || notarized.has(id))
	}

	/** True when every instrument on the appointment is notarized. Empty and partial sets are not. */
	async sessionDocumentsNotarized(appointmentId: string): Promise<boolean> {
		const notarized = await this.notarizedAppointmentIds([appointmentId])
		return notarized.has(appointmentId)
	}

	private async notarizedAppointmentIds(appointmentIds: string[]): Promise<Set<string>> {
		if (appointmentIds.length === 0) return new Set()
		const documents = await db
			.select({
				appointmentId: appointmentDocuments.appointmentId,
				fileObjectId: appointmentDocuments.fileObjectId,
			})
			.from(appointmentDocuments)
			.where(inArray(appointmentDocuments.appointmentId, appointmentIds))
		const signatures = await db
			.select({
				appointmentId: meetingSignatureRequests.appointmentId,
				documentFileObjectId: meetingSignatureRequests.documentFileObjectId,
				signerRole: meetingSignatureRequests.signerRole,
				status: meetingSignatureRequests.status,
			})
			.from(meetingSignatureRequests)
			.where(inArray(meetingSignatureRequests.appointmentId, appointmentIds))
		const byAppointment = new Map<string, RenNotarizationDocument[]>()
		const byDocument = new Map<string, RenNotarizationDocument>()
		for (const id of appointmentIds) byAppointment.set(id, [])
		for (const document of documents) {
			const entry: RenNotarizationDocument = { fileObjectId: document.fileObjectId, signatures: [] }
			byDocument.set(`${document.appointmentId}:${document.fileObjectId}`, entry)
			byAppointment.get(document.appointmentId)?.push(entry)
		}
		for (const signature of signatures) {
			byDocument
				.get(`${signature.appointmentId}:${signature.documentFileObjectId}`)
				?.signatures.push({ signerRole: signature.signerRole, status: signature.status })
		}
		const complete = new Set<string>()
		for (const [id, docs] of byAppointment) {
			if (renSessionNotarizationComplete(docs)) complete.add(id)
		}
		return complete
	}

	/**
	 * End a meeting whose booked time is up, as the assigned ENP, on the system's behalf.
	 * Consultations always auto-end. Notarization meetings only auto-end once they pass the same
	 * readiness check as End Session (docs + ENB + sealed PDFs).
	 */
	async endMeetingAtTimeLimit(appointmentId: string): Promise<void> {
		const [row] = await db
			.select({
				enpUserId: appointments.enpUserId,
				status: appointments.status,
				appointmentPurpose: appointments.appointmentPurpose,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row || row.status !== "in_session") return
		const [pendingDecision] = await db
			.select({ id: meetingExtensionRequests.id })
			.from(meetingExtensionRequests)
			.where(
				and(
					eq(meetingExtensionRequests.appointmentId, appointmentId),
					eq(meetingExtensionRequests.kind, "client_request"),
					eq(meetingExtensionRequests.status, "pending")
				)
			)
			.limit(1)
		if (pendingDecision && !(await this.sessionDocumentsNotarized(appointmentId))) return

		const isConsultation = (row.appointmentPurpose ?? "notarization") === "consultation"
		if (!isConsultation) {
			try {
				await this.meetingEnbSigning.assertReadyToEndSession(appointmentId)
			} catch (error) {
				this.log.debug(
					`Time-limit auto-end deferred for ${appointmentId}: ${
						error instanceof Error ? error.message : String(error)
					}`
				)
				return
			}
		}

		const systemCtx: QlegalSessionContext = {
			userId: row.enpUserId,
			sessionId: "system:meeting-time-limit",
			role: "enp",
			subOrgIds: [],
			complianceAuditAccess: false,
			activeContext: "personal" as const,
			activeSubOrgId: null,
			availableContexts: { personal: true, firm: null },
		}
		await this.updateStatus(systemCtx, appointmentId, "ended", undefined, undefined, {
			endedBySystem: "time_limit",
		})
		this.log.log(JSON.stringify({ event: "meeting_ended_at_time_limit", appointmentId }))
	}

	/**
	 * Finished remote sessions whose notary has been out of LiveKit for two minutes.
	 * An open notary connection, including a second tab, keeps the meeting off this list.
	 */
	async listRenSessionsReadyToEndAfterEnpLeft(now = new Date()): Promise<string[]> {
		const leftBefore = new Date(now.getTime() - REN_NOTARIZED_ENP_LEFT_MS)
		const enpSpan = enpLivekitSpanCondition(appointments.enpUserId)
		const latestEnpLeftAt = sql<Date | null>`(
			select max(${livekitParticipantSessions.leftAt})
			from ${livekitParticipantSessions}
			where ${livekitParticipantSessions.appointmentId} = ${appointments.id}
				and ${enpSpan}
		)`
		const rows = await db
			.select({ appointmentId: appointments.id })
			.from(appointments)
			.innerJoin(sessionRooms, eq(sessionRooms.appointmentId, appointments.id))
			.where(
				and(
					eq(appointments.status, "in_session"),
					eq(appointments.sessionMode, "remote"),
					eq(appointments.enbSigningStatus, "completed"),
					isNull(sessionRooms.endedAt),
					notExists(
						db
							.select({ id: livekitParticipantSessions.id })
							.from(livekitParticipantSessions)
							.where(
								and(
									eq(livekitParticipantSessions.appointmentId, appointments.id),
									eq(livekitParticipantSessions.open, true),
									enpSpan
								)
							)
					),
					lte(latestEnpLeftAt, leftBefore)
				)
			)
		return rows.map(row => row.appointmentId)
	}

	/**
	 * End a notarized REN session after the notary left, using the same path as End Session.
	 * Re-checks presence and signing so a rejoin or an unfinished book during the wait leaves it open.
	 */
	async endRenSessionAfterNotaryLeft(appointmentId: string, now = new Date()): Promise<void> {
		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row) return

		const [room] = await db
			.select({ endedAt: sessionRooms.endedAt })
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, appointmentId))
			.limit(1)
		const spans = await db
			.select({
				participantUserId: livekitParticipantSessions.participantUserId,
				participantRole: livekitParticipantSessions.participantRole,
				open: livekitParticipantSessions.open,
				leftAt: livekitParticipantSessions.leftAt,
			})
			.from(livekitParticipantSessions)
			.where(eq(livekitParticipantSessions.appointmentId, appointmentId))

		if (
			!isRenNotarizedEnpLeftEligible(
				{
					sessionMode: row.sessionMode,
					status: row.status,
					enbSigningStatus: row.enbSigningStatus,
					roomEndedAt: room?.endedAt ?? null,
					enpUserId: row.enpUserId,
					spans,
				},
				now
			)
		) {
			return
		}

		try {
			await this.meetingEnbSigning.assertReadyToEndSession(appointmentId)
		} catch (error) {
			this.log.debug(
				`REN auto-end deferred for ${appointmentId}: ${error instanceof Error ? error.message : String(error)}`
			)
			return
		}

		const systemCtx: QlegalSessionContext = {
			userId: row.enpUserId,
			sessionId: "system:ren-notarized-enp-left",
			role: "enp",
			subOrgIds: [],
			complianceAuditAccess: false,
			activeContext: "personal" as const,
			activeSubOrgId: null,
			availableContexts: { personal: true, firm: null },
		}
		await this.updateStatus(systemCtx, appointmentId, "ended")
		this.log.log(JSON.stringify({ event: "ren_session_ended_after_enp_left", appointmentId }))
	}

	/**
	 * Cancel an in-session meeting when the ENP confirms a client no-show after the grace window.
	 * Deducts the fixed no-show fee from any held meeting payment and credits the remainder.
	 * Only the ENP cancel action calls this; a missing client does not cancel the meeting on its own.
	 */
	async applyClientNoShowIfEligible(
		appointmentId: string
	): Promise<{ status: "applied" } | { status: "skipped"; reason: string }> {
		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row || row.status !== "in_session") {
			return { status: "skipped", reason: "Appointment is not in an active meeting." }
		}
		/** Hybrid: the client may appear in person, so a client no-show (and its fee) never applies. */
		const hybridBlockedReason = clientNoShowCancelBlockedReason({
			sessionMode: row.sessionMode,
			uploaderRequesterOnly: await appointmentUploaderIsRequesterOnly(appointmentId),
		})
		if (hybridBlockedReason) {
			return { status: "skipped", reason: hybridBlockedReason }
		}
		if (
			notarizationCompleteBlocksCancel({
				appointmentPurpose: row.appointmentPurpose,
				enbSigningStatus: row.enbSigningStatus,
			})
		) {
			return { status: "skipped", reason: NOTARIZATION_COMPLETE_CANCEL_BLOCKED_REASON }
		}

		const [room] = await db
			.select()
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, appointmentId))
			.limit(1)
		if (!room || room.endedAt) {
			return { status: "skipped", reason: "The meeting room is not active." }
		}

		const graceMs = env.CLIENT_NO_SHOW_GRACE_MINUTES * 60_000
		if (room.startedAt.getTime() > Date.now() - graceMs) {
			return {
				status: "skipped",
				reason: `Wait at least ${env.CLIENT_NO_SHOW_GRACE_MINUTES} minute(s) after starting before cancelling as a client no-show.`,
			}
		}

		const [clientJoin] = await db
			.select({ id: livekitParticipantSessions.id })
			.from(livekitParticipantSessions)
			.where(
				and(
					eq(livekitParticipantSessions.appointmentId, appointmentId),
					or(
						eq(livekitParticipantSessions.participantRole, "client"),
						eq(livekitParticipantSessions.participantUserId, row.clientUserId)
					)
				)
			)
			.limit(1)
		if (clientJoin) {
			return {
				status: "skipped",
				reason: "The client already joined this meeting, so a no-show cancel is not available.",
			}
		}

		const succeeded = await this.findSucceededMeetingPaymentIntent(appointmentId)
		const reason = CLIENT_NO_SHOW_CANCEL_REASON
		const systemCtx: QlegalSessionContext = {
			userId: row.enpUserId,
			sessionId: "system:client-no-show",
			role: "enp",
			subOrgIds: [],
			complianceAuditAccess: false,
			activeContext: "personal" as const,
			activeSubOrgId: null,
			availableContexts: { personal: true, firm: null },
		}

		/** Held e-Snapped payment stays with the ENP; no client credit or ₱50 fee. */
		await this.finalizeCancellation(systemCtx, row, reason, "enp", {
			reasonCode: "client_unresponsive",
		})

		this.log.log(
			JSON.stringify({
				event: "client_no_show_applied",
				appointmentId,
				hadHeldPayment: Boolean(succeeded),
				graceMinutes: env.CLIENT_NO_SHOW_GRACE_MINUTES,
			})
		)
		return { status: "applied" }
	}

	/**
	 * Client confirms ENP no-show after the grace window (no silent auto-cancel).
	 * Held payment stays with the ENP; no client cancellation fee.
	 */
	async applyEnpNoShow(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<Appointment> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		if (ctx.userId !== row.clientUserId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the assigned client can cancel this appointment as a notary no-show",
			})
		}

		const result = await this.applyEnpNoShowIfEligible(appointmentId)
		if (result.status === "skipped") {
			throw new ORPCError("BAD_REQUEST", { message: result.reason })
		}

		const [updated] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!updated) {
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		}
		return (await this.shapeMany([updated]))[0]!
	}

	/**
	 * Cancel an in-session meeting when the client confirms an ENP no-show after the grace window.
	 * Held payment stays with the ENP; no client cancellation fee.
	 * Only the client cancel action calls this; a missing notary does not cancel the meeting on its own.
	 */
	async applyEnpNoShowIfEligible(
		appointmentId: string
	): Promise<{ status: "applied" } | { status: "skipped"; reason: string }> {
		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row || row.status !== "in_session") {
			return { status: "skipped", reason: "Appointment is not in an active meeting." }
		}

		const [room] = await db
			.select()
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, appointmentId))
			.limit(1)
		if (!room || room.endedAt) {
			return { status: "skipped", reason: "The meeting room is not active." }
		}

		const graceMs = env.ENP_NO_SHOW_GRACE_MINUTES * 60_000
		if (room.startedAt.getTime() > Date.now() - graceMs) {
			return {
				status: "skipped",
				reason: `Wait at least ${env.ENP_NO_SHOW_GRACE_MINUTES} minute(s) after starting before cancelling as a notary no-show.`,
			}
		}

		const [enpJoin] = await db
			.select({ id: livekitParticipantSessions.id })
			.from(livekitParticipantSessions)
			.where(
				and(
					eq(livekitParticipantSessions.appointmentId, appointmentId),
					or(
						eq(livekitParticipantSessions.participantRole, "enp"),
						eq(livekitParticipantSessions.participantUserId, row.enpUserId)
					)
				)
			)
			.limit(1)
		if (enpJoin) {
			return {
				status: "skipped",
				reason: "The notary already joined this meeting, so a no-show cancel is not available.",
			}
		}

		const reason = ENP_NO_SHOW_CANCEL_REASON
		const systemCtx: QlegalSessionContext = {
			userId: row.clientUserId,
			sessionId: "system:enp-no-show",
			role: "client",
			subOrgIds: [],
			complianceAuditAccess: false,
			activeContext: "personal" as const,
			activeSubOrgId: null,
			availableContexts: { personal: true, firm: null },
		}

		await this.finalizeCancellation(systemCtx, row, reason, "client", {
			reasonCode: "enp_unresponsive",
		})

		this.log.log(
			JSON.stringify({
				event: "enp_no_show_applied",
				appointmentId,
				graceMinutes: env.ENP_NO_SHOW_GRACE_MINUTES,
			})
		)
		return { status: "applied" }
	}

	async computeMeetingSessionFeeTotal(appointmentId: string): Promise<number> {
		return resolveMeetingSessionFeeTotal(appointmentId)
	}

	/**
	 * Qredits billed to the client as the Platform fee. RON-238: a Certified True Copy has none —
	 * the principal pays only the ENP's fee, and the ENP's wallet is charged 1 Qredit instead.
	 */
	private async resolveMeetingQreditsConsumed(appointmentId: string): Promise<number> {
		const [[row], uploadLimitMb, ctc] = await Promise.all([
			db
				.select({
					expectedSessionSignerCount: appointments.expectedSessionSignerCount,
					sessionSignerRoles: appointments.sessionSignerRoles,
					sessionMode: appointments.sessionMode,
					appointmentPurpose: appointments.appointmentPurpose,
					clientRecordingRequested: appointments.clientRecordingRequested,
					enpRecordingRequested: appointments.enpRecordingRequested,
					enpUserId: appointments.enpUserId,
					durationMinutes: appointments.durationMinutes,
				})
				.from(appointments)
				.where(eq(appointments.id, appointmentId))
				.limit(1),
			resolveUploadLimitMbForAppointment(appointmentId),
			findCtcReviewForQuoteAppointment(appointmentId),
		])
		if (!row) return 0
		return estimateQuoteAppointmentQreditsConsumed({
			expectedSessionSignerCount: row.expectedSessionSignerCount,
			sessionSignerRoles: row.sessionSignerRoles,
			sessionMode: row.sessionMode,
			appointmentPurpose: row.appointmentPurpose,
			durationMinutes: row.durationMinutes,
			clientRecordingRequested: row.clientRecordingRequested,
			enpRecordingRequested: row.enpRecordingRequested,
			enpUserId: row.enpUserId,
			uploadLimitMb,
			isCtc: Boolean(ctc),
		})
	}

	private async resolveExtensionPolicyForAppointment(
		appointmentId: string
	): Promise<MeetingTimeExtensionPolicy> {
		const [row] = await db
			.select({
				appointmentPurpose: appointments.appointmentPurpose,
				durationMinutes: appointments.durationMinutes,
				clientUserId: appointments.clientUserId,
				clientIsInPhilippines: appointments.clientIsInPhilippines,
				qreditTimeMultiplier: appointments.qreditTimeMultiplier,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		const sessionFeePhp = await this.computeMeetingSessionFeeTotal(appointmentId)
		const isConsultation = (row?.appointmentPurpose ?? "notarization") === "consultation"
		const isInPhilippines =
			isConsultation && row
				? typeof row.clientIsInPhilippines === "boolean"
					? row.clientIsInPhilippines
					: row.clientUserId
						? await resolveClientIsInPhilippinesFromUploadAudit(row.clientUserId)
						: null
				: null
		const timeMultiplier =
			typeof row?.qreditTimeMultiplier === "number" &&
			Number.isFinite(row.qreditTimeMultiplier) &&
			row.qreditTimeMultiplier > 0
				? row.qreditTimeMultiplier
				: null
		return resolveMeetingTimeExtensionPolicy({
			appointmentPurpose: row?.appointmentPurpose,
			durationMinutes: row?.durationMinutes,
			sessionFeePhp,
			isInPhilippines,
			timeMultiplier,
		})
	}

	/**
	 * AltPayNet MDR belongs on TLPE/e-invoice checkouts only.
	 * PayMongo quotes charge the quoted total (no AltPayNet facility fee) — otherwise
	 * amountDue (₱103) ≠ intent amount (₱100) and checkoutUrl is wiped as stale.
	 */
	private shouldIncludeMeetingProcessingFee(
		row: Pick<typeof appointments.$inferSelect, "quotePaymentChannel">,
		intent: typeof paymentIntents.$inferSelect | null | undefined
	): boolean {
		if (isExternalPaymentIntent(intent ?? null)) return false
		if (intent?.provider === "paymongo") return false
		if (row.quotePaymentChannel === "paymongo") return false
		return true
	}

	private async resolveMeetingPaymentFees(
		appointmentId: string,
		paymentBrandLabel?: string | null,
		bookingPaymentMethod?: MeetingBookingPaymentMethod,
		feeMode: "card" | "tokens" = "card",
		includeProcessingFee = true
	): Promise<{
		notarialFeePhp: number
		breakdown: MeetingFeeBreakdown
	}> {
		const [notarialFeePhp, qreditsConsumed, vatApplicable, extensionBlocks, policy] =
			await Promise.all([
				this.computeMeetingSessionFeeTotal(appointmentId),
				this.resolveMeetingQreditsConsumed(appointmentId),
				resolveAppointmentQuoteVatApplied(appointmentId),
				this.renTimeBlocksCharged(appointmentId),
				this.resolveExtensionPolicyForAppointment(appointmentId),
			])
		const withExtension = (breakdown: MeetingFeeBreakdown) =>
			applyRenMeetingExtensionFee(breakdown, extensionBlocks, policy.extensionPhp, policy.tokens)
		if (bookingPaymentMethod === "cash") {
			return {
				notarialFeePhp,
				breakdown: withExtension(
					computeCashMeetingPaymentBreakdown(notarialFeePhp, qreditsConsumed)
				),
			}
		}
		if (feeMode === "tokens") {
			return {
				notarialFeePhp,
				breakdown: withExtension(
					computeTokensMeetingPaymentBreakdown(notarialFeePhp, qreditsConsumed, vatApplicable)
				),
			}
		}
		const breakdown = computeMeetingPaymentBreakdown(notarialFeePhp, {
			paymentBrandLabel,
			qreditsConsumed,
			vatApplicable,
			includeProcessingFee,
		})
		return { notarialFeePhp, breakdown: withExtension(breakdown) }
	}

	private async renExtensionBillState(appointmentId: string): Promise<{
		chargedBlocks: number
		pending: boolean
	}> {
		const [room] = await db
			.select({
				timeBlocksCharged: sessionRooms.timeBlocksCharged,
				extensionRequestedAt: sessionRooms.extensionRequestedAt,
			})
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, appointmentId))
			.limit(1)
		return {
			chargedBlocks: Math.max(0, room?.timeBlocksCharged ?? 0),
			pending: Boolean(room?.extensionRequestedAt),
		}
	}

	/** Paid extra blocks, plus one when the ENP is waiting on the ₱50. */
	private async renTimeBlocksCharged(appointmentId: string): Promise<number> {
		const state = await this.renExtensionBillState(appointmentId)
		return state.chargedBlocks + (state.pending ? 1 : 0)
	}

	/** Succeeded online session payments, summed so a later ₱50 top-up counts with the quote. */
	private async sumSucceededMeetingSessionPhp(appointmentId: string): Promise<number> {
		const rows = await db
			.select({ amount: paymentIntents.amount })
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.purpose, "meeting_session"),
					eq(paymentIntents.status, "succeeded")
				)
			)
		return rows.reduce((sum, row) => sum + Math.max(0, Math.floor(Number(row.amount) || 0)), 0)
	}

	/** Same ledger/payment timing as the Docs gate (`assertRenTimeExtensionPaid`). */
	private async renExtensionFeeOwedPhp(
		appointmentId: string,
		fallbackPhpPerBlock: number
	): Promise<number> {
		const [extensions, payments] = await Promise.all([
			db
				.select({
					createdAt: clientTokenLedger.createdAt,
					metadata: clientTokenLedger.metadata,
				})
				.from(clientTokenLedger)
				.where(
					and(
						eq(clientTokenLedger.appointmentId, appointmentId),
						eq(clientTokenLedger.entryType, "session_time")
					)
				),
			db
				.select({
					amount: paymentIntents.amount,
					createdAt: paymentIntents.createdAt,
				})
				.from(paymentIntents)
				.where(
					and(
						eq(paymentIntents.appointmentId, appointmentId),
						eq(paymentIntents.purpose, "meeting_session"),
						eq(paymentIntents.status, "succeeded")
					)
				),
		])
		return renExtensionAmountStillOwedPhp({
			extensions: extensions.map(row => ({
				atMs: row.createdAt.getTime(),
				php: extensionPhpFromSessionTimeLedgerMetadata(row.metadata, fallbackPhpPerBlock),
			})),
			payments: payments.map(row => ({
				atMs: row.createdAt.getTime(),
				php: Math.max(0, Math.floor(Number(row.amount) || 0)),
			})),
		})
	}

	private async extensionSettlementOpts(
		appointmentId: string,
		bookingPaymentMethod?: MeetingBookingPaymentMethod
	): Promise<{
		extensionBlocks: number
		collectedOnlinePhp: number
		extensionPaymentPending: boolean
		extensionFeeOwedPhp: number
		extensionRequestPending: boolean
		chargedBlocks: number
		extensionPhpPerBlock: number
		extensionBlockMinutes: number
		extensionTokensPerBlock: number
		extensionCashRejected: boolean
	}> {
		const policy = await this.resolveExtensionPolicyForAppointment(appointmentId)
		const [state, collectedOnlinePhp, ledgerOwedPhp, extensionCashRejected] = await Promise.all([
			this.renExtensionBillState(appointmentId),
			this.sumSucceededMeetingSessionPhp(appointmentId),
			this.renExtensionFeeOwedPhp(appointmentId, policy.extensionPhp),
			this.quoteExternalPayment.hasRejectedCashExtensionAwaitingNewMethod(appointmentId),
		])
		/** Cash/billed bookings settle the extension with the notary in person — Docs does not gate on it. */
		const settlesOutside = bookingSettlesOutsidePlatform(bookingPaymentMethod)
		/** Request open before grant still needs the fee even though the ledger entry is not written yet. */
		const extensionFeeOwedPhp = settlesOutside
			? 0
			: Math.max(ledgerOwedPhp, state.pending ? policy.extensionPhp : 0)
		return {
			extensionBlocks: state.chargedBlocks + (state.pending ? 1 : 0),
			collectedOnlinePhp,
			extensionRequestPending: state.pending,
			extensionPaymentPending: settlesOutside
				? state.pending
				: state.pending || extensionFeeOwedPhp > 0,
			extensionFeeOwedPhp,
			chargedBlocks: state.chargedBlocks,
			extensionPhpPerBlock: policy.extensionPhp,
			extensionBlockMinutes: policy.blockMinutes,
			extensionTokensPerBlock: policy.tokens,
			extensionCashRejected,
		}
	}

	private async listSessionPaymentReceiptLines(appointmentId: string) {
		const rows = await db
			.select({
				id: paymentIntents.id,
				amount: paymentIntents.amount,
				paidAt: paymentIntents.paidAt,
				updatedAt: paymentIntents.updatedAt,
				provider: paymentIntents.provider,
				metadata: paymentIntents.metadata,
			})
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.purpose, "meeting_session"),
					eq(paymentIntents.status, "succeeded")
				)
			)
			.orderBy(asc(paymentIntents.paidAt))
		return rows.map(row => {
			const external = externalIntentMetadata(row)
			const brand = this.meetingPaymentMetadata({
				metadata: row.metadata,
			} as typeof paymentIntents.$inferSelect).paymentBrandLabel
			const paidAt = row.paidAt ?? row.updatedAt
			return {
				intentId: row.id,
				amountPhp: Math.max(0, Math.floor(Number(row.amount) || 0)),
				paidAt: paidAt ? paidAt.toISOString() : null,
				paymentOption:
					externalPaymentBrandLabel({ provider: row.provider, metadata: row.metadata }) ?? brand,
				referenceNo: external?.referenceNo ?? null,
				provider: row.provider,
				hasProof: Boolean(external?.proofFileObjectId),
				renMeetingExtension: isRenMeetingExtensionPayment(row.metadata),
			}
		})
	}

	/**
	 * An extra 30-minute block is a new, unpaid ₱50. Until the client opens its own
	 * checkout, do not surface the paid base session intent (its proof, reference, or
	 * channel) as if it covered the extension.
	 */
	private withoutBaseCheckoutForExtension(status: MeetingPaymentStatus): MeetingPaymentStatus {
		return {
			...status,
			paymentIntentId: null,
			paymentProvider: undefined,
			externalPayment: null,
		}
	}

	private async findSucceededMeetingPaymentIntent(appointmentId: string) {
		const [row] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.purpose, "meeting_session"),
					eq(paymentIntents.status, "succeeded")
				)
			)
			.orderBy(desc(paymentIntents.paidAt))
			.limit(1)
		return row ?? null
	}

	private async findActiveMeetingPaymentIntent(appointmentId: string) {
		const [row] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.purpose, "meeting_session"),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)
			.orderBy(desc(paymentIntents.createdAt))
			.limit(1)
		return row ?? null
	}

	private meetingPaymentMetadata(row: typeof paymentIntents.$inferSelect): {
		qrCode: string | null
		checkoutUrl: string | null
		paymentBrandLabel: string | null
		visaSrcCheckout: ReturnType<VisaSrcService["createCheckoutBootstrap"]> | null
	} {
		const meta = row.metadata
		if (!meta || typeof meta !== "object")
			return { qrCode: null, checkoutUrl: null, paymentBrandLabel: null, visaSrcCheckout: null }
		const m = meta as Record<string, unknown>
		const qrCode = typeof m.qrCode === "string" ? m.qrCode : null
		const checkoutUrl = typeof m.checkoutUrl === "string" ? m.checkoutUrl : null
		const paymentBrandLabel = typeof m.paymentBrandLabel === "string" ? m.paymentBrandLabel : null
		const bootstrap = m.visaSrcBootstrap
		const visaSrcCheckout =
			bootstrap && typeof bootstrap === "object"
				? (bootstrap as ReturnType<VisaSrcService["createCheckoutBootstrap"]>)
				: null
		return { qrCode, checkoutUrl, paymentBrandLabel, visaSrcCheckout }
	}

	private intentPaymentProvider(
		intent: typeof paymentIntents.$inferSelect | null
	): MeetingPaymentProviderName | "esnapped" | "paymongo" | "external" | "cash" {
		if (
			intent?.provider === "hitpay" ||
			intent?.provider === "tlpe" ||
			intent?.provider === "visa_src" ||
			intent?.provider === "esnapped" ||
			intent?.provider === "paymongo" ||
			intent?.provider === "external" ||
			intent?.provider === "cash"
		) {
			return intent.provider
		}
		return getMeetingPaymentProvider()
	}

	private normalizeMeetingPaymentIntentStatus(
		status: string | null | undefined
	): MeetingPaymentStatus["status"] {
		if (!status) return null
		const allowed: MeetingPaymentStatus["status"][] = [
			"pending",
			"processing",
			"succeeded",
			"failed",
			"refunded",
			"cancelled",
		]
		if (allowed.includes(status as MeetingPaymentStatus["status"])) {
			return status as MeetingPaymentStatus["status"]
		}
		this.log.warn(`Unknown payment_intents.status "${status}" for meeting payment response`)
		return null
	}

	private meetingPaymentShapeContext(
		row: Pick<typeof appointments.$inferSelect, "bookingPaymentMethod" | "status">,
		tokenCreditAppliedPhp = 0,
		tokenCreditAppliedTokens = 0
	) {
		return {
			bookingPaymentMethod: row.bookingPaymentMethod ?? null,
			appointmentStatus: row.status,
			tokenCreditAppliedPhp,
			tokenCreditAppliedTokens,
		}
	}

	private shapeMeetingPaymentStatus(
		appointmentId: string,
		breakdown: MeetingFeeBreakdown,
		intent: typeof paymentIntents.$inferSelect | null,
		opts?: {
			bookingPaymentMethod?: MeetingBookingPaymentMethod
			appointmentStatus?: (typeof appointments.$inferSelect)["status"]
			tokenCreditAppliedPhp?: number
			tokenCreditAppliedTokens?: number
			reusableTokenCreditPhp?: number | null
			reusableTokenCreditTokens?: number | null
			/** Extra meeting-time blocks already accepted by the ENP (or pending payment). */
			extensionBlocks?: number
			/** Client PHP per extension block (REN ₱50 or consultation quote fee). */
			extensionPhpPerBlock?: number
			/** Sum of succeeded meeting_session payments, in PHP. */
			collectedOnlinePhp?: number
		}
	): MeetingPaymentStatus {
		const isCashSettlement = opts?.bookingPaymentMethod === "cash"
		const extensionBlocks = Math.max(0, Math.floor(opts?.extensionBlocks ?? 0))
		const totalFeePhp = breakdown.totalPhp
		const tokenCreditAppliedPhp = Math.max(0, Math.floor(opts?.tokenCreditAppliedPhp ?? 0))
		const tokenCreditAppliedTokens = Math.max(0, Number(opts?.tokenCreditAppliedTokens ?? 0))
		const chargeAfterCredit = expectedMeetingChargePhp(totalFeePhp, tokenCreditAppliedPhp)
		let amountDuePhp = meetingOnPlatformAmountDuePhp({
			bookingPaymentMethod: opts?.bookingPaymentMethod,
			chargePhp: chargeAfterCredit,
		})
		const required = breakdown.notarialFeePhp > 0
		const cashReceiptReady = isCashSettlement && opts?.appointmentStatus === "ended" && required
		/** Billed retainers have no succeeded intent — still treat as paid. */
		const paid = meetingBaseFeeSettledAsPaid({
			bookingPaymentMethod: opts?.bookingPaymentMethod,
			appointmentStatus: opts?.appointmentStatus,
			required,
			amountDuePhp,
			tokenCreditAppliedPhp,
			intentSucceeded: intent?.status === "succeeded",
		})
		const extensionPhpPerBlock = Math.max(0, Math.floor(opts?.extensionPhpPerBlock ?? 0))
		const extensionClientPhp = extensionBlocks * extensionPhpPerBlock
		// Extra blocks stay on the fee breakdown for audit. The client pays that
		// fee outside the meeting, so it must not reopen checkout or mark the session unpaid.
		if (extensionClientPhp > 0) {
			amountDuePhp = Math.max(0, amountDuePhp - extensionClientPhp)
		}
		const meta = intent
			? this.meetingPaymentMetadata(intent)
			: { qrCode: null, checkoutUrl: null, paymentBrandLabel: null, visaSrcCheckout: null }
		const intentAmountPhp =
			intent && typeof intent.amount === "number" ? Math.floor(intent.amount) : null
		const qrStaleFinal = isMeetingCheckoutAmountStale({
			paid,
			intentAmountPhp,
			expectedChargePhp: amountDuePhp,
			intentStatus: intent?.status,
		})
		const paymentProvider = this.intentPaymentProvider(intent)
		const status = cashReceiptReady
			? "succeeded"
			: this.normalizeMeetingPaymentIntentStatus(intent?.status)
		// A quote that already succeeded must not be reused as the unpaid ₱50 checkout.
		const hideSettledCheckout = !paid && intent?.status === "succeeded"

		return {
			appointmentId,
			required,
			totalFeePhp,
			breakdown,
			paid,
			paymentIntentId: hideSettledCheckout ? null : (intent?.id ?? null),
			status: hideSettledCheckout ? null : status,
			qrCode: paid || qrStaleFinal || hideSettledCheckout ? null : meta.qrCode,
			checkoutUrl: paid || qrStaleFinal || hideSettledCheckout ? null : meta.checkoutUrl,
			qrStale: qrStaleFinal,
			paymentProvider: hideSettledCheckout ? undefined : paymentProvider,
			einvoice: esnappedInvoiceSummary(intent),
			externalPayment: hideSettledCheckout ? null : externalQuotePaymentSummary(intent),
			einvoiceEnabled: this.quoteEinvoice.isEnabled() || undefined,
			sandboxTestMode: undefined,
			tlpeTestMode: paymentProvider === "tlpe" ? this.tlpe.isDevSimulateEnabled() : undefined,
			selectedPaymentBrand: isCashSettlement
				? "Cash"
				: (externalPaymentBrandLabel(intent) ?? meta.paymentBrandLabel),
			visaSrcCheckout: paymentProvider === "visa_src" && !paid ? meta.visaSrcCheckout : null,
			...settlementFieldsForApi(intent),
			paidWithTokenCreditPhp: intentPaidWithSavedPaymentCreditPhp(intent, appointmentId),
			reusableTokenCreditPhp: null,
			reusableTokenCreditTokens: null,
			tokenCreditAppliedPhp: tokenCreditAppliedPhp > 0 ? tokenCreditAppliedPhp : null,
			tokenCreditAppliedTokens: tokenCreditAppliedTokens > 0 ? tokenCreditAppliedTokens : null,
			amountDuePhp,
			tokensRequired: amountDuePhp > 0 ? Math.ceil(amountDuePhp / TOKEN_PHP_PER_TOKEN) : 0,
			tokensAvailable: undefined,
			bookingPaymentMethod: opts?.bookingPaymentMethod ?? null,
		}
	}

	private emitMeetingPaymentUpdated(
		appointmentId: string,
		clientUserId: string,
		enpUserId: string
	) {
		const payloadEvent = { appointmentId, status: "succeeded" as const }
		this.events.emitToUser(clientUserId, "appointments:payment-updated", payloadEvent)
		if (enpUserId !== clientUserId) {
			this.events.emitToUser(enpUserId, "appointments:payment-updated", payloadEvent)
		}
		this.notifySecretaryUsersForEnp(enpUserId, "appointments:payment-updated", payloadEvent)
	}

	private emitMeetingPaymentRefresh(
		appointmentId: string,
		clientUserId: string,
		enpUserId: string,
		status: "refresh" | "extension_cash_rejected" = "refresh"
	) {
		const payloadEvent = { appointmentId, status }
		this.events.emitToUser(clientUserId, "appointments:payment-updated", payloadEvent)
		if (enpUserId !== clientUserId) {
			this.events.emitToUser(enpUserId, "appointments:payment-updated", payloadEvent)
		}
		this.notifySecretaryUsersForEnp(enpUserId, "appointments:payment-updated", payloadEvent)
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

	/**
	 * Notify invited principals/witnesses joined via guest invite (not the booking client/ENP).
	 * Without this, guests stay in the LiveKit UI after the ENP ends or cancels the session.
	 */
	private async notifySessionGuestUsers(
		appointmentId: string,
		event: string,
		payload: unknown,
		alreadyNotifiedUserIds: string[]
	): Promise<void> {
		try {
			const [room] = await db
				.select({ id: sessionRooms.id })
				.from(sessionRooms)
				.where(eq(sessionRooms.appointmentId, appointmentId))
				.limit(1)
			if (!room) return

			const [guests, invites] = await Promise.all([
				db
					.select({ userId: sessionRoomGuests.userId })
					.from(sessionRoomGuests)
					.where(eq(sessionRoomGuests.sessionRoomId, room.id)),
				db
					.select({ userId: sessionRoomGuestInvites.inviteeUserId })
					.from(sessionRoomGuestInvites)
					.where(eq(sessionRoomGuestInvites.sessionRoomId, room.id)),
			])

			const skip = new Set(alreadyNotifiedUserIds.filter(Boolean))
			const recipientIds = new Set<string>()
			for (const row of guests) {
				if (row.userId) recipientIds.add(row.userId)
			}
			for (const row of invites) {
				if (row.userId) recipientIds.add(row.userId)
			}
			for (const userId of recipientIds) {
				if (skip.has(userId)) continue
				this.events.emitToUser(userId, event, payload)
			}
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error)
			this.log.warn(`Could not notify session guests for appointment ${appointmentId}: ${message}`)
		}
	}

	/**
	 * After a meeting_session intent is paid, confirm the quote appointment and approve
	 * linked document-review staging. Safe to call repeatedly (no-ops when already done).
	 */
	private async healOnlineBookingPaymentSideEffects(
		appointmentId: string,
		clientUserId: string,
		_enpUserId: string
	): Promise<void> {
		await tryConfirmAppointmentAfterOnlineBookingPayment(
			appointmentId,
			(clientId, enpId) => {
				const payload = { appointmentId, status: "confirmed" as const }
				this.events.emitToUser(clientId, "appointments:updated", payload)
				if (enpId !== clientId) {
					this.events.emitToUser(enpId, "appointments:updated", payload)
				}
				this.notifySecretaryUsersForEnp(enpId, "appointments:updated", payload)
			},
			confirmedAppointmentId => this.enqueueIndependentEnpCalendarSync(confirmedAppointmentId)
		)
		await tryFinalizeDocumentReviewAfterQuotePayment(
			appointmentId,
			(clientId, enpId, payload) => {
				this.events.emitToUser(clientId, "document-review:updated", payload)
				if (enpId && enpId !== clientId) {
					this.events.emitToUser(enpId, "document-review:updated", payload)
				}
			},
			{
				bootstrapQuicksignMeetings: args =>
					this.documentReviewRequests.bootstrapQuicksignAfterQuoteFinalize(args),
			}
		)
		await this.documentReviewRequests.finalizeInPersonQuoteAfterOnlinePayment(appointmentId)
		this.enqueueQuotePaidQreditCharge(appointmentId)
	}

	private async markMeetingPaymentIntentSucceeded(
		intent: typeof paymentIntents.$inferSelect,
		clientUserId: string,
		enpUserId: string,
		gatewayExternalId?: string
	): Promise<typeof paymentIntents.$inferSelect> {
		const appointmentId = intent.appointmentId
		if (!appointmentId) return intent

		if (intent.status === "succeeded") {
			await this.healOnlineBookingPaymentSideEffects(appointmentId, clientUserId, enpUserId)
			await this.maybeGrantRenMeetingExtension(intent, clientUserId, enpUserId)
			// Delivery may have been deferred at notarization until session fees settled.
			await this.scheduleNotarizedPdfDeliveryForMeeting(appointmentId, enpUserId)
			return intent
		}

		const capture = buildPaymentCaptureUpdate({ provider: intent.provider })
		const shouldStoreExternalId =
			Boolean(gatewayExternalId?.trim()) && (!intent.externalId || intent.externalId === intent.id)
		const [updated] = await db
			.update(paymentIntents)
			.set({
				...capture,
				...(shouldStoreExternalId && gatewayExternalId ? { externalId: gatewayExternalId } : {}),
			})
			.where(eq(paymentIntents.id, intent.id))
			.returning()

		const finalRow = updated ?? intent
		this.emitMeetingPaymentUpdated(appointmentId, clientUserId, enpUserId)
		await this.healOnlineBookingPaymentSideEffects(appointmentId, clientUserId, enpUserId)
		await this.maybeGrantRenMeetingExtension(finalRow, clientUserId, enpUserId)
		// Clients were Docs-locked until this payment; email the sealed PDF now that View unlocks.
		await this.scheduleNotarizedPdfDeliveryForMeeting(appointmentId, enpUserId)
		return finalRow
	}

	/** Start the next 30 minutes when the intent that covered the ₱50 has succeeded. */
	private async maybeGrantRenMeetingExtension(
		intent: typeof paymentIntents.$inferSelect,
		clientUserId: string,
		enpUserId: string
	): Promise<void> {
		const appointmentId = intent.appointmentId
		if (!appointmentId || intent.status !== "succeeded") return
		if (!isRenMeetingExtensionPayment(intent.metadata)) return
		const granted = await this.tokens.grantPendingRenMeetingExtension(appointmentId)
		if (!granted) return
		const notice = confirmedExtensionAnnouncement({
			blocksJustCharged: granted.blocksJustCharged,
			payer: granted.payer,
			addedMinutes: granted.addedMinutes,
			clientFeePhp: granted.clientFeePhp,
		})
		if (!notice.emit) return
		const payload = {
			sessionRoomId: granted.sessionRoomId,
			appointmentId,
			meetingEndsAt: granted.meetingEndsAt,
			timeBlocksCharged: granted.blocksChargedTotal,
			blocksJustCharged: granted.blocksJustCharged,
			tokensCharged: granted.tokensCharged,
			nextBlockWillChargeTokens: granted.tokensCharged,
			message: notice.message,
			payer: notice.payer,
			addedMinutes: notice.addedMinutes,
			clientFeePhp: notice.clientFeePhp,
			availableTokens: granted.availableTokens,
			tokenDebt: granted.tokenDebt,
		}
		const guests = await db
			.select({ userId: sessionRoomGuests.userId })
			.from(sessionRoomGuests)
			.where(eq(sessionRoomGuests.sessionRoomId, granted.sessionRoomId))
		const guestPayload = guestMeetingTimeBlockPayload(payload)
		const partyIds = new Set([clientUserId, enpUserId])
		for (const userId of meetingTimeRecipientIds(
			clientUserId,
			enpUserId,
			guests.map(guest => guest.userId)
		)) {
			this.events.emitToUser(
				userId,
				"session:meeting-time-block",
				partyIds.has(userId) ? payload : guestPayload
			)
		}
	}

	/**
	 * Poll remote provider when webhooks may not reach localhost.
	 */
	private async trySyncMeetingPaymentFromRemote(
		intent: typeof paymentIntents.$inferSelect,
		apt: { clientUserId: string; enpUserId: string },
		opts?: { force?: boolean; transactionIdHint?: string | null }
	): Promise<typeof paymentIntents.$inferSelect | null> {
		if (intent.purpose !== "meeting_session") return null
		if (intent.status !== "pending" && intent.status !== "processing") return null

		if (intent.provider === "tlpe") {
			return this.trySyncMeetingPaymentFromTlpe(intent, apt, opts)
		}
		if (intent.provider === "esnapped") {
			const polled = await this.quoteEinvoice.pollIntent(intent)
			if (!polled?.paid) return polled?.intent ?? null
			return this.markMeetingPaymentIntentSucceeded(polled.intent, apt.clientUserId, apt.enpUserId)
		}
		if (intent.provider === "paymongo") {
			return this.trySyncMeetingPaymentFromPaymongo(intent, apt)
		}
		return null
	}

	/**
	 * Rollback when PayMongo webhooks are delayed/missed: retrieve the Hosted Checkout
	 * session and settle if already paid (Check payment status / return poll).
	 */
	private async trySyncMeetingPaymentFromPaymongo(
		intent: typeof paymentIntents.$inferSelect,
		apt: { clientUserId: string; enpUserId: string }
	): Promise<typeof paymentIntents.$inferSelect | null> {
		if (!this.quotePaymongo.isEnabled()) return null

		const meta =
			intent.metadata && typeof intent.metadata === "object"
				? (intent.metadata as Record<string, unknown>)
				: {}
		const sessionId =
			(typeof intent.externalId === "string" && intent.externalId.startsWith("cs_")
				? intent.externalId
				: null) ||
			(typeof meta.paymongoCheckoutSessionId === "string" ? meta.paymongoCheckoutSessionId : null)
		if (!sessionId) return null

		let remote: Awaited<ReturnType<QuotePaymongoService["retrievePaidCheckout"]>> = null
		try {
			remote = await this.quotePaymongo.retrievePaidCheckout(
				sessionId,
				typeof meta.paymongoChildAccountId === "string" ? meta.paymongoChildAccountId : null
			)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`PayMongo payment sync failed intent=${intent.id}: ${msg}`)
			return null
		}
		if (!remote?.paid) return null

		const amountPhp =
			typeof remote.amountCentavos === "number"
				? Math.floor(remote.amountCentavos / 100)
				: undefined
		const owned = await verifyGatewayOwnsIntentOrReject({
			intent,
			remote: {
				transactionId: remote.paymentId,
				merchantReferenceId: intent.id,
				amountPhp,
			},
			actorUserId: apt.clientUserId,
			source: "appointments.trySyncMeetingPaymentFromPaymongo",
		})
		if (!owned) return null

		if (remote.paymentId && !String(meta.paymongoPaymentId ?? "").trim()) {
			await db
				.update(paymentIntents)
				.set({
					metadata: {
						...meta,
						paymongoCheckoutSessionId: sessionId,
						paymongoPaymentId: remote.paymentId,
					},
					updatedAt: new Date(),
				})
				.where(eq(paymentIntents.id, intent.id))
		}

		return this.markMeetingPaymentIntentSucceeded(
			intent,
			apt.clientUserId,
			apt.enpUserId,
			remote.paymentId
		)
	}

	/**
	 * Issue (or re-issue after a fee change) the e-Snapped e-invoice for a `quote_sent`
	 * appointment. Provider failures leave a pending intent for the sync cron to retry.
	 */
	async issueQuoteEinvoice(appointmentId: string): Promise<void> {
		// Hybrid review quotes get no payment link until the client confirms the signing setup.
		if (await quoteAppointmentAwaitingHybridConfirmation(appointmentId)) return
		const [channelRow] = await db
			.select({
				quotePaymentChannel: appointments.quotePaymentChannel,
				clientUserId: appointments.clientUserId,
				enpUserId: appointments.enpUserId,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (
			!channelRow?.quotePaymentChannel ||
			channelRow.quotePaymentChannel === "billing_arrangement" ||
			channelRow.quotePaymentChannel === "waived" ||
			channelRow.quotePaymentChannel === "cash"
		) {
			return
		}
		if (channelRow?.quotePaymentChannel === "external") {
			await this.quoteExternalPayment.issueForAppointment(appointmentId)
			this.emitMeetingPaymentRefresh(appointmentId, channelRow.clientUserId, channelRow.enpUserId)
			return
		}
		if (channelRow?.quotePaymentChannel === "paymongo") {
			await this.quoteExternalPayment.supersedeOpen(appointmentId, "Switched to PayMongo")
			await this.quoteEinvoice.supersedeOpen(
				{ appointmentId },
				"Switched to PayMongo payment link"
			)
			try {
				const intent = await this.quotePaymongo.issueForAppointment(appointmentId)
				if (!intent) return
				this.emitMeetingPaymentRefresh(
					appointmentId,
					channelRow.clientUserId,
					channelRow.enpUserId
				)
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.error(`PayMongo quote payment failed for appointment ${appointmentId}: ${msg}`)
			}
			return
		}
		await this.quoteExternalPayment.supersedeOpen(appointmentId, "Switched to AltPayNet e-invoice")
		await this.quotePaymongo.supersedeOpen(appointmentId, "Switched to AltPayNet e-invoice")
		if (!this.quoteEinvoice.isEnabled()) return
		try {
			const intent = await this.quoteEinvoice.issueForAppointment(appointmentId)
			if (!intent) return
			const [apt] = await db
				.select({ clientUserId: appointments.clientUserId, enpUserId: appointments.enpUserId })
				.from(appointments)
				.where(eq(appointments.id, appointmentId))
				.limit(1)
			if (apt) this.emitMeetingPaymentRefresh(appointmentId, apt.clientUserId, apt.enpUserId)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.error(`e-Snapped quote e-invoice failed for appointment ${appointmentId}: ${msg}`)
		}
	}

	/**
	 * Success path for a paid e-Snapped meeting invoice (Billeroo redeem webhook or status
	 * poll). Idempotent; returns null when the intent is not an open esnapped meeting intent.
	 */
	async confirmEsnappedMeetingPayment(
		intentId: string
	): Promise<typeof paymentIntents.$inferSelect | null> {
		const [intent] = await db
			.select()
			.from(paymentIntents)
			.where(eq(paymentIntents.id, intentId))
			.limit(1)
		if (!intent || intent.provider !== "esnapped" || intent.purpose !== "meeting_session") {
			return null
		}
		if (
			intent.status !== "pending" &&
			intent.status !== "processing" &&
			intent.status !== "succeeded"
		) {
			return null
		}
		if (!intent.appointmentId) return null
		const [apt] = await db
			.select({ clientUserId: appointments.clientUserId, enpUserId: appointments.enpUserId })
			.from(appointments)
			.where(eq(appointments.id, intent.appointmentId))
			.limit(1)
		if (!apt) return null
		return this.markMeetingPaymentIntentSucceeded(intent, apt.clientUserId, apt.enpUserId)
	}

	private async trySyncMeetingPaymentFromTlpe(
		intent: typeof paymentIntents.$inferSelect,
		apt: { clientUserId: string; enpUserId: string },
		opts?: { force?: boolean; transactionIdHint?: string | null }
	): Promise<typeof paymentIntents.$inferSelect | null> {
		if (!this.tlpe.isConfigured()) return null

		const remote = await trySyncPaymentIntentFromTlpe({
			intentId: intent.id,
			externalId: intent.externalId,
			metadata: intent.metadata,
			transactionIdHint: opts?.transactionIdHint,
			log: this.log,
			logLabel: "TLPE payment sync failed",
			force: opts?.force,
		})
		if (!remote?.paid) return null

		const owned = await verifyGatewayOwnsIntentOrReject({
			intent,
			remote: {
				transactionId: remote.transactionId,
				merchantReferenceId: remote.merchantReferenceId,
				amountPhp: remote.amountPhp,
			},
			actorUserId: apt.clientUserId,
			source: "appointments.trySyncMeetingPaymentFromTlpe",
		})
		if (!owned) return null

		const gatewayId = remote.transactionId?.trim()
		if (gatewayId && gatewayId !== intent.id && gatewayId !== intent.externalId) {
			const existingMeta =
				intent.metadata && typeof intent.metadata === "object"
					? (intent.metadata as Record<string, unknown>)
					: {}
			await db
				.update(paymentIntents)
				.set({
					externalId: gatewayId,
					metadata: {
						...existingMeta,
						tlpeTransactionId: gatewayId,
						tlpeGatewayTransactionId: gatewayId,
					},
					updatedAt: new Date(),
				})
				.where(eq(paymentIntents.id, intent.id))
		}

		return this.markMeetingPaymentIntentSucceeded(
			intent,
			apt.clientUserId,
			apt.enpUserId,
			remote.transactionId
		)
	}

	/** Sync open booking-quote checkouts before list reads (mirrors ENB access list sync). */
	private async syncPendingOnlineBookingQuotePaymentsForClient(
		clientUserId: string
	): Promise<void> {
		const esnappedOn = this.quoteEinvoice.isEnabled()
		if (!this.tlpe.isConfigured() && !esnappedOn) return

		const rows = await db
			.select({
				id: appointments.id,
				clientUserId: appointments.clientUserId,
				enpUserId: appointments.enpUserId,
			})
			.from(appointments)
			.where(
				and(
					eq(appointments.clientUserId, clientUserId),
					eq(appointments.status, "quote_sent"),
					isNull(appointments.bookingPaymentMethod)
				)
			)

		for (const row of rows) {
			const succeeded = await this.findSucceededMeetingPaymentIntent(row.id)
			if (succeeded) {
				// Intent may have been captured while confirm/finalize was skipped (webhook race).
				await this.healOnlineBookingPaymentSideEffects(row.id, row.clientUserId, row.enpUserId)
				continue
			}
			if (!esnappedOn) continue
			const active = await this.findActiveMeetingPaymentIntent(row.id)
			if (active?.provider === "esnapped") {
				await this.trySyncMeetingPaymentFromRemote(active, row)
			}
		}
	}

	/** Cancel in-flight checkout when session document fees change. */
	private async invalidateMeetingPaymentAfterFeeChange(
		appointmentId: string,
		clientUserId: string,
		enpUserId: string
	): Promise<void> {
		const [apt] = await db
			.select({
				status: appointments.status,
				quotePaymentChannel: appointments.quotePaymentChannel,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (
			apt?.status === "quote_sent" &&
			(this.quoteEinvoice.isEnabled() ||
				this.quotePaymongo.isEnabled() ||
				apt.quotePaymentChannel === "external" ||
				apt.quotePaymentChannel === "paymongo")
		) {
			await this.issueQuoteEinvoice(appointmentId)
			return
		}

		const active = await this.findActiveMeetingPaymentIntent(appointmentId)
		if (!active) return

		const activeBrand = this.meetingPaymentMetadata(active).paymentBrandLabel
		const { breakdown } = await this.resolveMeetingPaymentFees(appointmentId, activeBrand)
		if (Math.floor(active.amount) === breakdown.totalPhp) return

		await this.quoteEinvoice.supersedeOpen({ appointmentId }, "Session fees changed")
		const now = new Date()
		await db
			.update(paymentIntents)
			.set({ status: "cancelled", updatedAt: now })
			.where(
				and(
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.purpose, "meeting_session"),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)

		this.emitMeetingPaymentRefresh(appointmentId, clientUserId, enpUserId)
	}

	private async assertMeetingDocumentFeesEditable(
		row: Pick<typeof appointments.$inferSelect, "id" | "bookingPaymentMethod">
	): Promise<void> {
		if (row.bookingPaymentMethod) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Session charges are already paid and cannot be changed.",
			})
		}

		const succeeded = await this.findSucceededMeetingPaymentIntent(row.id)
		if (succeeded) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Session charges are already paid and cannot be changed.",
			})
		}
	}

	private withMeetingPaymentDevSimulateFlag(
		status: MeetingPaymentStatus,
		row: Pick<typeof appointments.$inferSelect, "sessionMode" | "status" | "bookingPaymentMethod">
	): MeetingPaymentStatus {
		const topUpDue =
			row.bookingPaymentMethod === "online" &&
			status.required &&
			!status.paid &&
			(status.amountDuePhp ?? 0) > 0
		const eligible =
			renMeetingSessionDevSimulateEnabled(row.sessionMode) &&
			(row.status === "quote_sent" || row.status === "in_session" || row.status === "confirmed") &&
			(!row.bookingPaymentMethod || topUpDue)
		return eligible ? { ...status, devSimulateEnabled: true } : status
	}

	async getMeetingPaymentStatus(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		paymentOptionCode?: string
	): Promise<MeetingPaymentStatus> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		try {
			const [row] = await db
				.select()
				.from(appointments)
				.where(eq(appointments.id, appointmentId))
				.limit(1)
			if (!row)
				throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
			await assertMeetingParticipantAccess(ctx, row)

			const active = await this.findActiveMeetingPaymentIntent(appointmentId)
			const succeeded = await this.findSucceededMeetingPaymentIntent(appointmentId)
			// Client wallet credit and deferred cancellation fees are retired.
			const tokenCreditAppliedPhp = 0
			const tokenCreditAppliedTokens = 0
			/** Unpaid online sessions use the no-MDR tokens fee path. */
			const useTokensFees = row.bookingPaymentMethod !== "cash" && !succeeded
			const previewBrand = useTokensFees ? null : paymentOptionCode?.trim() || null
			const intentBrand =
				!useTokensFees && (active ?? succeeded)
					? this.meetingPaymentMetadata(active ?? succeeded!).paymentBrandLabel
					: null
			const paymentBrandLabel = previewBrand ?? intentBrand
			const [extension, sessionPayments] = await Promise.all([
				this.extensionSettlementOpts(appointmentId, row.bookingPaymentMethod),
				this.listSessionPaymentReceiptLines(appointmentId),
			])
			const paymentCtx = {
				...this.meetingPaymentShapeContext(row, tokenCreditAppliedPhp, tokenCreditAppliedTokens),
				...extension,
			}
			const feeIntent = active ?? succeeded
			const { breakdown } = await this.resolveMeetingPaymentFees(
				appointmentId,
				paymentBrandLabel,
				row.bookingPaymentMethod,
				useTokensFees ? "tokens" : "card",
				this.shouldIncludeMeetingProcessingFee(row, feeIntent)
			)
			const wrap = (status: MeetingPaymentStatus) =>
				this.withMeetingPaymentDevSimulateFlag(
					{
						...status,
						extensionPaymentPending: extension.extensionPaymentPending,
						extensionFeePhp: extension.chargedBlocks * extension.extensionPhpPerBlock,
						extensionFeeOwedPhp: extension.extensionFeeOwedPhp,
						extensionBlockMinutes: extension.extensionBlockMinutes,
						extensionFeePerBlockPhp: extension.extensionPhpPerBlock,
						extensionCashRejected: extension.extensionCashRejected,
						sessionPayments,
					},
					row
				)
			/** Keep base quote paid, but surface the open extension cash/external intent for the Payment tab. */
			const withOpenExtensionCheckout = (settled: MeetingPaymentStatus): MeetingPaymentStatus => {
				if (extension.extensionFeeOwedPhp <= 0) return settled
				if (!active || !isRenMeetingExtensionPayment(active.metadata)) {
					return this.withoutBaseCheckoutForExtension(settled)
				}
				return {
					...settled,
					paymentIntentId: active.id,
					status: this.normalizeMeetingPaymentIntentStatus(active.status),
					paymentProvider: this.intentPaymentProvider(active),
					externalPayment: externalQuotePaymentSummary(active),
					selectedPaymentBrand:
						externalPaymentBrandLabel(active) ??
						this.meetingPaymentMetadata(active).paymentBrandLabel ??
						settled.selectedPaymentBrand,
				}
			}
			if (succeeded) {
				await this.healOnlineBookingPaymentSideEffects(
					appointmentId,
					row.clientUserId,
					row.enpUserId
				)
				const [fresh] = await db
					.select()
					.from(appointments)
					.where(eq(appointments.id, appointmentId))
					.limit(1)
				const settled = this.shapeMeetingPaymentStatus(appointmentId, breakdown, succeeded, {
					...this.meetingPaymentShapeContext(
						fresh ?? row,
						tokenCreditAppliedPhp,
						tokenCreditAppliedTokens
					),
					...extension,
				})
				if (!settled.paid && active) {
					return wrap(
						this.shapeMeetingPaymentStatus(appointmentId, breakdown, active, {
							...this.meetingPaymentShapeContext(
								fresh ?? row,
								tokenCreditAppliedPhp,
								tokenCreditAppliedTokens
							),
							...extension,
						})
					)
				}
				return wrap(withOpenExtensionCheckout(settled))
			}
			if (active) {
				const synced = await this.trySyncMeetingPaymentFromRemote(
					active,
					{
						clientUserId: row.clientUserId,
						enpUserId: row.enpUserId,
					},
					{
						force: active.status === "processing" || active.status === "pending",
					}
				)
				const intent = synced ?? active
				if (intent.status === "succeeded") {
					const [fresh] = await db
						.select()
						.from(appointments)
						.where(eq(appointments.id, appointmentId))
						.limit(1)
					return wrap(
						this.shapeMeetingPaymentStatus(appointmentId, breakdown, intent, {
							...this.meetingPaymentShapeContext(
								fresh ?? row,
								tokenCreditAppliedPhp,
								tokenCreditAppliedTokens
							),
							...extension,
							collectedOnlinePhp:
								extension.collectedOnlinePhp + Math.max(0, Math.floor(Number(intent.amount) || 0)),
						})
					)
				}
				return wrap(this.shapeMeetingPaymentStatus(appointmentId, breakdown, intent, paymentCtx))
			}
			return wrap(this.shapeMeetingPaymentStatus(appointmentId, breakdown, null, paymentCtx))
		} catch (e) {
			if (e instanceof ORPCError) throw e
			const message = e instanceof Error ? e.message : String(e)
			this.log.error(
				`getMeetingPaymentStatus failed for appointment ${appointmentId}: ${message}`,
				e instanceof Error ? e.stack : undefined
			)
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: `Could not load meeting payment status: ${message}`,
			})
		}
	}

	async listMeetingPaymentBrands(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<MeetingPaymentBrands> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select({
				clientUserId: appointments.clientUserId,
				status: appointments.status,
				sessionMode: appointments.sessionMode,
				bookingPaymentMethod: appointments.bookingPaymentMethod,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })

		if (ctx.userId !== row.clientUserId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the client for this appointment can view payment brands",
			})
		}
		if (bookingSettlesOutsidePlatform(row.bookingPaymentMethod)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Session fees were paid when you accepted the booking quote",
			})
		}
		if (row.bookingPaymentMethod && (await this.renTimeBlocksCharged(appointmentId)) <= 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Session fees were paid when you accepted the booking quote",
			})
		}
		if (row.status !== "in_session" && row.status !== "confirmed") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Payment brands are only available before or during the meeting",
			})
		}

		if (renMeetingSessionDevSimulateEnabled(row.sessionMode) && !row.bookingPaymentMethod) {
			return { integrationProcess: "easy_payment_link", brands: [] }
		}

		const provider = getMeetingPaymentProvider()
		if (provider !== "tlpe" || !this.tlpe.isConfigured()) {
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message: "AltPayNet TLPE is not configured on this server",
			})
		}

		try {
			const tlpeBrands = await this.tlpe.listPaymentBrands()
			return {
				...tlpeBrands,
				brands: this.visaSrc.appendClickToPayBrand(tlpeBrands.brands),
			}
		} catch (e) {
			const message = e instanceof Error ? e.message : "Could not load TLPE payment brands"
			throw new ORPCError("BAD_GATEWAY", { message })
		}
	}

	async getBookingQuotePaymentStatus(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		paymentOptionCode?: string,
		syncFromRemote?: boolean,
		tlpeTransactionId?: string
	): Promise<BookingQuotePaymentStatus> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		const isClient = ctx.userId === row.clientUserId
		if (!isClient && !(await this.canActAsQuoteEnp(ctx.userId, row.enpUserId))) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the client or ENP for this appointment can view quote payment status",
			})
		}
		if (row.status !== "quote_sent" && row.status !== "confirmed") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Quote payment status is only available while a quote is open",
			})
		}

		if (
			isClient &&
			row.status === "quote_sent" &&
			!row.bookingPaymentMethod &&
			!(await this.findSucceededMeetingPaymentIntent(appointmentId))
		) {
			const active = await this.findActiveMeetingPaymentIntent(appointmentId)
			const needsIssue =
				!active &&
				Boolean(row.quotePaymentChannel) &&
				(this.quoteEinvoice.isEnabled() ||
					this.quotePaymongo.isEnabled() ||
					row.quotePaymentChannel === "external" ||
					row.quotePaymentChannel === "paymongo")
			if (needsIssue) {
				await this.issueQuoteEinvoice(appointmentId)
			} else if (active?.provider === "paymongo") {
				// Retry Hosted Checkout create when the first attempt failed (no URL yet).
				const meta = this.meetingPaymentMetadata(active)
				if (!meta.checkoutUrl) {
					await this.quotePaymongo.attemptIssue(active.id)
				}
			}
		}

		const status = await this.getSessionFeePaymentStatusForRow(row, paymentOptionCode, {
			syncFromRemote,
			tlpeTransactionId,
			feeMode: "card",
		})
		const withFlag = this.withMeetingPaymentDevSimulateFlag(status, row)
		if (row.status === "quote_sent" && !row.quotePaymentChannel) {
			return {
				...withFlag,
				availablePaymentChannels: await this.resolveClientSelectableQuoteChannels(row),
				enpPaymongoEnabled:
					this.quotePaymongo.isEnabled() &&
					(await this.quotePaymongo.isEnpPaymongoLinked(row.enpUserId)),
			}
		}
		return withFlag
	}

	/** Payment methods the client may pick when the ENP did not lock a channel on send. */
	private async resolveClientSelectableQuoteChannels(
		row: typeof appointments.$inferSelect
	): Promise<Array<"paymongo" | "altpaynet" | "external" | "cash">> {
		const [[review], [enp]] = await Promise.all([
			db
				.select({ ctcStage: documentReviewRequests.ctcStage })
				.from(documentReviewRequests)
				.where(eq(documentReviewRequests.quoteAppointmentId, row.id))
				.limit(1),
			db
				.select({ details: enpProfiles.externalPaymentDetails })
				.from(enpProfiles)
				.where(eq(enpProfiles.userId, row.enpUserId))
				.limit(1),
		])

		if (review?.ctcStage) {
			const channels: Array<"altpaynet" | "external"> = []
			if (enp?.details) channels.push("external")
			try {
				await this.quoteEinvoice.assertCanInvoiceQuote(row.enpUserId, row.workspaceSubOrgId)
				channels.push("altpaynet")
			} catch {
				/* AltPayNet is omitted when this ENP or workspace cannot issue an invoice. */
			}
			return channels
		}

		let paymongoAvailable = false
		// PayMongo is offered for consultation and notarization quotes.
		if (this.quotePaymongo.isEnabled()) {
			try {
				await this.quotePaymongo.assertCanIssue(row.enpUserId, row.workspaceSubOrgId)
				paymongoAvailable = true
			} catch {
				/* PayMongo not available for this ENP / env */
			}
		}

		return listClientSelectableQuoteChannels({
			sessionMode: row.sessionMode,
			appointmentPurpose: row.appointmentPurpose,
			paymongoAvailable,
			hasExternalDetails: Boolean(enp?.details),
		})
	}

	private async canActAsQuoteEnp(userId: string, enpUserId: string): Promise<boolean> {
		if (userId === enpUserId) return true
		return secretaryCanActForEnp(userId, enpUserId)
	}

	/**
	 * RON-126: only the originating ENP confirms or rejects the payment for a Certified True Copy
	 * (secretaries may view it). Other quote shells keep the usual ENP / secretary rule.
	 */
	private async assertCtcPaymentDecider(
		userId: string,
		row: typeof appointments.$inferSelect
	): Promise<void> {
		if (userId === row.enpUserId) return
		const [ctc] = await db
			.select({ id: documentReviewRequests.id })
			.from(documentReviewRequests)
			.where(
				and(
					eq(documentReviewRequests.quoteAppointmentId, row.id),
					isNotNull(documentReviewRequests.ctcStage)
				)
			)
			.limit(1)
		if (ctc) {
			throw new ORPCError("FORBIDDEN", {
				message:
					"Only the notary who notarized the record can confirm or reject this Certified True Copy payment",
			})
		}
	}

	private async loadExternalQuoteAppointment(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		actor: "client" | "enp" | "either"
	): Promise<typeof appointments.$inferSelect> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		const isClient = ctx.userId === row.clientUserId
		const isEnp = !isClient && (await this.canActAsQuoteEnp(ctx.userId, row.enpUserId))
		const allowed = actor === "client" ? isClient : actor === "enp" ? isEnp : isClient || isEnp
		if (!allowed) {
			throw new ORPCError("FORBIDDEN", {
				message:
					actor === "client"
						? "Only the client for this appointment can submit proof of payment"
						: "Only the assigned ENP can review this payment",
			})
		}
		if (row.quotePaymentChannel !== "external") {
			throw new ORPCError("BAD_REQUEST", {
				message: "This quote is not set up for direct payment to the ENP",
			})
		}
		return row
	}

	private async quotePaymentStatusForRow(
		appointmentId: string
	): Promise<BookingQuotePaymentStatus> {
		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		const status = await this.getSessionFeePaymentStatusForRow(row, undefined, { feeMode: "card" })
		return this.withMeetingPaymentDevSimulateFlag(status, row)
	}

	async submitExternalQuotePayment(
		ctx: QlegalSessionContext | null,
		input: SubmitExternalQuotePayment
	): Promise<BookingQuotePaymentStatus> {
		const row = await this.loadExternalQuoteAppointment(ctx, input.id, "client")
		if (row.status !== "quote_sent") {
			throw new ORPCError("BAD_REQUEST", { message: "This quote is no longer awaiting payment" })
		}
		await assertAppointmentNotarizationNotFrozen(row)
		await assertQuoteAppointmentHybridSetupConfirmed(row.id)
		const [proof] = await db
			.select({ id: fileObjects.id })
			.from(fileObjects)
			.where(
				and(
					eq(fileObjects.id, input.proofFileObjectId),
					eq(fileObjects.ownerUserId, row.clientUserId),
					eq(fileObjects.purpose, "quote_payment_proof"),
					isNull(fileObjects.deletedAt)
				)
			)
			.limit(1)
		if (!proof) {
			throw new ORPCError("BAD_REQUEST", { message: "Upload your proof of payment first" })
		}

		const now = new Date()
		const windowEndsAt = row.quoteExpiresAt
		if (windowEndsAt && windowEndsAt.getTime() <= now.getTime()) {
			throw new ORPCError("BAD_REQUEST", { message: "The payment deadline has passed" })
		}
		await this.quoteExternalPayment.submitProof(row.id, {
			proofFileObjectId: input.proofFileObjectId,
			referenceNo: input.referenceNo,
			pausedQuoteRemainingMs: windowEndsAt
				? Math.max(0, windowEndsAt.getTime() - now.getTime())
				: undefined,
		})
		const payload = { appointmentId: row.id, status: "external_proof_submitted" as const }
		this.events.emitToUser(row.clientUserId, "appointments:payment-updated", payload)
		this.events.emitToUser(row.enpUserId, "appointments:payment-updated", payload)
		this.notifySecretaryUsersForEnp(row.enpUserId, "appointments:payment-updated", payload)
		return this.quotePaymentStatusForRow(row.id)
	}

	async saveEnpExternalPaymentDetails(
		enpUserId: string,
		details: ExternalPaymentDetails
	): Promise<void> {
		await this.quoteExternalPayment.saveEnpDetails(enpUserId, details)
	}

	async createRenExtensionCashPayment(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<MeetingPaymentStatus> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const row = await this.loadRenExtensionAppointment(ctx, appointmentId, "client")
		// T-007: extra notarial meeting time is a notarial payment; refusals stay open.
		await assertAppointmentNotarizationNotFrozen(row)
		const policy = await this.resolveExtensionPolicyForAppointment(row.id)
		if (policy.extensionPhp <= 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This session has no extension fee to collect",
			})
		}
		await this.quoteExternalPayment.issueCashExtensionPayment(row.id, row.clientUserId, row.title, {
			amountPhp: policy.extensionPhp,
			blockMinutes: policy.blockMinutes,
		})
		this.emitMeetingPaymentRefresh(row.id, row.clientUserId, row.enpUserId)
		return this.getMeetingPaymentStatus(ctx, row.id)
	}

	/** Notary confirms the open cash extension fee. Marks that intent succeeded, which starts the extra time. */
	async confirmRenExtensionCashPayment(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<MeetingPaymentStatus> {
		const row = await this.loadRenExtensionAppointment(ctx, appointmentId, "enp")
		// T-007: extra notarial meeting time is a notarial payment; refusals stay open.
		await assertAppointmentNotarizationNotFrozen(row)
		const policy = await this.resolveExtensionPolicyForAppointment(row.id)
		const [intent] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, row.id),
					eq(paymentIntents.purpose, "meeting_session"),
					eq(paymentIntents.provider, "cash"),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)
			.orderBy(desc(paymentIntents.createdAt))
			.limit(1)
		if (!intent || !isRenMeetingExtensionPayment(intent.metadata)) {
			throw new ORPCError("BAD_REQUEST", {
				message: `The client has not chosen to pay this ₱${policy.extensionPhp} in cash`,
			})
		}
		await this.markMeetingPaymentIntentSucceeded(intent, row.clientUserId, row.enpUserId)
		return this.getMeetingPaymentStatus(ctx, row.id)
	}

	/** ENP declines the client's cash choice; the client can pick cash or external again. */
	async rejectRenExtensionCashPayment(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<MeetingPaymentStatus> {
		const row = await this.loadRenExtensionAppointment(ctx, appointmentId, "enp")
		await this.quoteExternalPayment.rejectCashExtensionPayment(row.id, ctx!.userId)
		this.emitMeetingPaymentRefresh(
			row.id,
			row.clientUserId,
			row.enpUserId,
			"extension_cash_rejected"
		)
		return this.getMeetingPaymentStatus(ctx, row.id)
	}

	async createRenExtensionExternalPayment(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<MeetingPaymentStatus> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const row = await this.loadRenExtensionAppointment(ctx, appointmentId, "client")
		// T-007: extra notarial meeting time is a notarial payment; refusals stay open.
		await assertAppointmentNotarizationNotFrozen(row)
		const policy = await this.resolveExtensionPolicyForAppointment(row.id)
		if (policy.extensionPhp <= 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This session has no extension fee to collect",
			})
		}
		const [enp] = await db
			.select({ details: enpProfiles.externalPaymentDetails })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, row.enpUserId))
			.limit(1)
		if (!enp?.details) {
			throw new ORPCError("BAD_REQUEST", {
				message: "The notary has not added an account for direct payment",
			})
		}
		await this.quoteExternalPayment.issueExtensionPayment(
			row.id,
			row.clientUserId,
			row.title,
			enp.details,
			{ amountPhp: policy.extensionPhp, blockMinutes: policy.blockMinutes }
		)
		this.emitMeetingPaymentRefresh(row.id, row.clientUserId, row.enpUserId)
		return this.getMeetingPaymentStatus(ctx, row.id)
	}

	async submitRenExtensionExternalProof(
		ctx: QlegalSessionContext | null,
		input: SubmitExternalQuotePayment
	): Promise<MeetingPaymentStatus> {
		const row = await this.loadRenExtensionAppointment(ctx, input.id, "client")
		// T-007: extra notarial meeting time is a notarial payment; refusals stay open.
		await assertAppointmentNotarizationNotFrozen(row)
		const policy = await this.resolveExtensionPolicyForAppointment(row.id)
		const open = await this.quoteExternalPayment.latestOpenIntent(row.id)
		if (!open || !isRenMeetingExtensionPayment(open.metadata)) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Open a new ₱${policy.extensionPhp} payment for extra meeting time before uploading proof`,
			})
		}
		const [proof] = await db
			.select({ id: fileObjects.id })
			.from(fileObjects)
			.where(
				and(
					eq(fileObjects.id, input.proofFileObjectId),
					eq(fileObjects.ownerUserId, row.clientUserId),
					eq(fileObjects.purpose, "quote_payment_proof"),
					isNull(fileObjects.deletedAt)
				)
			)
			.limit(1)
		if (!proof) {
			throw new ORPCError("BAD_REQUEST", { message: "Upload your proof of payment first" })
		}
		await this.quoteExternalPayment.submitProof(row.id, {
			proofFileObjectId: input.proofFileObjectId,
			referenceNo: input.referenceNo,
		})
		this.emitMeetingPaymentRefresh(row.id, row.clientUserId, row.enpUserId)
		return this.getMeetingPaymentStatus(ctx, row.id)
	}

	async confirmRenExtensionExternalPayment(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<MeetingPaymentStatus> {
		const row = await this.loadRenExtensionAppointment(ctx, appointmentId, "enp")
		// T-007: extra notarial meeting time is a notarial payment; refusals stay open.
		await assertAppointmentNotarizationNotFrozen(row)
		const intent = assertCanConfirmExternalPayment(
			await this.quoteExternalPayment.latestOpenIntent(row.id)
		)
		if (!isRenMeetingExtensionPayment(intent.metadata)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This payment is not for extra meeting time",
			})
		}
		const meta = externalIntentMetadata(intent)
		const [stamped] = await db
			.update(paymentIntents)
			.set({ metadata: { ...meta, confirmedByUserId: ctx!.userId }, updatedAt: new Date() })
			.where(eq(paymentIntents.id, intent.id))
			.returning()
		await this.markMeetingPaymentIntentSucceeded(stamped ?? intent, row.clientUserId, row.enpUserId)
		return this.getMeetingPaymentStatus(ctx, row.id)
	}

	async rejectRenExtensionExternalPayment(
		ctx: QlegalSessionContext | null,
		input: RejectExternalQuotePayment
	): Promise<MeetingPaymentStatus> {
		const row = await this.loadRenExtensionAppointment(ctx, input.id, "enp")
		const open = await this.quoteExternalPayment.latestOpenIntent(row.id)
		if (!open || !isRenMeetingExtensionPayment(open.metadata)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This payment is not for extra meeting time",
			})
		}
		await this.quoteExternalPayment.rejectProof(row.id, input.reason)
		this.emitMeetingPaymentRefresh(row.id, row.clientUserId, row.enpUserId)
		return this.getMeetingPaymentStatus(ctx, row.id)
	}

	private async loadRenExtensionAppointment(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		actor: "client" | "enp"
	): Promise<typeof appointments.$inferSelect> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		const isClient = ctx.userId === row.clientUserId
		const isEnp = !isClient && (await this.canActAsQuoteEnp(ctx.userId, row.enpUserId))
		if (actor === "client" ? !isClient : !isEnp) {
			throw new ORPCError("FORBIDDEN", {
				message:
					actor === "client"
						? "Only the client for this appointment can pay the extra meeting time"
						: "Only the assigned ENP can review this payment",
			})
		}
		if (row.status !== "in_session" && row.status !== "confirmed") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Extra meeting time can only be paid during the session",
			})
		}
		const policy = await this.resolveExtensionPolicyForAppointment(row.id)
		const [bill, owedPhp] = await Promise.all([
			this.renExtensionBillState(row.id),
			this.renExtensionFeeOwedPhp(row.id, policy.extensionPhp),
		])
		if (!bill.pending && owedPhp <= 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: "There is no unpaid extra meeting time for this session",
			})
		}
		if (bookingSettlesOutsidePlatform(row.bookingPaymentMethod)) {
			throw new ORPCError("BAD_REQUEST", {
				message: `This session settles the extra ₱${policy.extensionPhp} with the notary directly in person`,
			})
		}
		return row
	}

	async confirmExternalQuotePayment(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<BookingQuotePaymentStatus> {
		const row = await this.loadExternalQuoteAppointment(ctx, appointmentId, "enp")
		await this.assertCtcPaymentDecider(ctx!.userId, row)
		const open = await this.quoteExternalPayment.latestOpenIntent(row.id)
		// RON-187: repeat confirm after a succeeded external intent heals the CTC handoff
		// instead of throwing the misleading "not set up for direct payment" toast.
		if (!open) {
			const succeeded = await this.findSucceededMeetingPaymentIntent(row.id)
			if (succeeded?.provider === "external") {
				await this.healOnlineBookingPaymentSideEffects(
					row.id,
					row.clientUserId,
					row.enpUserId
				)
				return this.quotePaymentStatusForRow(row.id)
			}
		}
		const intent = assertCanConfirmExternalPayment(open)
		const meta = externalIntentMetadata(intent)
		const [stamped] = await db
			.update(paymentIntents)
			.set({ metadata: { ...meta, confirmedByUserId: ctx!.userId }, updatedAt: new Date() })
			.where(eq(paymentIntents.id, intent.id))
			.returning()
		await this.markMeetingPaymentIntentSucceeded(stamped ?? intent, row.clientUserId, row.enpUserId)
		return this.quotePaymentStatusForRow(row.id)
	}

	/** Superadmin recovery for proof received outside the client upload flow. */
	async recordExternalQuotePaymentProofReceived(input: {
		appointmentId: string
		referenceNo: string
		reasonEvidenceNote: string
		proofFileObjectId?: string
		actorUserId: string
	}): Promise<BookingQuotePaymentStatus> {
		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, input.appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${input.appointmentId} not found` })
		if (row.quotePaymentChannel !== "external") {
			throw new ORPCError("BAD_REQUEST", {
				message: "This quote is not set up for direct payment to the ENP",
			})
		}
		if (row.status !== "quote_sent") {
			throw new ORPCError("BAD_REQUEST", { message: "This quote is no longer awaiting payment" })
		}
		if (input.proofFileObjectId) {
			const [proof] = await db
				.select({ id: fileObjects.id })
				.from(fileObjects)
				.where(
					and(
						eq(fileObjects.id, input.proofFileObjectId),
						eq(fileObjects.ownerUserId, row.clientUserId),
						eq(fileObjects.purpose, "quote_payment_proof"),
						isNull(fileObjects.deletedAt)
					)
				)
				.limit(1)
			if (!proof)
				throw new ORPCError("BAD_REQUEST", {
					message: "The proof file does not belong to this client or appointment",
				})
		}
		await this.quoteExternalPayment.recordProofReceivedOutsidePlatform(input.appointmentId, input)
		this.emitMeetingPaymentRefresh(row.id, row.clientUserId, row.enpUserId)
		return this.quotePaymentStatusForRow(row.id)
	}

	async rejectExternalQuotePayment(
		ctx: QlegalSessionContext | null,
		input: RejectExternalQuotePayment
	): Promise<BookingQuotePaymentStatus> {
		const row = await this.loadExternalQuoteAppointment(ctx, input.id, "enp")
		await this.assertCtcPaymentDecider(ctx!.userId, row)
		const open = await this.quoteExternalPayment.latestOpenIntent(row.id)
		const remainingMs = open ? externalIntentMetadata(open)?.pausedQuoteRemainingMs : undefined
		await this.quoteExternalPayment.rejectProof(row.id, input.reason)
		if (typeof remainingMs === "number") {
			await this.resumePausedQuoteTimer(row, remainingMs)
		}
		this.emitMeetingPaymentRefresh(row.id, row.clientUserId, row.enpUserId)
		return this.quotePaymentStatusForRow(row.id)
	}

	/** ENP starts a payment window, or replaces the current one so it begins from now. */
	async setQuotePaymentDeadline(
		ctx: QlegalSessionContext | null,
		input: SetQuotePaymentDeadline
	): Promise<{ quoteExpiresAt: string }> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const [row] = await db.select().from(appointments).where(eq(appointments.id, input.id)).limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Appointment ${input.id} not found` })
		if (!(await this.canActAsQuoteEnp(ctx.userId, row.enpUserId))) {
			throw new ORPCError("FORBIDDEN", { message: "Only the assigned ENP can set this deadline" })
		}
		if (row.status !== "quote_sent") {
			throw new ORPCError("BAD_REQUEST", { message: "This quote is no longer awaiting payment" })
		}
		if (
			!quoteRequiresClientPayment({
				quotePaymentChannel: row.quotePaymentChannel,
				quoteExternalPaidFeePhp: row.quoteExternalPaidFeePhp,
			})
		) {
			throw new ORPCError("BAD_REQUEST", { message: "This quote does not need a payment deadline" })
		}
		const hold = await this.quoteExternalPayment.quoteExpiryHold(row.id)
		if (hold) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					hold === "settle"
						? "This quote is already paid"
						: "Review the payment proof before changing the deadline",
			})
		}

		const now = new Date()
		const quoteExpiresAt = new Date(now.getTime() + input.durationMinutes * 60_000)
		await db
			.update(appointments)
			.set({ quoteExpiresAt, updatedAt: now })
			.where(eq(appointments.id, row.id))
		const reviews = await db
			.update(documentReviewRequests)
			.set({ quoteExpiresAt, updatedAt: now })
			.where(eq(documentReviewRequests.quoteAppointmentId, row.id))
			.returning({
				id: documentReviewRequests.id,
				clientUserId: documentReviewRequests.clientUserId,
				enpUserId: documentReviewRequests.enpUserId,
			})
		const appointmentPayload = { appointmentId: row.id, status: "quote_sent" as const }
		this.events.emitToUser(row.clientUserId, "appointments:updated", appointmentPayload)
		if (row.enpUserId !== row.clientUserId) {
			this.events.emitToUser(row.enpUserId, "appointments:updated", appointmentPayload)
		}
		this.notifySecretaryUsersForEnp(row.enpUserId, "appointments:updated", appointmentPayload)
		for (const review of reviews) {
			const payload = { reviewRequestId: review.id, status: "quote_sent" as const }
			this.events.emitToUser(review.clientUserId, "document-review:updated", payload)
			if (review.enpUserId && review.enpUserId !== review.clientUserId) {
				this.events.emitToUser(review.enpUserId, "document-review:updated", payload)
			}
		}
		await this.notifyQuotePaymentDeadline(row, quoteExpiresAt, input.durationMinutes)
		return { quoteExpiresAt: quoteExpiresAt.toISOString() }
	}

	/** Start the frozen payment window again from the time that was left at submission. */
	private async resumePausedQuoteTimer(
		row: { id: string; clientUserId: string; enpUserId: string },
		remainingMs: number
	): Promise<void> {
		const now = new Date()
		const quoteExpiresAt = new Date(now.getTime() + Math.max(0, remainingMs))
		await db
			.update(appointments)
			.set({ quoteExpiresAt, updatedAt: now })
			.where(eq(appointments.id, row.id))
		const reviews = await db
			.update(documentReviewRequests)
			.set({ quoteExpiresAt, updatedAt: now })
			.where(eq(documentReviewRequests.quoteAppointmentId, row.id))
			.returning({
				id: documentReviewRequests.id,
				clientUserId: documentReviewRequests.clientUserId,
				enpUserId: documentReviewRequests.enpUserId,
			})
		const appointmentPayload = { appointmentId: row.id, status: "quote_sent" as const }
		this.events.emitToUser(row.clientUserId, "appointments:updated", appointmentPayload)
		if (row.enpUserId !== row.clientUserId) {
			this.events.emitToUser(row.enpUserId, "appointments:updated", appointmentPayload)
		}
		for (const review of reviews) {
			const payload = { reviewRequestId: review.id, status: "quote_sent" as const }
			this.events.emitToUser(review.clientUserId, "document-review:updated", payload)
			if (review.enpUserId && review.enpUserId !== review.clientUserId) {
				this.events.emitToUser(review.enpUserId, "document-review:updated", payload)
			}
		}
	}

	async getExternalQuotePaymentProofUrl(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<ExternalQuotePaymentProofUrl> {
		const row = await this.loadExternalQuoteAppointment(ctx, appointmentId, "either")
		const intent =
			(await this.quoteExternalPayment.latestOpenIntent(row.id)) ??
			(await this.findSucceededMeetingPaymentIntent(row.id))
		const proofFileObjectId =
			intent?.provider === "external" ? externalIntentMetadata(intent)?.proofFileObjectId : null
		if (!proofFileObjectId) {
			throw new ORPCError("NOT_FOUND", { message: "No proof of payment has been submitted" })
		}
		const [file] = await db
			.select({ mime: fileObjects.mime })
			.from(fileObjects)
			.where(eq(fileObjects.id, proofFileObjectId))
			.limit(1)
		const { url } = await this.files.getSignedDownloadUrlById(proofFileObjectId, 300, {
			viewerUserId: ctx?.userId,
		})
		return { url, mimeType: file?.mime ?? null }
	}

	async listBookingQuotePaymentBrands(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<MeetingPaymentBrands> {
		await this.assertBookingQuotePaymentClient(ctx, appointmentId)
		throw new ORPCError("BAD_REQUEST", {
			message:
				"Booking quotes are paid from your QLegal Wallet. Top up your wallet if you need more balance.",
		})
	}

	async createBookingQuotePayment(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		_paymentOptionCode?: string
	): Promise<CreateBookingQuotePaymentResult> {
		await this.assertBookingQuotePaymentClient(ctx, appointmentId)
		throw new ORPCError("BAD_REQUEST", {
			message: "Pay the e-invoice emailed to you to complete this quote.",
		})
	}

	private async assertBookingQuotePaymentClient(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<typeof appointments.$inferSelect> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		if (ctx.userId !== row.clientUserId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the client for this appointment can pay session fees",
			})
		}
		if (row.status !== "quote_sent") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Payment is only available while a quote is open",
			})
		}
		await assertAppointmentNotarizationNotFrozen(row)
		// Hybrid review quotes: the client must confirm the signing setup before paying.
		await assertQuoteAppointmentHybridSetupConfirmed(row.id)
		return row
	}

	async visaSrcIdentityLookup(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		email: string
	): Promise<{ consumerPresent: boolean; idLookupSessionId?: string | null }> {
		await this.assertBookingQuotePaymentClient(ctx, appointmentId)
		if (!this.visaSrc.isEnabled()) {
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message: "Visa Click to Pay is not enabled on this server",
			})
		}

		const result = await this.visaSrc.identityLookup({
			identityType: "EMAIL_ADDRESS",
			identityValue: email.trim(),
		})
		return {
			consumerPresent: Boolean(result.consumerPresent ?? result.consumerPresent1),
			idLookupSessionId: result.idLookupSessionId ?? null,
		}
	}

	async visaSrcInitiateValidation(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		input: { email: string; idLookupSessionId?: string }
	): Promise<{ idValidationSessionId: string | null; maskedValidationChannel?: string | null }> {
		await this.assertBookingQuotePaymentClient(ctx, appointmentId)
		if (!this.visaSrc.isEnabled()) {
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message: "Visa Click to Pay is not enabled on this server",
			})
		}

		const result = await this.visaSrc.initiateIdentityValidation({
			consumerIdentity: {
				identityType: "EMAIL_ADDRESS",
				identityValue: input.email.trim(),
			},
			idLookupSessionId: input.idLookupSessionId,
		})
		return {
			idValidationSessionId: result.idValidationSessionId ?? null,
			maskedValidationChannel: result.maskedValidationChannel?.maskedValidationChannel ?? null,
		}
	}

	async visaSrcCompleteValidation(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		input: { idValidationSessionId: string; otp: string }
	): Promise<{ idToken: string | null }> {
		await this.assertBookingQuotePaymentClient(ctx, appointmentId)
		if (!this.visaSrc.isEnabled()) {
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message: "Visa Click to Pay is not enabled on this server",
			})
		}

		const result = await this.visaSrc.completeIdentityValidation({
			idValidationSessionId: input.idValidationSessionId,
			validationData: input.otp.trim(),
		})
		return { idToken: result.idToken ?? null }
	}

	async visaSrcPrepareProfile(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		input: { srcCorrelationId: string; idToken: string }
	): Promise<{
		srcCorrelationId: string
		maskedCards: Array<{
			srcDigitalCardId: string
			panLastFour?: string
			presentationName?: string
		}>
	}> {
		const row = await this.assertBookingQuotePaymentClient(ctx, appointmentId)
		if (!this.visaSrc.isEnabled()) {
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message: "Visa Click to Pay is not enabled on this server",
			})
		}

		const active = await this.findActiveMeetingPaymentIntent(appointmentId)
		if (!active || active.provider !== "visa_src") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Start Visa Click to Pay checkout before preparing a profile",
			})
		}

		const [clientUser] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, row.clientUserId))
			.limit(1)

		const result = await this.visaSrc.prepareProfile({
			srcCorrelationId: input.srcCorrelationId,
			transactionAmountPhp: Math.floor(active.amount),
			consumerEmail: clientUser?.email ?? undefined,
			idToken: input.idToken,
		})

		const profile = result.profiles?.[0]
		const maskedCards = (profile?.maskedCards ?? [])
			.map(card => ({
				srcDigitalCardId: card.srcDigitalCardId ?? "",
				panLastFour: card.panLastFour,
				presentationName:
					card.digitalCardData?.presentationName ?? card.presentationName ?? undefined,
			}))
			.filter(card => card.srcDigitalCardId)

		return {
			srcCorrelationId: result.srcCorrelationId ?? input.srcCorrelationId,
			maskedCards,
		}
	}

	async visaSrcEnrollCard(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		input: {
			intentId: string
			srcCorrelationId: string
			email: string
			card: {
				primaryAccountNumber: string
				panExpirationMonth: string
				panExpirationYear: string
				cardSecurityCode: string
				cardholderFullName: string
			}
			acceptedTerms: boolean
		}
	) {
		await this.assertBookingQuotePaymentClient(ctx, appointmentId)
		if (!this.visaSrc.isEnabled()) {
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message: "Visa Click to Pay is not enabled on this server",
			})
		}

		const [intent] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.id, input.intentId),
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.provider, "visa_src")
				)
			)
			.limit(1)
		if (!intent) {
			throw new ORPCError("NOT_FOUND", { message: "Visa Click to Pay intent not found" })
		}

		const enrolled = await this.visaSrc.enrollCard({
			srcCorrelationId: input.srcCorrelationId,
			card: input.card,
			consumer: { email: input.email.trim() },
			acceptedTerms: input.acceptedTerms,
		})

		if (!enrolled.srcDigitalCardId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Visa did not return a digital card id after enrollment",
			})
		}

		return {
			srcDigitalCardId: enrolled.srcDigitalCardId,
			panLastFour: enrolled.panLastFour,
			presentationName: enrolled.presentationName,
			pendingEvents: enrolled.pendingEvents,
		}
	}

	async visaSrcCheckout(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		input: {
			intentId: string
			srcCorrelationId: string
			srcDigitalCardId?: string
			assuranceData?: Record<string, unknown>
		}
	) {
		await this.assertBookingQuotePaymentClient(ctx, appointmentId)
		if (!this.visaSrc.isEnabled()) {
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message: "Visa Click to Pay is not enabled on this server",
			})
		}

		const [intent] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.id, input.intentId),
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.provider, "visa_src")
				)
			)
			.limit(1)
		if (!intent) {
			throw new ORPCError("NOT_FOUND", { message: "Visa Click to Pay intent not found" })
		}

		if (!input.srcDigitalCardId?.trim()) {
			throw new ORPCError("BAD_REQUEST", { message: "srcDigitalCardId is required for checkout" })
		}

		const result = await this.visaSrc.executeCheckout({
			srcCorrelationId: input.srcCorrelationId,
			srcDigitalCardId: input.srcDigitalCardId,
			amountPhp: Math.floor(intent.amount),
			currency: intent.currency,
			assuranceData: input.assuranceData,
		})

		return {
			status: result.status,
			stepUpAuth: result.stepUpAuth ?? null,
			checkoutPayload: result.checkoutPayload,
		}
	}

	async completeVisaSrcPayment(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		input: {
			intentId: string
			srcCorrelationId: string
			checkoutPayload?: Record<string, unknown>
			srcDigitalCardId?: string
			maskedPanLastFour?: string
			assuranceData?: Record<string, unknown>
		}
	): Promise<{
		approved: boolean
		paymentIntentId: string
		status: CreateMeetingPaymentResult["status"]
	}> {
		const row = await this.assertBookingQuotePaymentClient(ctx, appointmentId)
		if (!this.visaSrc.isEnabled()) {
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message: "Visa Click to Pay is not enabled on this server",
			})
		}

		const [intent] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.id, input.intentId),
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.purpose, "meeting_session")
				)
			)
			.limit(1)
		if (!intent) {
			throw new ORPCError("NOT_FOUND", { message: "Payment intent not found" })
		}
		if (intent.provider !== "visa_src") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Payment intent is not a Visa Click to Pay checkout",
			})
		}
		if (intent.status === "succeeded") {
			return { approved: true, paymentIntentId: intent.id, status: intent.status }
		}
		if (intent.status !== "pending" && intent.status !== "processing") {
			throw new ORPCError("BAD_REQUEST", { message: "Payment intent is not open for completion" })
		}

		const outcome = await this.visaSrc.completePayment({
			intentId: intent.id,
			srcCorrelationId: input.srcCorrelationId,
			checkoutPayload: input.checkoutPayload ?? {},
			amountPhp: Math.floor(intent.amount),
			currency: intent.currency,
			srcDigitalCardId: input.srcDigitalCardId,
			maskedPanLastFour: input.maskedPanLastFour,
			assuranceData: input.assuranceData,
		})

		if (!outcome.approved) {
			await db
				.update(paymentIntents)
				.set({ status: "failed", updatedAt: new Date() })
				.where(eq(paymentIntents.id, intent.id))
			throw new ORPCError("BAD_REQUEST", {
				message: outcome.declineReason ?? "Visa Click to Pay authorization was declined",
			})
		}

		const existingMeta =
			intent.metadata && typeof intent.metadata === "object"
				? (intent.metadata as Record<string, unknown>)
				: {}
		const now = new Date()
		await db
			.update(paymentIntents)
			.set({
				externalId: outcome.confirmationId ?? intent.externalId,
				metadata: {
					...existingMeta,
					srcCorrelationId: input.srcCorrelationId,
					...(input.srcDigitalCardId ? { srcDigitalCardId: input.srcDigitalCardId } : {}),
					...(input.maskedPanLastFour ? { maskedPanLastFour: input.maskedPanLastFour } : {}),
					...(outcome.authorizationCode ? { authorizationCode: outcome.authorizationCode } : {}),
					...(outcome.confirmationId ? { confirmationId: outcome.confirmationId } : {}),
					...(outcome.acquirerReference ? { acquirerReference: outcome.acquirerReference } : {}),
				},
				updatedAt: now,
			})
			.where(eq(paymentIntents.id, intent.id))

		const capture = buildPaymentCaptureUpdate({ provider: "visa_src", now })
		const [updated] = await db
			.update(paymentIntents)
			.set(capture)
			.where(eq(paymentIntents.id, intent.id))
			.returning()

		const finalRow = await this.markMeetingPaymentIntentSucceeded(
			updated ?? intent,
			row.clientUserId,
			row.enpUserId,
			outcome.confirmationId ?? undefined
		)

		return {
			approved: true,
			paymentIntentId: finalRow.id,
			status: finalRow.status as CreateMeetingPaymentResult["status"],
		}
	}

	private async getSessionFeePaymentStatusForRow(
		row: typeof appointments.$inferSelect,
		paymentOptionCode?: string,
		opts?: {
			syncFromRemote?: boolean
			tlpeTransactionId?: string | null
			feeMode?: "card" | "tokens"
		}
	): Promise<MeetingPaymentStatus> {
		const appointmentId = row.id
		const feeMode = opts?.feeMode ?? "card"
		const active = await this.findActiveMeetingPaymentIntent(appointmentId)
		const succeeded = await this.findSucceededMeetingPaymentIntent(appointmentId)
		const extension = await this.extensionSettlementOpts(appointmentId, row.bookingPaymentMethod)
		const tokenCreditAppliedPhp = 0
		const tokenCreditAppliedTokens = 0
		const previewBrand = feeMode === "tokens" ? null : paymentOptionCode?.trim() || null
		const intentBrand =
			feeMode !== "tokens" && (active ?? succeeded)
				? this.meetingPaymentMetadata(active ?? succeeded!).paymentBrandLabel
				: null
		// Prefer the in-flight intent brand so picker previews do not mark an active checkout stale.
		const paymentBrandLabel = intentBrand ?? previewBrand
		const paymentCtx = {
			...this.meetingPaymentShapeContext(row, tokenCreditAppliedPhp, tokenCreditAppliedTokens),
			...extension,
		}
		const feeIntent = active ?? succeeded
		const { breakdown } = await this.resolveMeetingPaymentFees(
			appointmentId,
			paymentBrandLabel,
			row.bookingPaymentMethod,
			feeMode,
			this.shouldIncludeMeetingProcessingFee(row, feeIntent)
		)

		const attachExtensionFields = (status: MeetingPaymentStatus): MeetingPaymentStatus => {
			let next: MeetingPaymentStatus = {
				...status,
				extensionPaymentPending: extension.extensionPaymentPending,
				extensionFeePhp: extension.chargedBlocks * extension.extensionPhpPerBlock,
				extensionFeeOwedPhp: extension.extensionFeeOwedPhp,
				extensionBlockMinutes: extension.extensionBlockMinutes,
				extensionFeePerBlockPhp: extension.extensionPhpPerBlock,
				extensionCashRejected: extension.extensionCashRejected,
			}
			if (
				status.paid &&
				extension.extensionFeeOwedPhp > 0 &&
				!(active && isRenMeetingExtensionPayment(active.metadata))
			) {
				next = this.withoutBaseCheckoutForExtension(next)
			}
			if (
				active &&
				isRenMeetingExtensionPayment(active.metadata) &&
				extension.extensionFeeOwedPhp > 0 &&
				status.paid
			) {
				next = {
					...next,
					paymentIntentId: active.id,
					status: this.normalizeMeetingPaymentIntentStatus(active.status),
					paymentProvider: this.intentPaymentProvider(active),
					externalPayment: externalQuotePaymentSummary(active),
					selectedPaymentBrand:
						externalPaymentBrandLabel(active) ??
						this.meetingPaymentMetadata(active).paymentBrandLabel ??
						status.selectedPaymentBrand,
				}
			}
			return next
		}

		if (succeeded) {
			await this.healOnlineBookingPaymentSideEffects(appointmentId, row.clientUserId, row.enpUserId)
			const [fresh] = await db
				.select()
				.from(appointments)
				.where(eq(appointments.id, appointmentId))
				.limit(1)
			const shapeRow = fresh ?? row
			const healedCtx = {
				...this.meetingPaymentShapeContext(
					shapeRow,
					tokenCreditAppliedPhp,
					tokenCreditAppliedTokens
				),
				...extension,
			}
			return attachExtensionFields(
				this.shapeMeetingPaymentStatus(appointmentId, breakdown, succeeded, healedCtx)
			)
		}
		if (active) {
			const aptCtx = {
				clientUserId: row.clientUserId,
				enpUserId: row.enpUserId,
			}
			const synced = await this.trySyncMeetingPaymentFromRemote(active, aptCtx, {
				/** Force (incl. /report) only when the client asks — usually AltPayNet return. */
				force: Boolean(opts?.syncFromRemote),
				transactionIdHint: opts?.tlpeTransactionId,
			})
			const intent = synced ?? active
			if (intent.status === "succeeded") {
				const [fresh] = await db
					.select()
					.from(appointments)
					.where(eq(appointments.id, appointmentId))
					.limit(1)
				const shapeCtx = {
					...this.meetingPaymentShapeContext(
						fresh ?? row,
						tokenCreditAppliedPhp,
						tokenCreditAppliedTokens
					),
					...extension,
					collectedOnlinePhp:
						extension.collectedOnlinePhp + Math.max(0, Math.floor(Number(intent.amount) || 0)),
				}
				return attachExtensionFields(
					this.shapeMeetingPaymentStatus(appointmentId, breakdown, intent, shapeCtx)
				)
			}
			return attachExtensionFields(
				this.shapeMeetingPaymentStatus(appointmentId, breakdown, intent, paymentCtx)
			)
		}
		return attachExtensionFields(
			this.shapeMeetingPaymentStatus(appointmentId, breakdown, null, paymentCtx)
		)
	}

	private async createSessionFeePayment(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		paymentOptionCode: string | undefined,
		opts: {
			allowedStatuses: Array<(typeof appointments.$inferSelect)["status"]>
			callbackUrl: string
			statusErrorMessage: string
		}
	): Promise<CreateMeetingPaymentResult> {
		await assertPaymentsModuleEnabled()
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })

		if (ctx.userId !== row.clientUserId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the client for this appointment can pay session fees",
			})
		}
		if (!opts.allowedStatuses.includes(row.status)) {
			throw new ORPCError("BAD_REQUEST", { message: opts.statusErrorMessage })
		}

		const explicitPreference = paymentOptionCode?.trim() || undefined
		const visaClickToPay = isVisaClickToPaySelection(explicitPreference)
		const provider = visaClickToPay ? ("visa_src" as const) : getMeetingPaymentProvider()
		let paymentBrandLabel: string | null = null
		let tlpeResolvedOption: Awaited<ReturnType<typeof resolveTlpePaymentOption>> = null
		if (visaClickToPay) {
			paymentBrandLabel = VISA_CLICK_TO_PAY_LABEL
		} else if (provider === "tlpe") {
			if (explicitPreference && isTlpeBrandUnavailableOnTestApi(explicitPreference)) {
				throw new ORPCError("BAD_REQUEST", {
					message: tlpeBrandUnavailableMessage(explicitPreference),
				})
			}
			tlpeResolvedOption = explicitPreference
				? await resolveTlpePaymentOption(explicitPreference)
				: await resolveTlpePaymentOption()
			if (explicitPreference && !tlpeResolvedOption) {
				throw new ORPCError("BAD_REQUEST", {
					message: `Payment brand "${explicitPreference}" is not available from AltPayNet`,
				})
			}
			paymentBrandLabel = tlpeResolvedOption?.value ?? explicitPreference ?? null
		}

		const { notarialFeePhp, breakdown } = await this.resolveMeetingPaymentFees(
			appointmentId,
			paymentBrandLabel
		)
		if (notarialFeePhp <= 0 && breakdown.totalPhp <= 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: "No session fees are set on this quote",
			})
		}

		const tokenCreditAppliedPhp = 0
		const tokenCreditAppliedTokens = 0
		const paymentCtx = {
			...this.meetingPaymentShapeContext(row, tokenCreditAppliedPhp, tokenCreditAppliedTokens),
		}

		const extension = await this.extensionSettlementOpts(appointmentId, row.bookingPaymentMethod)
		const existingPaid = await this.findSucceededMeetingPaymentIntent(appointmentId)
		if (existingPaid) {
			const shaped = this.shapeMeetingPaymentStatus(appointmentId, breakdown, existingPaid, {
				...paymentCtx,
				...extension,
			})
			if (extension.extensionBlocks === 0 || shaped.paid) {
				return { ...shaped, paymentIntentId: existingPaid.id, status: existingPaid.status }
			}
		}

		const paymentCtxAfterCredit = {
			...paymentCtx,
			...extension,
		}
		const extensionClientPhp = extension.extensionBlocks * extension.extensionPhpPerBlock
		const grossPhp = breakdown.totalPhp
		const chargePhp = Math.max(0, grossPhp - extensionClientPhp)
		if (chargePhp <= 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: "No amount due for this quote",
			})
		}
		const extensionDurationLabel = formatExtensionBlockDurationPhrase(
			extension.extensionBlockMinutes
		)

		if (visaClickToPay) {
			if (!this.visaSrc.isEnabled()) {
				throw new ORPCError("SERVICE_UNAVAILABLE", {
					message: "Visa Click to Pay is not enabled on this server",
				})
			}
			if (!this.visaSrc.isConfigured() && !this.visaSrc.isDevSimulateEnabled()) {
				throw new ORPCError("SERVICE_UNAVAILABLE", {
					message: "Visa Click to Pay credentials are not configured on this server",
				})
			}
		} else if (!isMeetingPaymentProviderConfigured(provider)) {
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message: `${meetingPaymentProviderLabel(provider)} is not configured on this server`,
			})
		}

		const existingActive = await this.findActiveMeetingPaymentIntent(appointmentId)
		if (existingActive) {
			const existingBrand = this.meetingPaymentMetadata(existingActive).paymentBrandLabel
			if (
				existingActive.provider === provider &&
				existingBrand === paymentBrandLabel &&
				Math.floor(existingActive.amount) === chargePhp
			) {
				const synced = await this.trySyncMeetingPaymentFromRemote(
					existingActive,
					{
						clientUserId: row.clientUserId,
						enpUserId: row.enpUserId,
					},
					{ force: true }
				)
				const intent = synced ?? existingActive
				const shaped = this.shapeMeetingPaymentStatus(
					appointmentId,
					breakdown,
					intent,
					paymentCtxAfterCredit
				)
				return { ...shaped, paymentIntentId: intent.id, status: intent.status }
			}
		}

		const now = new Date()
		await db
			.update(paymentIntents)
			.set({ status: "cancelled", updatedAt: now })
			.where(
				and(
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.purpose, "meeting_session"),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)

		const [clientUser] = await db
			.select({ email: users.email, name: users.name })
			.from(users)
			.where(eq(users.id, row.clientUserId))
			.limit(1)

		const [intent] = await db
			.insert(paymentIntents)
			.values({
				userId: row.clientUserId,
				appointmentId,
				amount: chargePhp,
				currency: "PHP",
				status: "pending",
				description:
					extension.extensionBlocks > 0 && existingPaid
						? `Extra ${extensionDurationLabel} meeting time · ${row.title}`
						: `Meeting session fees · ${row.title}`,
				purpose: "meeting_session",
				provider,
				metadata: extension.extensionPaymentPending ? withRenMeetingExtensionMetadata(null) : null,
				createdAt: now,
				updatedAt: now,
			})
			.returning()

		if (!intent) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not create payment intent" })
		}

		try {
			if (visaClickToPay) {
				const bootstrap = this.visaSrc.createCheckoutBootstrap({
					intentId: intent.id,
					amountPhp: chargePhp,
					consumerEmail: clientUser?.email ?? null,
					consumerName: clientUser?.name ?? null,
				})

				const [updated] = await db
					.update(paymentIntents)
					.set({
						provider: "visa_src",
						status: "processing",
						metadata: {
							feeBreakdown: breakdown,
							quoteTotalPhp: breakdown.totalPhp,
							merchantReferenceId: intent.id,
							paymentOptionCode: VISA_CLICK_TO_PAY_CODE,
							paymentBrandLabel: VISA_CLICK_TO_PAY_LABEL,
							srcCorrelationId: bootstrap.srcCorrelationId,
							visaSrcBootstrap: bootstrap,
						},
						updatedAt: new Date(),
					})
					.where(eq(paymentIntents.id, intent.id))
					.returning()

				const finalRow = updated ?? {
					...intent,
					provider: "visa_src" as const,
					status: "processing" as const,
				}
				const shaped = this.shapeMeetingPaymentStatus(
					appointmentId,
					breakdown,
					finalRow,
					paymentCtxAfterCredit
				)
				return { ...shaped, paymentIntentId: finalRow.id, status: finalRow.status }
			}

			if (provider === "tlpe") {
				const tlpeResult = await this.tlpe.createEasyPaymentLink({
					amountPhp: chargePhp,
					transactionId: intent.id,
					description: `Meeting fees · ${row.title}`,
					callbackUrl: opts.callbackUrl,
					customer: {
						email: clientUser?.email,
						name: clientUser?.name,
					},
					convenienceFixedFeePhp: breakdown.processingFeePhp,
					paymentOptionCode: tlpeResolvedOption?.value ?? explicitPreference,
				})

				const tlpeGatewayId =
					tlpeResult.tlpeTransactionId ?? extractTlpeTransactionIdFromCheckoutUrl(tlpeResult.link)
				const tlpeExternalId = resolveTlpeCheckoutExternalId(tlpeGatewayId, intent.id)

				const [updated] = await db
					.update(paymentIntents)
					.set({
						...(tlpeExternalId ? { externalId: tlpeExternalId } : {}),
						status: "processing",
						metadata: {
							feeBreakdown: breakdown,
							quoteTotalPhp: breakdown.totalPhp,
							checkoutUrl: tlpeResult.link,
							merchantReferenceId: intent.id,
							...(tlpeGatewayId ? { tlpeTransactionId: tlpeGatewayId } : {}),
							paymentOptionCode: tlpeResolvedOption?.code ?? null,
							paymentBrandLabel: tlpeResolvedOption?.value ?? null,
						},
						updatedAt: new Date(),
					})
					.where(eq(paymentIntents.id, intent.id))
					.returning()

				const finalRow = updated ?? intent
				const shaped = this.shapeMeetingPaymentStatus(
					appointmentId,
					breakdown,
					finalRow,
					paymentCtxAfterCredit
				)
				return { ...shaped, paymentIntentId: finalRow.id, status: finalRow.status }
			}

			throw new ORPCError("BAD_REQUEST", {
				message: `Unsupported meeting payment provider: ${provider}`,
			})
		} catch (e) {
			await db
				.update(paymentIntents)
				.set({ status: "failed", updatedAt: new Date() })
				.where(eq(paymentIntents.id, intent.id))
			if (e instanceof ORPCError) throw e
			const msg = e instanceof Error ? e.message : String(e)
			if (msg.includes("is not available on the AltPayNet TLPE test API")) {
				throw new ORPCError("BAD_REQUEST", { message: msg })
			}
			throw new ORPCError("BAD_GATEWAY", {
				message: `${meetingPaymentProviderLabel(provider)} payment request failed: ${msg}`,
			})
		}
	}

	async createMeetingPayment(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		paymentOptionCode?: string
	): Promise<CreateMeetingPaymentResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })

		if (bookingSettlesOutsidePlatform(row.bookingPaymentMethod)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Session fees were paid when you accepted the booking quote",
			})
		}
		if (row.bookingPaymentMethod && (await this.renTimeBlocksCharged(appointmentId)) <= 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Session fees were paid when you accepted the booking quote",
			})
		}

		return this.createSessionFeePayment(ctx, appointmentId, paymentOptionCode, {
			allowedStatuses: ["confirmed", "in_session"],
			callbackUrl: tlpeMeetingPaymentCallbackUrl(appointmentId),
			statusErrorMessage:
				"Payment is only available for legacy appointments before or during the meeting",
		})
	}

	async simulateMeetingPayment(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<CreateMeetingPaymentResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		if (!renMeetingSessionDevSimulateEnabled(row.sessionMode)) {
			throw new ORPCError("FORBIDDEN", {
				message: "Meeting payment simulation is only available for REN appointments in development",
			})
		}
		if (ctx.userId !== row.clientUserId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the client for this appointment can simulate meeting payment",
			})
		}
		if (bookingSettlesOutsidePlatform(row.bookingPaymentMethod)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Session fees were paid when you accepted the booking quote",
			})
		}
		if (row.bookingPaymentMethod && (await this.renTimeBlocksCharged(appointmentId)) <= 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Session fees were paid when you accepted the booking quote",
			})
		}
		if (row.status !== "in_session" && row.status !== "confirmed" && row.status !== "quote_sent") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Payment simulation is only available while a quote is open or during the meeting",
			})
		}

		const paymentCtx = {
			...this.meetingPaymentShapeContext(row, 0, 0),
		}
		const { breakdown } = await this.resolveMeetingPaymentFees(
			appointmentId,
			null,
			row.bookingPaymentMethod
		)
		if (breakdown.notarialFeePhp <= 0 && breakdown.totalPhp <= 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: "No session fees are set for this meeting",
			})
		}

		const extension = await this.extensionSettlementOpts(appointmentId, row.bookingPaymentMethod)
		const existingPaid = await this.findSucceededMeetingPaymentIntent(appointmentId)
		if (existingPaid) {
			const shaped = this.shapeMeetingPaymentStatus(appointmentId, breakdown, existingPaid, {
				...paymentCtx,
				...extension,
			})
			if (extension.extensionBlocks === 0 || shaped.paid) {
				return {
					...this.withMeetingPaymentDevSimulateFlag(shaped, row),
					paymentIntentId: existingPaid.id,
					status: existingPaid.status,
				}
			}
		}

		const provider = getMeetingPaymentProvider()
		const now = new Date()
		const extensionClientPhp = extension.extensionBlocks * extension.extensionPhpPerBlock
		const simulateAmountPhp = Math.max(0, breakdown.totalPhp - extensionClientPhp)
		let intent = await this.findActiveMeetingPaymentIntent(appointmentId)
		if (!intent) {
			const [inserted] = await db
				.insert(paymentIntents)
				.values({
					userId: row.clientUserId,
					appointmentId,
					amount: simulateAmountPhp,
					currency: "PHP",
					status: "processing",
					description: `Meeting session fees · ${row.title} (dev simulated)`,
					purpose: "meeting_session",
					provider,
					metadata: extension.extensionPaymentPending
						? withRenMeetingExtensionMetadata({
								feeBreakdown: breakdown,
								simulatedDev: true,
								quoteTotalPhp: simulateAmountPhp,
							})
						: {
								feeBreakdown: breakdown,
								simulatedDev: true,
								quoteTotalPhp: simulateAmountPhp,
							},
					createdAt: now,
					updatedAt: now,
				})
				.returning()
			intent = inserted ?? null
		}

		if (!intent) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Could not simulate meeting payment",
			})
		}

		if (extension.extensionPaymentPending && !isRenMeetingExtensionPayment(intent.metadata)) {
			const [stamped] = await db
				.update(paymentIntents)
				.set({
					metadata: withRenMeetingExtensionMetadata(intent.metadata),
					updatedAt: new Date(),
				})
				.where(eq(paymentIntents.id, intent.id))
				.returning()
			if (stamped) intent = stamped
		}

		const finalRow = await this.markMeetingPaymentIntentSucceeded(
			intent,
			row.clientUserId,
			row.enpUserId
		)
		const shaped = this.shapeMeetingPaymentStatus(appointmentId, breakdown, finalRow, {
			...paymentCtx,
			...extension,
			collectedOnlinePhp:
				extension.collectedOnlinePhp + Math.max(0, Math.floor(Number(finalRow.amount) || 0)),
		})
		return {
			...this.withMeetingPaymentDevSimulateFlag(shaped, row),
			paymentIntentId: finalRow.id,
			status: finalRow.status,
		}
	}

	async assertMeetingPaymentCompleteForEnd(appointmentId: string): Promise<void> {
		const [row] = await db
			.select({
				bookingPaymentMethod: appointments.bookingPaymentMethod,
				clientUserId: appointments.clientUserId,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (row?.bookingPaymentMethod) return

		const { notarialFeePhp } = await this.resolveMeetingPaymentFees(
			appointmentId,
			null,
			null,
			"tokens"
		)
		if (notarialFeePhp <= 0) return
		const [extensionBlocks, policy] = await Promise.all([
			this.renTimeBlocksCharged(appointmentId),
			this.resolveExtensionPolicyForAppointment(appointmentId),
		])
		const extensionPhp = extensionBlocks * policy.extensionPhp

		const succeeded = await this.findSucceededMeetingPaymentIntent(appointmentId)
		const paidOnline = succeeded ? Math.floor(succeeded.amount) : 0
		if (paidOnline > 0) {
			const { breakdown: cardBreakdown } = await this.resolveMeetingPaymentFees(appointmentId)
			const cardDuePhp = Math.max(0, cardBreakdown.totalPhp - extensionPhp)
			if (paidOnline >= cardDuePhp) return
		}

		if (!succeeded) {
			throw new ORPCError("FORBIDDEN", {
				message: "Client must complete payment for session document fees before ending the meeting",
			})
		}
	}

	/**
	 * Consultation meetings allow mutual uploads throughout the session.
	 * Notarization/REN meetings do not allow live document uploads — instruments
	 * must already be attached from the approved booking.
	 */
	async assertMeetingDocumentUploadAllowed(appointmentId: string): Promise<void> {
		const [row] = await db
			.select({ appointmentPurpose: appointments.appointmentPurpose })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if ((row?.appointmentPurpose ?? "notarization") === "consultation") return

		throw new ORPCError("BAD_REQUEST", {
			message:
				"Documents cannot be uploaded during a notarization session. Use the documents attached when the booking was approved.",
		})
	}

	async updateStatus(
		ctx: QlegalSessionContext | null,
		id: string,
		status: Appointment["status"],
		declineReason?: string,
		reasonCode?: string,
		/**
		 * Internal only (never from the API): `time_limit` is the scheduled job ending a meeting
		 * whose booked time is up. It ends even when signing is unfinished — signed documents are
		 * kept, unsigned ones need a new booking — so the payment and signing guards are skipped.
		 */
		options?: { endedBySystem?: "time_limit" }
	): Promise<Appointment> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db.select().from(appointments).where(eq(appointments.id, id)).limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Appointment ${id} not found` })

		this.assertAppointmentAccess(ctx, row)
		const isAssignedEnp = ctx.userId === row.enpUserId
		const isAssignedClient = ctx.userId === row.clientUserId

		if (status === "confirmed") {
			if (row.status === "quote_sent") {
				if (!isAssignedClient) {
					throw new ORPCError("FORBIDDEN", {
						message: "Only the client can accept a booking quote",
					})
				}
			} else if (row.status === "pending") {
				if (!isAssignedEnp) {
					throw new ORPCError("FORBIDDEN", {
						message: "Only the assigned ENP can confirm this appointment",
					})
				}
				const hasBookingDocs = await this.hasBookingAttachments(id)
				if (hasBookingDocs) {
					throw new ORPCError("BAD_REQUEST", {
						message:
							"Send a per-document quote first; the client must accept before this appointment can be confirmed",
					})
				}
				const enpKyc = await assertProfileKycVerified(ctx.userId, "enp")
				if (!enpKyc.ok) throw new ORPCError("FORBIDDEN", { message: enpKyc.detail })
				const enpGovId = await assertGovernmentIdAllowsNotarialActs(ctx.userId)
				if (!enpGovId.ok) throw new ORPCError("FORBIDDEN", { message: enpGovId.detail })
				const isConsultation = (row.appointmentPurpose ?? "notarization") === "consultation"
				if (!isConsultation) {
					const enpCommission = await assertEnpCommissionAllowsNotarialActs(ctx.userId)
					if (!enpCommission.ok) throw new ORPCError("FORBIDDEN", { message: enpCommission.detail })
				}
			} else {
				throw new ORPCError("BAD_REQUEST", {
					message: "Only pending or quote-sent appointments can be confirmed",
				})
			}
		} else if (status === "declined") {
			if (row.status === "quote_sent") {
				throw new ORPCError("FORBIDDEN", {
					message:
						"Clients cannot decline booking quotes. Contact your notary if you need to cancel.",
				})
			} else if (row.status === "pending") {
				if (!isAssignedEnp) {
					throw new ORPCError("FORBIDDEN", {
						message: "Only the assigned ENP can decline this appointment",
					})
				}
				const enpKyc = await assertProfileKycVerified(ctx.userId, "enp")
				if (!enpKyc.ok) throw new ORPCError("FORBIDDEN", { message: enpKyc.detail })
				const enpGovId = await assertGovernmentIdAllowsNotarialActs(ctx.userId)
				if (!enpGovId.ok) throw new ORPCError("FORBIDDEN", { message: enpGovId.detail })
				const isConsultation = (row.appointmentPurpose ?? "notarization") === "consultation"
				if (!isConsultation) {
					const enpCommission = await assertEnpCommissionAllowsNotarialActs(ctx.userId)
					if (!enpCommission.ok) throw new ORPCError("FORBIDDEN", { message: enpCommission.detail })
				}
			} else {
				throw new ORPCError("BAD_REQUEST", {
					message: "Only pending or quote-sent appointments can be declined",
				})
			}
			if (!declineReason?.trim()) {
				throw new ORPCError("BAD_REQUEST", { message: "declineReason is required when declining" })
			}
		} else if (status === "cancelled") {
			if (!isAssignedEnp) {
				throw new ORPCError("FORBIDDEN", {
					message: "Only the assigned ENP can cancel this appointment",
				})
			}
			if (!canEnpCancelAppointment(row.status)) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"Only pending, quote-sent, confirmed, or in-session appointments can be cancelled",
				})
			}
			if (!declineReason?.trim()) {
				throw new ORPCError("BAD_REQUEST", {
					message: "A cancellation reason is required",
				})
			}
			const succeeded = await this.findSucceededMeetingPaymentIntent(id)
			const blockReason = enpCancelBlockedReason(row.status, succeeded?.settlementStatus, {
				appointmentPurpose: row.appointmentPurpose,
				enbSigningStatus: row.enbSigningStatus,
			})
			if (blockReason) {
				throw new ORPCError("BAD_REQUEST", { message: blockReason })
			}
		} else if (status === "in_session") {
			// Legacy-only compatibility: active commission hearings now use CommissionHearingsService.
			const isLegacyCommissionHearingAppointment = row.kind === "commission_hearing"
			const isParticipant =
				isAssignedEnp || (isAssignedClient && (await bookingClientBelongsToMeeting(row)))
			if (!isParticipant) {
				throw new ORPCError("FORBIDDEN", {
					message: "Only the assigned ENP or client can join this session",
				})
			}
			if (row.status === "in_session") {
				// Idempotent rejoin: either party can reach an already-open room.
				await this.sessions.ensureRoomForAppointment(id)
				return (await this.shapeMany([row]))[0]!
			}
			if (row.status !== "confirmed") {
				throw new ORPCError("BAD_REQUEST", {
					message: "Only confirmed appointments can move to in session",
				})
			}
			if (
				row.sessionMode === "hybrid" &&
				(row.appointmentPurpose ?? "notarization") !== "consultation" &&
				(await this.sessions.countHybridGuestsAwaitingMode(id)) > 0
			) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"Set IEN or REN for every invited signer before starting. Open Signer setup and choose a mode for each one.",
				})
			}
			if (
				row.sessionMode === "hybrid" &&
				(row.appointmentPurpose ?? "notarization") !== "consultation"
			) {
				// SE-1: a hybrid session carries an IEN leg, so View Details (eDST receipts)
				// must be saved before the session starts. Split children read the root's stamp,
				// where receipt saves land.
				const rootId = row.parentAppointmentId ?? row.id
				const [root] = row.parentAppointmentId
					? await db
							.select({ detailsReviewedAt: appointments.detailsReviewedAt })
							.from(appointments)
							.where(eq(appointments.id, rootId))
							.limit(1)
					: [{ detailsReviewedAt: row.detailsReviewedAt }]
				const stamped = await db
					.select({
						edstTransactionNo: appointmentDocuments.edstTransactionNo,
						edstPaidAt: appointmentDocuments.edstPaidAt,
						edstAtcCode: appointmentDocuments.edstAtcCode,
					})
					.from(appointmentDocuments)
					.where(
						and(
							eq(appointmentDocuments.appointmentId, rootId),
							gt(appointmentDocuments.edstCount, 0)
						)
					)
				if (sessionStartBlockedByUnreviewedDetails(stamped, root?.detailsReviewedAt ?? null)) {
					this.log.warn(
						`Blocked in_session start for hybrid appointment ${id}: View Details not reviewed (user ${ctx.userId})`
					)
					throw new ORPCError("UNPROCESSABLE_CONTENT", {
						message: DETAILS_REVIEW_REQUIRED_MESSAGE,
					})
				}
			}
			if (
				isAssignedEnp &&
				row.sessionMode === "remote" &&
				(row.appointmentPurpose ?? "notarization") !== "consultation"
			) {
				// Remote REN: incomplete eDST must not fail open via lobby deep-links.
				const rootId = row.parentAppointmentId ?? row.id
				const stamped = await db
					.select({
						edstTransactionNo: appointmentDocuments.edstTransactionNo,
						edstPaidAt: appointmentDocuments.edstPaidAt,
						edstAtcCode: appointmentDocuments.edstAtcCode,
					})
					.from(appointmentDocuments)
					.where(
						and(
							eq(appointmentDocuments.appointmentId, rootId),
							gt(appointmentDocuments.edstCount, 0)
						)
					)
				if (sessionStartBlockedByIncompleteEdst(stamped)) {
					this.log.warn(
						`Blocked in_session start for remote appointment ${id}: eDST receipt incomplete (user ${ctx.userId})`
					)
					throw new ORPCError("UNPROCESSABLE_CONTENT", {
						message: EDST_SESSION_START_BLOCKED_MESSAGE,
					})
				}
			}
			if (isLegacyCommissionHearingAppointment) {
				if (!isAssignedClient) {
					throw new ORPCError("FORBIDDEN", {
						message: "Only the Electronic Notary Administrator can start this hearing",
					})
				}
			} else {
				await assertSameFirmOrIndependent(row.clientUserId, row.enpUserId, {
					jobWorkspaceSubOrgId: row.workspaceSubOrgId,
					jobPairingBasis: row.pairingBasis,
					jobEnpFirmSubOrgId: row.enpFirmSubOrgId,
				})
				// Assigned ENP or client may open video REN/consultation once the schedule window allows.
				if (!isAssignedEnp && !isAssignedClient) {
					throw new ORPCError("FORBIDDEN", {
						message: "Only the assigned notary or client can start this meeting",
					})
				}
				if (sessionUsesVideoMeeting(row.sessionMode)) {
					const leadMinutes = env.APPOINTMENT_SESSION_LEAD_MINUTES
					const now = new Date()
					const withinWindow = computeCanStart({
						status: row.status,
						scheduledAt: row.scheduledAt,
						durationMinutes: row.durationMinutes,
						now,
						leadMinutes,
						appointmentPurpose: row.appointmentPurpose,
					})
					if (!withinWindow) {
						throw new ORPCError("BAD_REQUEST", {
							message: formatRenMeetingStartBlockedMessage({
								scheduledAt: row.scheduledAt,
								durationMinutes: row.durationMinutes,
								now,
								leadMinutes,
								appointmentPurpose: row.appointmentPurpose,
							}),
						})
					}
				}
				const isConsultation = (row.appointmentPurpose ?? "notarization") === "consultation"
				if (isAssignedEnp) {
					const enpKyc = await assertProfileKycVerified(ctx.userId, "enp")
					if (!enpKyc.ok) throw new ORPCError("FORBIDDEN", { message: enpKyc.detail })
					const enpGovId = await assertGovernmentIdAllowsNotarialActs(ctx.userId)
					if (!enpGovId.ok) throw new ORPCError("FORBIDDEN", { message: enpGovId.detail })
					if (!isConsultation) {
						const enpCommission = await assertEnpCommissionAllowsNotarialActs(ctx.userId)
						if (!enpCommission.ok) {
							throw new ORPCError("FORBIDDEN", { message: enpCommission.detail })
						}
					}
					await this.tokens.assertNoTokenDebt(ctx.userId)
				}

				const { notarialFeePhp } = await this.resolveMeetingPaymentFees(
					id,
					null,
					row.bookingPaymentMethod,
					"tokens"
				)
				if (
					meetingStartRequiresOnlinePaymentCoverage({
						notarialFeePhp,
						outstandingPhp: 0,
						bookingPaymentMethod: row.bookingPaymentMethod,
						sessionMode: row.sessionMode,
					})
				) {
					const succeeded = await this.findSucceededMeetingPaymentIntent(id)
					// Sum all succeeded meeting_session intents — a later ₱50 extension
					// top-up must not hide the earlier quote payment.
					const paidOnline = await this.sumSucceededMeetingSessionPhp(id)
					let coveredByCard = false
					if (paidOnline > 0) {
						// e-Snapped invoices and direct ENP payments are billed without MDR.
						const { breakdown: cardBreakdown } = await this.resolveMeetingPaymentFees(
							id,
							undefined,
							undefined,
							"card",
							succeeded?.provider !== "esnapped" && succeeded?.provider !== "external"
						)
						const cardDuePhp = cardBreakdown.totalPhp
						coveredByCard = paidOnline >= cardDuePhp
					}
					if (!coveredByCard) {
						throw new ORPCError("FORBIDDEN", {
							message: isAssignedClient
								? "Complete payment before you can start this meeting"
								: "The client must complete payment before you can start this meeting",
						})
					}
				}
			}
		} else if (status === "ended") {
			// Legacy-only compatibility: active commission hearings now use CommissionHearingsService.
			const isLegacyCommissionHearingAppointment = row.kind === "commission_hearing"
			const canEnd = isAssignedEnp || (isLegacyCommissionHearingAppointment && isAssignedClient)
			if (!canEnd) {
				throw new ORPCError("FORBIDDEN", {
					message: isLegacyCommissionHearingAppointment
						? "Only the ENA or applicant can end this hearing"
						: "Only the assigned ENP can end the session",
				})
			}
			if (row.status !== "in_session") {
				throw new ORPCError("BAD_REQUEST", {
					message: "Only an in-session appointment can be ended",
				})
			}
			if (!isLegacyCommissionHearingAppointment && !options?.endedBySystem) {
				await this.assertMeetingPaymentCompleteForEnd(id)
				const isConsultation = (row.appointmentPurpose ?? "notarization") === "consultation"
				if (!isConsultation) {
					await this.meetingEnbSigning.assertReadyToEndSession(id)
				}
			}
		} else {
			throw new ORPCError("BAD_REQUEST", {
				message: "Unsupported status transition via this endpoint",
			})
		}

		const now = new Date()
		const lead = env.APPOINTMENT_SESSION_LEAD_MINUTES

		let nextCanStart = false
		let nextCanRejoin = false
		if (status === "confirmed") {
			nextCanStart = computeCanStart({
				status: "confirmed",
				scheduledAt: row.scheduledAt,
				durationMinutes: row.durationMinutes,
				now,
				leadMinutes: lead,
				appointmentPurpose: row.appointmentPurpose,
			})
		} else if (status === "in_session") {
			nextCanRejoin = true
		}

		/** Redeem Billeroo vouchers first: a refused redeem must leave the session open. */
		let preparedCharge: PreparedSessionCharge | null = null
		let preparedParentCharge: PreparedSessionCharge | null = null
		if (status === "ended" && row.status !== "ended" && row.kind !== "commission_hearing") {
			if (!row.parentAppointmentId) {
				preparedCharge = await this.tokens.prepareSessionCharge(id)
			} else if (await this.isLastOpenRenChild(row.parentAppointmentId, id)) {
				preparedParentCharge = await this.tokens.prepareSessionCharge(row.parentAppointmentId)
			}
		}

		const closingExtension =
			status === "ended" || (status === "cancelled" && row.status === "in_session")
		const updated = await db.transaction(async tx => {
			const [next] = await tx
				.update(appointments)
				.set({
					status,
					declineReason:
						status === "declined" || status === "cancelled" ? (declineReason ?? null) : null,
					cancelledBy: status === "cancelled" ? "enp" : row.cancelledBy,
					cancelReasonCode:
						status === "cancelled"
							? normalizeAppointmentCancelReasonCode(
									reasonCode ?? "other",
									ENP_CANCEL_REASON_OPTIONS
								)
							: row.cancelReasonCode,
					confirmedAt: status === "confirmed" ? now : row.confirmedAt,
					canStart: nextCanStart,
					canRejoin: status === "cancelled" ? false : nextCanRejoin,
					updatedAt: now,
				})
				.where(eq(appointments.id, id))
				.returning()
			if (!next) throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Update failed" })
			if (closingExtension) {
				await this.tokens.closePendingClientExtensionRequests(id, ctx.userId, tx)
			}
			return next
		})

		if (status === "in_session") {
			await this.sessions.ensureRoomForAppointment(id)
		}
		if (closingExtension) {
			await this.tokens.cancelPendingRenMeetingExtension(id)
			await this.sessions.endRoomForAppointment(id)
		}
		if (status === "ended") {
			await this.sessions.endRoomForAppointment(id)
			// Legacy commission-hearing appointment rows never create notarized documents or ENB acts.
			if (row.kind !== "commission_hearing") {
				await this.markQuicksignProjectsCompletedWhenMeetingEnds(id, row.enpUserId)
				this.populateNotarialRegistryOnMeetingEnd(id, row.enpUserId, now)
				/**
				 * Time-limit auto-end (and any unfinished end) must not leave reserved ENB slots on
				 * "Awaiting notarization session" after the meeting already closed.
				 */
				if ((row.appointmentPurpose ?? "notarization") !== "consultation") {
					const notarized = await this.sessionDocumentsNotarized(id)
					if (!notarized) {
						try {
							await this.registry.recordEndedWithoutNotarizationAct({
								enpUserId: row.enpUserId,
								appointmentId: id,
							})
						} catch (error) {
							this.log.warn(
								`Unfinished-end ENB rewrite failed for ${id}: ${
									error instanceof Error ? error.message : String(error)
								}`
							)
						}
					}
				}
				/** Child REN meetings roll billing/Qredit up to the parent when all siblings end. */
				if (!row.parentAppointmentId) {
					await this.tokens.chargeEnpTokensForCompletedSession(id, preparedCharge)
				}
			}
			if (row.parentAppointmentId) {
				await this.maybeCompleteParentRenAppointmentAfterChildEnded(
					row.parentAppointmentId,
					preparedParentCharge
				)
			}
		}

		const shaped = (await this.shapeMany([updated]))[0]!

		if (
			status === "confirmed" ||
			status === "declined" ||
			status === "cancelled" ||
			status === "in_session" ||
			status === "ended"
		) {
			const payload = { appointmentId: id, status }
			this.events.emitToUser(row.clientUserId, "appointments:updated", payload)
			if (row.enpUserId !== row.clientUserId) {
				this.events.emitToUser(row.enpUserId, "appointments:updated", payload)
			}
			this.notifySecretaryUsersForEnp(row.enpUserId, "appointments:updated", payload)
			/** Invited principals/witnesses are not the booking client — notify them too. */
			if (status === "ended" || status === "cancelled") {
				await this.notifySessionGuestUsers(id, "appointments:updated", payload, [
					row.clientUserId,
					row.enpUserId,
				])
			}
		}

		// Cancellation used to emit only a websocket event, so a client whose appointment was
		// cancelled while offline was never told.
		if (status === "confirmed" || status === "declined" || status === "cancelled") {
			const template =
				status === "confirmed"
					? "appointment_confirmed"
					: status === "declined"
						? "appointment_declined"
						: "appointment_cancelled"
			await this.notifyAppointmentLifecycle(row, template, {
				enpName: shaped.enpName,
				reason: status === "confirmed" ? "" : (declineReason ?? reasonCode ?? ""),
				notifyEnp: true,
			})
		}

		return shaped
	}

	/** When all split-REN child meetings have ended, close the parent shell and charge Qredit once. */
	private async isLastOpenRenChild(parentAppointmentId: string, childId: string): Promise<boolean> {
		const [parent] = await db
			.select({ status: appointments.status })
			.from(appointments)
			.where(eq(appointments.id, parentAppointmentId))
			.limit(1)
		if (!parent || parent.status === "ended" || parent.status === "cancelled") return false
		const siblings = await db
			.select({ id: appointments.id, status: appointments.status })
			.from(appointments)
			.where(eq(appointments.parentAppointmentId, parentAppointmentId))
		return siblings.every(s => s.id === childId || s.status === "ended")
	}

	private async maybeCompleteParentRenAppointmentAfterChildEnded(
		parentAppointmentId: string,
		preparedCharge?: PreparedSessionCharge | null
	): Promise<void> {
		const [parent] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, parentAppointmentId))
			.limit(1)
		if (!parent || parent.status === "ended" || parent.status === "cancelled") return

		const children = await db
			.select({ id: appointments.id, status: appointments.status })
			.from(appointments)
			.where(eq(appointments.parentAppointmentId, parentAppointmentId))
		if (!children.length) return
		if (!children.every(child => child.status === "ended")) return

		const now = new Date()
		const [updated] = await db
			.update(appointments)
			.set({
				status: "ended",
				canStart: false,
				canRejoin: false,
				updatedAt: now,
			})
			.where(eq(appointments.id, parentAppointmentId))
			.returning()
		if (!updated) return

		await this.tokens.chargeEnpTokensForCompletedSession(parentAppointmentId, preparedCharge)

		const payload = { appointmentId: parentAppointmentId, status: "ended" as const }
		this.events.emitToUser(parent.clientUserId, "appointments:updated", payload)
		if (parent.enpUserId !== parent.clientUserId) {
			this.events.emitToUser(parent.enpUserId, "appointments:updated", payload)
		}
	}

	private notifyMeetingRecordingParties(
		row: Pick<
			typeof appointments.$inferSelect,
			| "id"
			| "clientUserId"
			| "enpUserId"
			| "sessionMode"
			| "appointmentPurpose"
			| "kind"
			| "clientRecordingRequested"
			| "enpRecordingRequested"
		>,
		event: "appointments:meeting-recording-added" | "appointments:meeting-recording-removed",
		payload: { appointmentId: string; fileObjectId: string; uploadedByUserId?: string }
	) {
		const accessInput = {
			sessionMode: row.sessionMode,
			appointmentPurpose: row.appointmentPurpose,
			kind: row.kind,
			clientRecordingRequested: row.clientRecordingRequested,
			enpRecordingRequested: row.enpRecordingRequested,
		}
		if (
			canAccessRenSessionRecording({
				...accessInput,
				viewerRole: "client",
			})
		) {
			this.events.emitToUser(row.clientUserId, event, payload)
		}
		if (
			canAccessRenSessionRecording({
				...accessInput,
				viewerRole: "enp",
			})
		) {
			this.events.emitToUser(row.enpUserId, event, payload)
		}
		void db
			.select({ id: sessionRooms.id })
			.from(sessionRooms)
			.where(and(eq(sessionRooms.appointmentId, row.id), isNull(sessionRooms.endedAt)))
			.limit(1)
			.then(([room]) => {
				if (room?.id) this.events.emitToSession(room.id, event, payload)
			})
			.catch(() => undefined)
	}

	/** Live Docs tab: notify ENP, client, and anyone joined to the session room. */
	private notifyMeetingDocumentParties(
		row: Pick<typeof appointments.$inferSelect, "id" | "clientUserId" | "enpUserId">,
		event: "appointments:meeting-document-added" | "appointments:meeting-document-removed",
		payload: { appointmentId: string; fileObjectId: string; uploadedByUserId?: string }
	) {
		this.events.emitToUser(row.enpUserId, event, payload)
		if (row.clientUserId) {
			this.events.emitToUser(row.clientUserId, event, payload)
		}
		void db
			.select({ id: sessionRooms.id })
			.from(sessionRooms)
			.where(and(eq(sessionRooms.appointmentId, row.id), isNull(sessionRooms.endedAt)))
			.limit(1)
			.then(([room]) => {
				if (room?.id) this.events.emitToSession(room.id, event, payload)
			})
			.catch(() => undefined)
	}

	private async assertAppointmentParticipantAccess(
		ctx: QlegalSessionContext,
		row: typeof appointments.$inferSelect,
		opts?: { allowViewOnlySecretary?: boolean }
	) {
		if (ctx.userId === row.enpUserId || ctx.userId === row.clientUserId) return
		// Firm Qredits / ENP usage reports link here; operators are not session parties.
		if (await canViewAppointmentAsUsageOperator(ctx, row)) return
		const secretaryAllowed = opts?.allowViewOnlySecretary
			? await secretaryCanViewForEnp(ctx.userId, row.enpUserId)
			: await secretaryCanActForEnp(ctx.userId, row.enpUserId)
		if (secretaryAllowed) return
		if (await isSessionRoomGuestForAppointment(row.id, ctx.userId)) return
		// Invited by email / registered invitee — may not have joined LiveKit yet.
		if (await isGuestInviteeForAppointment(row.id, ctx.userId)) return
		// IEN witnesses and additional to-sign principals sign without joining a LiveKit room —
		// they still need getOne for the IEN sign page and presence gate.
		if (await isMeetingSigningParticipant(row, ctx.userId)) return
		throw new ORPCError("FORBIDDEN", { message: "You cannot access this appointment" })
	}

	private assertAppointmentAccess(
		ctx: QlegalSessionContext,
		row: typeof appointments.$inferSelect
	) {
		// Authorize by ownership first; role hydration can be temporarily stale ("none")
		// when session context is reconstructed in edge onboarding/auth flows.
		const ok = ctx.userId === row.enpUserId || ctx.userId === row.clientUserId
		if (!ok) {
			throw new ORPCError("FORBIDDEN", { message: "You cannot access this appointment" })
		}
	}

	private async assertValidBookingInvite(enpUserId: string, plaintext: string) {
		const hash = sha256Hex(plaintext)
		const [row] = await db
			.select({
				hash: enpProfiles.bookingInviteTokenHash,
				expiresAt: enpProfiles.bookingInviteExpiresAt,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)

		const stored = row?.hash
		const exp = row?.expiresAt
		if (!stored || !exp || exp.getTime() < Date.now()) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This ENP does not have an active booking invite",
			})
		}
		const a = Buffer.from(stored, "hex")
		const b = Buffer.from(hash, "hex")
		if (a.length !== b.length || !timingSafeEqual(a, b)) {
			throw new ORPCError("BAD_REQUEST", { message: "Invalid booking invite token" })
		}
	}

	private async resolveSubOrgIdsForEnp(
		ctx: QlegalSessionContext,
		enpUserId: string
	): Promise<string[]> {
		if (ctx.userId === enpUserId && ctx.subOrgIds?.length) return ctx.subOrgIds
		const [enp] = await db
			.select({ subOrgId: enpProfiles.subOrgId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)
		return enp ? [enp.subOrgId] : []
	}

	/**
	 * Review uploads live in the client sub-org; DocOnChain provisioning reads from the ENP tenant.
	 * Copy linked meeting documents into the ENP sub-org when needed and repoint appointment rows.
	 */
	private async ensureMeetingDocumentInEnpTenant(args: {
		appointmentId: string
		enpUserId: string
		fileObjectId: string
		displayName: string
	}): Promise<string> {
		const [enp] = await db
			.select({ subOrgId: enpProfiles.subOrgId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, args.enpUserId))
			.limit(1)
		if (!enp?.subOrgId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "ENP has no organization context for document access",
			})
		}

		const [inTenant] = await db
			.select({ id: fileObjects.id })
			.from(fileObjects)
			.where(
				and(
					eq(fileObjects.id, args.fileObjectId),
					eq(fileObjects.subOrgId, enp.subOrgId),
					isNull(fileObjects.deletedAt)
				)
			)
			.limit(1)
		if (inTenant) return args.fileObjectId

		const [linked] = await db
			.select({ appointmentId: appointmentDocuments.appointmentId })
			.from(appointmentDocuments)
			.innerJoin(appointments, eq(appointments.id, appointmentDocuments.appointmentId))
			.where(
				and(
					eq(appointmentDocuments.appointmentId, args.appointmentId),
					eq(appointmentDocuments.fileObjectId, args.fileObjectId),
					eq(appointments.enpUserId, args.enpUserId)
				)
			)
			.limit(1)
		if (!linked) {
			throw new ORPCError("NOT_FOUND", {
				message: "Document is not linked to this appointment",
			})
		}

		const { fileObjectId: copiedId } = await this.files.copyReviewAttachmentToMeetingDocument({
			sourceFileId: args.fileObjectId,
			enpUserId: args.enpUserId,
			subOrgId: enp.subOrgId,
			displayName: args.displayName,
		})

		const now = new Date()
		await db
			.update(appointmentDocuments)
			.set({ fileObjectId: copiedId })
			.where(
				and(
					eq(appointmentDocuments.appointmentId, args.appointmentId),
					eq(appointmentDocuments.fileObjectId, args.fileObjectId)
				)
			)
		await db
			.update(quicksignProjects)
			.set({ documentFileObjectId: copiedId, updatedAt: now })
			.where(
				and(
					eq(quicksignProjects.enpUserId, args.enpUserId),
					eq(quicksignProjects.documentFileObjectId, args.fileObjectId)
				)
			)

		this.log.debug(
			`Copied meeting document to ENP tenant appointment=${args.appointmentId} ${args.fileObjectId.slice(0, 8)}→${copiedId.slice(0, 8)}`
		)
		return copiedId
	}

	/**
	 * Consultation REN/IEN: carry reviewed upload PDFs into the meeting Docs tab.
	 * No-ops for notarization. Dedupes by file id and sha256 so reloads never duplicate.
	 * Does not create DocOnChain / QuickSign projects.
	 */
	private async ensureConsultationMeetingDocumentsFromReview(
		appointment: typeof appointments.$inferSelect
	): Promise<void> {
		if (
			!sessionUsesVideoMeeting(appointment.sessionMode) &&
			appointment.sessionMode !== "in_person"
		)
			return

		const [review] = await db
			.select()
			.from(documentReviewRequests)
			.where(
				or(
					eq(documentReviewRequests.approvedAppointmentId, appointment.id),
					eq(documentReviewRequests.quoteAppointmentId, appointment.id)
				)
			)
			.limit(1)
		if (!review) return

		const purpose = review.appointmentPurpose ?? appointment.appointmentPurpose ?? "notarization"
		if (purpose !== "consultation") return

		const now = new Date()
		if ((appointment.appointmentPurpose ?? "notarization") !== "consultation") {
			await db
				.update(appointments)
				.set({ appointmentPurpose: "consultation", updatedAt: now })
				.where(eq(appointments.id, appointment.id))
			appointment.appointmentPurpose = "consultation"
		}

		const existing = await db
			.select({
				fileObjectId: appointmentDocuments.fileObjectId,
				sha256: fileObjects.sha256,
				purpose: fileObjects.purpose,
			})
			.from(appointmentDocuments)
			.innerJoin(fileObjects, eq(fileObjects.id, appointmentDocuments.fileObjectId))
			.where(
				and(eq(appointmentDocuments.appointmentId, appointment.id), isNull(fileObjects.deletedAt))
			)

		const existingIds = new Set(existing.map(e => e.fileObjectId))
		const existingSha = new Set(
			existing
				.filter(e => e.purpose === "appointment_attachment" || e.purpose === "qs_original")
				.map(e => e.sha256)
				.filter((sha): sha is string => typeof sha === "string" && sha.length > 0)
		)

		const reviewFiles = await db
			.select({
				fileObjectId: documentReviewRequestFiles.fileObjectId,
				displayName: documentReviewRequestFiles.displayName,
				notarizationType: documentReviewRequestFiles.notarizationType,
				feePhp: documentReviewRequestFiles.feePhp,
				feeRemarks: documentReviewRequestFiles.feeRemarks,
				edstCount: documentReviewRequestFiles.edstCount,
				edstAmountCentavos: documentReviewRequestFiles.edstAmountCentavos,
				edstAtcCode: documentReviewRequestFiles.edstAtcCode,
				enpDocumentTypeId: documentReviewRequestFiles.enpDocumentTypeId,
				sha256: fileObjects.sha256,
				s3Key: fileObjects.s3Key,
			})
			.from(documentReviewRequestFiles)
			.innerJoin(fileObjects, eq(fileObjects.id, documentReviewRequestFiles.fileObjectId))
			.where(
				and(
					eq(documentReviewRequestFiles.reviewRequestId, review.id),
					isNull(fileObjects.deletedAt),
					isNull(documentReviewRequestFiles.removedAt)
				)
			)
			.orderBy(asc(documentReviewRequestFiles.sortOrder), asc(documentReviewRequestFiles.createdAt))

		if (reviewFiles.length === 0) return

		const [enp] = await db
			.select({ subOrgId: enpProfiles.subOrgId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, appointment.enpUserId))
			.limit(1)
		if (!enp?.subOrgId) {
			this.log.warn(
				`Consultation doc sync skipped appointment=${appointment.id}: ENP has no sub-org`
			)
			return
		}

		const primaryNotarizationType =
			review.notarizationType ??
			reviewFiles.find(f => f.notarizationType)?.notarizationType ??
			appointment.notarizationType

		for (const file of reviewFiles) {
			if (existingIds.has(file.fileObjectId)) continue
			if (file.sha256 && existingSha.has(file.sha256)) continue

			const displayName =
				file.displayName?.trim() || (file.s3Key ? fileNameFromS3Key(file.s3Key) : "document.pdf")

			const { fileObjectId } = await this.files.copyReviewAttachmentToMeetingDocument({
				sourceFileId: file.fileObjectId,
				enpUserId: appointment.enpUserId,
				subOrgId: enp.subOrgId,
				displayName,
			})

			await db.insert(appointmentDocuments).values({
				appointmentId: appointment.id,
				fileObjectId,
				displayName,
				documentType: review.title,
				notarizationType: file.notarizationType ?? primaryNotarizationType,
				feePhp: typeof file.feePhp === "number" ? Math.floor(file.feePhp) : null,
				feeRemarks: file.feeRemarks ?? null,
				edstCount: normalizeEdstCount(file.edstCount),
				edstAmountCentavos: file.edstAmountCentavos ?? null,
				edstAtcCode: file.edstAtcCode ?? null,
				enpDocumentTypeId: file.enpDocumentTypeId ?? null,
				createdAt: now,
			})

			existingIds.add(fileObjectId)
			if (file.sha256) existingSha.add(file.sha256)
		}
	}

	/**
	 * Mint DocOnChain token for the uploading ENP email, create project from PDF, persist uuid on quicksign_projects.
	 * Always assigns `appointmentId` so multi-document sessions sync every instrument into the notarial book.
	 * Always persists a non-empty `documentPassword` so sealed View/Download open-password is consistent.
	 */
	private async ensureDoconchainProjectForMeetingDocument(args: {
		appointmentId: string
		enpUserId: string
		ctx: QlegalSessionContext
		sessionMode: "remote" | "in_person" | "hybrid"
		fileObjectId: string
		documentName: string
		documentType: string
		notarizationType: MeetingNotarizationType
		feePhp?: number
		documentPassword?: string
	}): Promise<string> {
		const fileObjectId = await this.ensureMeetingDocumentInEnpTenant({
			appointmentId: args.appointmentId,
			enpUserId: args.enpUserId,
			fileObjectId: args.fileObjectId,
			displayName: args.documentName,
		})

		// Prefer a DocOnChain-backed QuickSign row when duplicates exist (draft placeholder +
		// provisioned project). An unordered limit(1) can land on the UUID-less draft and race-create
		// another project, or skip password/appointment linking on the real row.
		const [existingQs] = await db
			.select({
				id: quicksignProjects.id,
				doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
				signingMode: quicksignProjects.signingMode,
				documentPassword: quicksignProjects.documentPassword,
				plotCompletedAt: quicksignProjects.plotCompletedAt,
				appointmentId: quicksignProjects.appointmentId,
				notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
				status: quicksignProjects.status,
			})
			.from(quicksignProjects)
			.where(
				and(
					eq(quicksignProjects.enpUserId, args.enpUserId),
					eq(quicksignProjects.documentFileObjectId, fileObjectId)
				)
			)
			.orderBy(
				desc(sql`(${quicksignProjects.doconchainProjectUuid} is not null)`),
				desc(sql`(${quicksignProjects.signingProvider} is not null)`),
				desc(quicksignProjects.updatedAt)
			)
			.limit(1)

		const [linkedReview] = await db
			.select({ signingMode: documentReviewRequests.signingMode })
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.approvedAppointmentId, args.appointmentId))
			.limit(1)
		const perFile = await reviewFileSigningModeForAppointmentFile(args.appointmentId, fileObjectId)
		// Prefer SHA-matched review tags over a stale quicksign row — existingQs.signingMode
		// previously won and locked swapped pre_signed/live modes from positional bootstrap.
		const signingMode = resolveQuicksignSigningModeFromReview(
			perFile.mode ??
				existingQs?.signingMode ??
				(perFile.mixed ? null : linkedReview?.signingMode) ??
				null,
			args.notarizationType
		)
		const isPreSigned = signingMode === "pre_signed"

		// qsign default: the ceremony runs in-app, so no DocOnChain project (or document
		// password) is created. Rows a DocOnChain project already backs keep the legacy flow.
		if (
			defaultSigningProviderForNewProjects() === "qsign" &&
			!existingQs?.doconchainProjectUuid?.trim()
		) {
			const now = new Date()
			const qsDescription = meetingQuickSignDescription(args.documentType, args.feePhp)
			if (existingQs) {
				await db
					.update(quicksignProjects)
					.set({
						signingProvider: "qsign",
						appointmentId: args.appointmentId,
						title: args.documentName,
						description: qsDescription,
						signingMode,
						status: existingQs.status === "draft" ? "pending_signatures" : existingQs.status,
						updatedAt: now,
					})
					.where(eq(quicksignProjects.id, existingQs.id))
				// Drop leftover null-provider bootstrap drafts for the same file so
				// listAttachments cannot keep returning "Needs setup" after Set up signing.
				await db
					.delete(quicksignProjects)
					.where(
						and(
							eq(quicksignProjects.enpUserId, args.enpUserId),
							eq(quicksignProjects.documentFileObjectId, fileObjectId),
							ne(quicksignProjects.id, existingQs.id),
							isNull(quicksignProjects.signingProvider),
							eq(quicksignProjects.status, "draft"),
							isNull(quicksignProjects.doconchainProjectUuid)
						)
					)
				return fileObjectId
			}
			await db.insert(quicksignProjects).values({
				enpUserId: args.enpUserId,
				documentFileObjectId: fileObjectId,
				title: args.documentName,
				description: qsDescription,
				status: "pending_signatures",
				signingMode,
				signingProvider: "qsign",
				plotCompletedAt: null,
				appointmentId: args.appointmentId,
				expiresAt: new Date(now.getTime() + 14 * 86400000),
				createdAt: now,
				updatedAt: now,
			})
			return fileObjectId
		}

		let recreateMissingPassword = false
		if (existingQs?.doconchainProjectUuid?.trim()) {
			const passwordAction = decideMeetingDcPasswordAction(existingQs)
			const needsAppointmentLink = existingQs.appointmentId !== args.appointmentId
			const needsSigningModeHeal =
				Boolean(perFile.mode) &&
				Boolean(existingQs.signingMode) &&
				existingQs.signingMode !== perFile.mode &&
				!existingQs.plotCompletedAt

			if (passwordAction.action === "fail") {
				this.log.error(
					`Meeting DC project missing document_password after seal file=${fileObjectId} — sealed PDF opens without a password`
				)
				throw new ORPCError("BAD_REQUEST", {
					message:
						"This document’s DocOnChain project was created without an open-password, so the sealed PDF cannot be password-protected. Start a new DocOnChain project for this file before notarizing again.",
				})
			}

			if (passwordAction.action === "recreate") {
				recreateMissingPassword = true
				this.log.warn(
					`Meeting DC project missing document_password (${passwordAction.reason}) — recreating file=${fileObjectId}`
				)
			} else {
				if (needsAppointmentLink || needsSigningModeHeal) {
					await db
						.update(quicksignProjects)
						.set({
							...(needsAppointmentLink ? { appointmentId: args.appointmentId } : {}),
							...(needsSigningModeHeal && perFile.mode ? { signingMode: perFile.mode } : {}),
							updatedAt: new Date(),
						})
						.where(eq(quicksignProjects.id, existingQs.id))
				}
				return fileObjectId
			}
		}

		const subOrgIds = await this.resolveSubOrgIdsForEnp(args.ctx, args.enpUserId)

		try {
			let uuid = recreateMissingPassword ? undefined : existingQs?.doconchainProjectUuid?.trim()
			let documentPassword =
				existingQs?.documentPassword?.trim() ||
				resolveDoconchainDocumentPassword(args.documentPassword)
			if (!uuid) {
				const created = await createDoconchainProjectWithEnbStamp(
					this.registry,
					this.doconchainProvision,
					{
						enpUserId: args.enpUserId,
						subOrgIds,
						sessionMode: args.sessionMode,
						fileObjectId,
						documentName: args.documentName,
						logContext: "meeting.upload",
						stampLayout: isPreSigned ? "presigned" : "live",
						signingMode: isPreSigned ? "pre_signed" : "live",
						appointmentId: args.appointmentId,
						creatorAsViewer: false,
						documentPassword,
					}
				)
				uuid = created.uuid
				documentPassword = created.documentPassword
			}

			if (!documentPassword?.trim()) {
				throw new Error("DocOnChain project create returned an empty document_password")
			}

			const now = new Date()
			const qsDescription = meetingQuickSignDescription(args.documentType, args.feePhp)
			if (existingQs) {
				if (recreateMissingPassword) {
					await db
						.update(quicksignProjects)
						.set({
							doconchainProjectUuid: uuid,
							documentPassword,
							appointmentId: args.appointmentId,
							title: args.documentName,
							description: qsDescription,
							signingMode,
							status: "draft",
							plotCompletedAt: null,
							notarizedFileObjectId: null,
							updatedAt: now,
						})
						.where(eq(quicksignProjects.id, existingQs.id))
					return fileObjectId
				}

				const [updated] = await db
					.update(quicksignProjects)
					.set({
						doconchainProjectUuid: uuid,
						documentPassword,
						appointmentId: args.appointmentId,
						title: args.documentName,
						description: qsDescription,
						signingMode,
						status: "draft",
						plotCompletedAt: null,
						updatedAt: now,
					})
					.where(
						and(
							eq(quicksignProjects.id, existingQs.id),
							isNull(quicksignProjects.doconchainProjectUuid)
						)
					)
					.returning({
						id: quicksignProjects.id,
						documentPassword: quicksignProjects.documentPassword,
					})
				if (!updated) {
					// Concurrent writer attached the UUID — ensure that row has a password too.
					const [winner] = await db
						.select({
							documentPassword: quicksignProjects.documentPassword,
							plotCompletedAt: quicksignProjects.plotCompletedAt,
							notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
							status: quicksignProjects.status,
						})
						.from(quicksignProjects)
						.where(eq(quicksignProjects.id, existingQs.id))
						.limit(1)
					const winnerAction = decideMeetingDcPasswordAction(winner ?? {})
					if (winnerAction.action === "reuse") return fileObjectId
					if (winnerAction.action === "fail") {
						throw new ORPCError("BAD_REQUEST", {
							message:
								"This document’s DocOnChain project was created without an open-password, so the sealed PDF cannot be password-protected. Start a new DocOnChain project for this file before notarizing again.",
						})
					}
					const repaired = await createDoconchainProjectWithEnbStamp(
						this.registry,
						this.doconchainProvision,
						{
							enpUserId: args.enpUserId,
							subOrgIds,
							sessionMode: args.sessionMode,
							fileObjectId,
							documentName: args.documentName,
							logContext: "meeting.upload",
							stampLayout: isPreSigned ? "presigned" : "live",
							signingMode: isPreSigned ? "pre_signed" : "live",
							appointmentId: args.appointmentId,
							creatorAsViewer: false,
							documentPassword: resolveDoconchainDocumentPassword(args.documentPassword),
						}
					)
					await db
						.update(quicksignProjects)
						.set({
							doconchainProjectUuid: repaired.uuid,
							documentPassword: repaired.documentPassword,
							appointmentId: args.appointmentId,
							title: args.documentName,
							description: qsDescription,
							signingMode,
							status: "draft",
							plotCompletedAt: null,
							notarizedFileObjectId: null,
							updatedAt: new Date(),
						})
						.where(eq(quicksignProjects.id, existingQs.id))
					return fileObjectId
				}
				return fileObjectId
			}

			await db.insert(quicksignProjects).values({
				enpUserId: args.enpUserId,
				documentFileObjectId: fileObjectId,
				title: args.documentName,
				description: qsDescription,
				status: "draft",
				signingMode,
				doconchainProjectUuid: uuid,
				documentPassword,
				plotCompletedAt: null,
				appointmentId: args.appointmentId,
				expiresAt: new Date(now.getTime() + 14 * 86400000),
				createdAt: now,
				updatedAt: now,
			})
			return fileObjectId
		} catch (e) {
			if (e instanceof ORPCError) throw e
			const msg = e instanceof Error ? e.message : String(e)
			this.log.error(`meeting DocOnChain project failed file=${fileObjectId}: ${msg}`)
			throw new ORPCError("BAD_REQUEST", {
				message: `Could not create DocOnChain project: ${msg.slice(0, 280)}`,
			})
		}
	}

	private async assertEnpInSessionForMeetingDocument(
		ctx: QlegalSessionContext,
		appointmentId: string
	): Promise<typeof appointments.$inferSelect> {
		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		if (row.enpUserId !== ctx.userId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the ENP for this appointment may manage session documents",
			})
		}
		if (row.status !== "in_session") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Documents can only be changed while the meeting is in session",
			})
		}
		return row
	}

	private async assertEnpMeetingDocumentFile(enpUserId: string, fileId: string) {
		const [file] = await db
			.select({ id: fileObjects.id })
			.from(fileObjects)
			.where(
				and(
					eq(fileObjects.id, fileId),
					eq(fileObjects.ownerUserId, enpUserId),
					eq(fileObjects.purpose, "appointment_attachment"),
					isNull(fileObjects.deletedAt)
				)
			)
			.limit(1)
		if (!file) {
			throw new ORPCError("BAD_REQUEST", {
				message: "File is missing, not owned by you, or not marked as an appointment attachment",
			})
		}
	}

	private async hasBookingAttachments(appointmentId: string): Promise<boolean> {
		const [row] = await db
			.select({ total: count() })
			.from(appointmentDocuments)
			.innerJoin(fileObjects, eq(fileObjects.id, appointmentDocuments.fileObjectId))
			.where(
				and(
					eq(appointmentDocuments.appointmentId, appointmentId),
					eq(fileObjects.purpose, "appointment_attachment"),
					isNull(fileObjects.deletedAt)
				)
			)
		return Number(row?.total ?? 0) > 0
	}

	private async assertAppointmentFiles(clientUserId: string, fileIds: string[]) {
		const rows = await db
			.select({ id: fileObjects.id })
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
	}

	private async shapeMany(
		rows: (typeof appointments.$inferSelect)[],
		opts?: { viewerUserId?: string }
	): Promise<Appointment[]> {
		if (!rows.length) return []

		const userIds = [...new Set(rows.flatMap(r => [r.clientUserId, r.enpUserId]))]
		const names = await this.loadDisplayNames(userIds)
		const viewerInviteByAppointmentId = new Map<
			string,
			{
				intendedRole: "principal" | "witness" | null
				appearanceMode: "in_person" | "remote" | null
			}
		>()
		if (opts?.viewerUserId) {
			const invites = await listGuestInvitesForUser(opts.viewerUserId)
			for (const invite of invites) {
				viewerInviteByAppointmentId.set(invite.appointmentId, {
					intendedRole: invite.intendedRole,
					appearanceMode: invite.appearanceMode,
				})
			}
		}

		const ids = rows.map(r => r.id)
		const counts =
			ids.length === 0
				? []
				: await db
						.select({
							appointmentId: appointmentDocuments.appointmentId,
							n: count(appointmentDocuments.fileObjectId),
						})
						.from(appointmentDocuments)
						.where(inArray(appointmentDocuments.appointmentId, ids))
						.groupBy(appointmentDocuments.appointmentId)

		const countMap = new Map(counts.map(c => [c.appointmentId, c.n]))

		const feeTotals =
			ids.length === 0
				? []
				: await db
						.select({
							appointmentId: appointmentDocuments.appointmentId,
							total: sql<number>`coalesce(sum(${appointmentDocuments.feePhp}), 0)`,
						})
						.from(appointmentDocuments)
						.where(inArray(appointmentDocuments.appointmentId, ids))
						.groupBy(appointmentDocuments.appointmentId)

		const feeTotalMap = new Map(
			feeTotals.map(row => [row.appointmentId, Math.max(0, Math.floor(Number(row.total) || 0))])
		)

		const clientIds = [...new Set(rows.map(row => row.clientUserId))]
		const [reviewExternalFees, clientPhoneRows, enpPhoneRows] = await Promise.all([
			db
				.select({
					approvedAppointmentId: documentReviewRequests.approvedAppointmentId,
					quoteAppointmentId: documentReviewRequests.quoteAppointmentId,
					quoteExternalPaidFeePhp: documentReviewRequests.quoteExternalPaidFeePhp,
					quoteFeePhp: documentReviewRequests.quoteFeePhp,
					clientPhoneE164: documentReviewRequests.clientPhoneE164,
				})
				.from(documentReviewRequests)
				.where(
					or(
						inArray(documentReviewRequests.approvedAppointmentId, ids),
						inArray(documentReviewRequests.quoteAppointmentId, ids)
					)
				),
			db
				.select({
					userId: clientProfiles.userId,
					phoneE164: clientProfiles.phoneE164,
				})
				.from(clientProfiles)
				.where(inArray(clientProfiles.userId, clientIds)),
			db
				.select({
					userId: enpProfiles.userId,
					phoneE164: enpProfiles.phoneE164,
				})
				.from(enpProfiles)
				.where(inArray(enpProfiles.userId, clientIds)),
		])
		const reviewFeeByAppointmentId = new Map<string, number>()
		const reviewQuoteFeeByAppointmentId = new Map<string, number>()
		const reviewPhoneByAppointmentId = new Map<string, string>()
		for (const review of reviewExternalFees) {
			const fee = review.quoteExternalPaidFeePhp
			if (typeof fee === "number" && fee > 0) {
				if (review.approvedAppointmentId)
					reviewFeeByAppointmentId.set(review.approvedAppointmentId, fee)
				if (review.quoteAppointmentId) reviewFeeByAppointmentId.set(review.quoteAppointmentId, fee)
			}
			const quoteFee =
				typeof review.quoteFeePhp === "number" && review.quoteFeePhp > 0
					? Math.floor(review.quoteFeePhp)
					: 0
			if (quoteFee > 0) {
				if (review.approvedAppointmentId)
					reviewQuoteFeeByAppointmentId.set(review.approvedAppointmentId, quoteFee)
				if (review.quoteAppointmentId)
					reviewQuoteFeeByAppointmentId.set(review.quoteAppointmentId, quoteFee)
			}
			const phone = review.clientPhoneE164?.trim()
			if (!phone) continue
			if (review.approvedAppointmentId)
				reviewPhoneByAppointmentId.set(review.approvedAppointmentId, phone)
			if (review.quoteAppointmentId)
				reviewPhoneByAppointmentId.set(review.quoteAppointmentId, phone)
		}
		const profilePhoneByUserId = new Map<string, string>()
		for (const row of enpPhoneRows) {
			const phone = row.phoneE164?.trim()
			if (phone) profilePhoneByUserId.set(row.userId, phone)
		}
		for (const row of clientPhoneRows) {
			const phone = row.phoneE164?.trim()
			if (phone) profilePhoneByUserId.set(row.userId, phone)
		}

		const refundStatusMap = await this.loadLatestRefundRequestStatusByAppointmentId(ids)
		const releasedCreditMap = await loadReleasedPaymentCreditsByAppointmentIds(ids)
		const appliedSavedCreditMap = await loadAppliedSavedPaymentCreditsByAppointmentIds(ids)
		const reassignmentProposalMap = await this.loadActiveReassignmentProposalByAppointmentId(ids)
		const meetingEndsAtMap = await this.loadMeetingEndsAtByAppointmentId(ids)

		const childAppointmentRows =
			ids.length > 0
				? await db
						.select({
							id: appointments.id,
							parentAppointmentId: appointments.parentAppointmentId,
							scheduledAt: appointments.scheduledAt,
							status: appointments.status,
						})
						.from(appointments)
						.where(
							and(
								inArray(appointments.parentAppointmentId, ids),
								inArray(appointments.status, ["confirmed", "in_session"])
							)
						)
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

		const signingLookupIds = [...ids, ...[...childIdsByParent.values()].flat()]
		const uniqueSigningLookupIds = [...new Set(signingLookupIds)]
		const msrRowsForSignedFlags =
			uniqueSigningLookupIds.length > 0
				? await db
						.select({
							appointmentId: meetingSignatureRequests.appointmentId,
							signerRole: meetingSignatureRequests.signerRole,
							status: meetingSignatureRequests.status,
							documentFileObjectId: meetingSignatureRequests.documentFileObjectId,
							signingOrder: meetingSignatureRequests.signingOrder,
						})
						.from(meetingSignatureRequests)
						.where(inArray(meetingSignatureRequests.appointmentId, uniqueSigningLookupIds))
						.orderBy(asc(meetingSignatureRequests.signingOrder))
				: []
		const msrRowsByAppointmentId = new Map<
			string,
			Array<{
				signerRole: string
				status: string
				documentFileObjectId: string
				signingOrder: number
			}>
		>()
		for (const msr of msrRowsForSignedFlags) {
			const bucket = msrRowsByAppointmentId.get(msr.appointmentId) ?? []
			bucket.push({
				signerRole: msr.signerRole,
				status: msr.status,
				documentFileObjectId: msr.documentFileObjectId,
				signingOrder: msr.signingOrder,
			})
			msrRowsByAppointmentId.set(msr.appointmentId, bucket)
		}

		const enpIds = [...new Set(rows.map(row => row.enpUserId).filter(Boolean))]
		const policyByEnpId = new Map<string, string>()
		if (enpIds.length > 0) {
			const policyRows = await db
				.select({
					userId: enpProfiles.userId,
					paymentCancellationPolicy: enpProfiles.paymentCancellationPolicy,
				})
				.from(enpProfiles)
				.where(inArray(enpProfiles.userId, enpIds))
			for (const policyRow of policyRows) {
				const text = policyRow.paymentCancellationPolicy?.trim()
				if (text) policyByEnpId.set(policyRow.userId, text)
			}
		}

		const lead = env.APPOINTMENT_SESSION_LEAD_MINUTES
		const now = new Date()

		return rows.map(row => {
			const clientName = names.get(row.clientUserId) ?? "Client"
			const enpName = names.get(row.enpUserId) ?? "ENP"
			const canStart = computeCanStart({
				status: row.status,
				scheduledAt: row.scheduledAt,
				durationMinutes: row.durationMinutes,
				now,
				leadMinutes: lead,
				appointmentPurpose: row.appointmentPurpose,
			})
			const viewerId = opts?.viewerUserId
			const inviteMeta = viewerId ? viewerInviteByAppointmentId.get(row.id) : undefined
			const viewerIsGuestInvitee = Boolean(
				inviteMeta && viewerId && viewerId !== row.clientUserId && viewerId !== row.enpUserId
			)
			const childIds = childIdsByParent.get(row.id) ?? []
			const slots = (row.sessionSignerSlots ?? []) as SessionSignerSlot[]
			const msrForSignedFlags = [
				...(msrRowsByAppointmentId.get(row.id) ?? []),
				...childIds.flatMap(childId => msrRowsByAppointmentId.get(childId) ?? []),
			]
			const sessionSignerSlotSigned =
				slots.length > 0 && msrForSignedFlags.length > 0
					? sessionSignerSlotsSignedFlags(slots, msrForSignedFlags)
					: []
			return {
				id: row.id,
				clientId: row.clientUserId,
				clientName,
				clientPhone:
					reviewPhoneByAppointmentId.get(row.id) ??
					profilePhoneByUserId.get(row.clientUserId) ??
					null,
				enpId: row.enpUserId,
				enpName,
				paymentCancellationPolicy: policyByEnpId.get(row.enpUserId) ?? null,
				title: row.title,
				description: row.description,
				status: row.status,
				scheduledAt: row.scheduledAt.toISOString(),
				durationMinutes: row.durationMinutes,
				location: row.location,
				isVirtual: sessionUsesVideoMeeting(row.sessionMode),
				meetingUrl: row.meetingUrl,
				notes: row.notes,
				notarizationType: row.notarizationType,
				sessionMode: row.sessionMode,
				appointmentPurpose: row.appointmentPurpose ?? "notarization",
				kind: row.kind,
				clientAppearanceMode: resolveClientAppearanceModeForSession({
					sessionMode: row.sessionMode,
					preferred: row.clientAppearanceMode,
				}),
				enpAppearanceMode: row.sessionMode === "hybrid" ? (row.enpAppearanceMode ?? null) : null,
				clientRecordingRequested: row.clientRecordingRequested ?? false,
				enpRecordingRequested: row.enpRecordingRequested ?? false,
				declineReason: row.declineReason,
				cancelledBy: row.cancelledBy ?? null,
				cancelReasonCode: row.cancelReasonCode ?? null,
				quoteSentAt: row.quoteSentAt?.toISOString() ?? null,
				quoteExpiresAt: row.quoteExpiresAt?.toISOString() ?? null,
				quoteVatApplied: row.quoteVatApplied,
				quoteNotes: row.quoteNotes,
				quoteSecretaryName: row.quoteSecretaryName,
				quoteSecretaryPhone: row.quoteSecretaryPhone,
				quoteExternalPaidFeePhp:
					typeof row.quoteExternalPaidFeePhp === "number" && row.quoteExternalPaidFeePhp > 0
						? row.quoteExternalPaidFeePhp
						: (reviewFeeByAppointmentId.get(row.id) ?? null),
				quoteBillingCompanyId: row.quoteBillingCompanyId ?? null,
				quotePaymentChannel: row.quotePaymentChannel ?? null,
				quoteTotalPhp:
					row.quoteSentAt !== null
						? resolveAppointmentListQuoteTotalPhp({
								docsFeePhp: feeTotalMap.get(row.id) ?? 0,
								reviewQuoteFeePhp: reviewQuoteFeeByAppointmentId.get(row.id) ?? 0,
							})
						: null,
				bookingPaymentMethod: row.bookingPaymentMethod ?? null,
				confirmedAt: row.confirmedAt?.toISOString() ?? null,
				rescheduledAt: row.rescheduledAt?.toISOString() ?? null,
				detailsReviewedAt: row.detailsReviewedAt?.toISOString() ?? null,
				hybridClientLinkSentAt: row.hybridClientLinkSentAt?.toISOString() ?? null,
				documentsCount: countMap.get(row.id) ?? 0,
				canStart,
				canRejoin: computeCanRejoin(row.status),
				enbSigningStatus: row.enbSigningStatus,
				enbSigningStartedAt: row.enbSigningStartedAt?.toISOString() ?? null,
				enbSigningCompletedAt: row.enbSigningCompletedAt?.toISOString() ?? null,
				refundRequestStatus: refundStatusMap.get(row.id) ?? null,
				releasedPaymentCredit: releasedCreditMap.get(row.id) ?? null,
				appliedSavedPaymentCredit: appliedSavedCreditMap.get(row.id) ?? null,
				activeReassignmentProposal: reassignmentProposalMap.get(row.id) ?? null,
				meetingEndsAt: meetingEndsAtMap.get(row.id) ?? null,
				expectedSessionSignerCount: row.expectedSessionSignerCount ?? 2,
				sessionSignerRoles: row.sessionSignerRoles ?? ["enp", "principal"],
				sessionSignerSlots: slots,
				sessionSignerSlotSigned,
				signerAdmissionMode: row.signerAdmissionMode ?? "shared_room",
				parentAppointmentId: row.parentAppointmentId ?? null,
				childAppointmentIds: childIds,
				viewerIsGuestInvitee,
				viewerInviteRole: viewerIsGuestInvitee ? (inviteMeta?.intendedRole ?? null) : null,
				viewerAppearanceMode: viewerIsGuestInvitee ? (inviteMeta?.appearanceMode ?? null) : null,
				createdAt: row.createdAt,
				updatedAt: row.updatedAt,
			}
		})
	}

	private async loadLatestRefundRequestStatusByAppointmentId(
		appointmentIds: string[]
	): Promise<Map<string, (typeof paymentRefundRequests.$inferSelect)["status"]>> {
		if (!appointmentIds.length) return new Map()

		const rows = await db
			.select({
				appointmentId: paymentRefundRequests.appointmentId,
				status: paymentRefundRequests.status,
			})
			.from(paymentRefundRequests)
			.where(
				and(
					inArray(paymentRefundRequests.appointmentId, appointmentIds),
					isNotNull(paymentRefundRequests.appointmentId)
				)
			)
			.orderBy(desc(paymentRefundRequests.createdAt))

		const map = new Map<string, (typeof paymentRefundRequests.$inferSelect)["status"]>()
		for (const row of rows) {
			if (!row.appointmentId || map.has(row.appointmentId)) continue
			map.set(row.appointmentId, row.status)
		}
		return map
	}

	/**
	 * Latest live meeting end per appointment (`session_rooms.meeting_ends_at`), which REN
	 * extensions push forward. Lets list rows keep "Join" open for an extended session instead
	 * of closing at the booked end. Null where no room has recorded an end.
	 */
	private async loadMeetingEndsAtByAppointmentId(
		appointmentIds: string[]
	): Promise<Map<string, string>> {
		const map = new Map<string, string>()
		if (!appointmentIds.length) return map

		const rows = await db
			.select({
				appointmentId: sessionRooms.appointmentId,
				meetingEndsAt: sessionRooms.meetingEndsAt,
			})
			.from(sessionRooms)
			.where(inArray(sessionRooms.appointmentId, appointmentIds))

		const latest = new Map<string, Date>()
		for (const row of rows) {
			if (!row.appointmentId || !row.meetingEndsAt) continue
			const prev = latest.get(row.appointmentId)
			if (!prev || row.meetingEndsAt > prev) latest.set(row.appointmentId, row.meetingEndsAt)
		}
		for (const [id, at] of latest) map.set(id, at.toISOString())
		return map
	}

	private async loadActiveReassignmentProposalByAppointmentId(
		appointmentIds: string[]
	): Promise<Map<string, AppointmentReassignmentProposal>> {
		if (!appointmentIds.length) return new Map()

		const rows = await db
			.select()
			.from(appointmentReassignmentProposals)
			.where(
				and(
					inArray(appointmentReassignmentProposals.appointmentId, appointmentIds),
					eq(appointmentReassignmentProposals.status, "pending")
				)
			)
			.orderBy(desc(appointmentReassignmentProposals.createdAt))

		const userIds = [
			...new Set(rows.flatMap(row => [row.originalEnpUserId, row.proposedEnpUserId])),
		]
		const names = await this.loadDisplayNames(userIds)
		const map = new Map<string, AppointmentReassignmentProposal>()
		for (const row of rows) {
			if (map.has(row.appointmentId)) continue
			map.set(row.appointmentId, {
				id: row.id,
				appointmentId: row.appointmentId,
				originalEnpUserId: row.originalEnpUserId,
				originalEnpName: names.get(row.originalEnpUserId) ?? "Original ENP",
				proposedEnpUserId: row.proposedEnpUserId,
				proposedEnpName: names.get(row.proposedEnpUserId) ?? "Replacement ENP",
				status: row.status,
				secretaryNote: row.secretaryNote ?? null,
				clientDecisionReason: row.clientDecisionReason ?? null,
				acceptedReplacementAppointmentId: row.acceptedReplacementAppointmentId ?? null,
				decidedAt: row.decidedAt?.toISOString() ?? null,
				expiresAt: row.expiresAt?.toISOString() ?? null,
				createdAt: row.createdAt.toISOString(),
				updatedAt: row.updatedAt.toISOString(),
			})
		}
		return map
	}

	private async loadDisplayNames(userIds: string[]): Promise<Map<string, string>> {
		const map = new Map<string, string>()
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
}

function splitCityProvince(raw: string | null | undefined): [string, string] {
	if (!raw) return ["", ""]
	const parts = raw.split(",").map(s => s.trim())
	if (parts.length >= 2) return [parts[0]!, parts.slice(1).join(", ")]
	return [raw.trim(), ""]
}
