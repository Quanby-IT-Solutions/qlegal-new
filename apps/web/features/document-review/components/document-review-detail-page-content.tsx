"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import {
	ArrowLeft01Icon,
	BubbleChatIcon,
	Delete02Icon,
	Note01Icon,
	PlayIcon,
	RepeatIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import {
	CTC_STAGE_LABELS,
	documentNotarizationModeLabel,
	nonEnpSessionSignerSlots,
	quoteRequiresClientPayment,
	sessionUsesVideoMeeting,
	type BookingQuotePaymentStatus,
	type DocumentReviewRequest,
	type UserProfile,
} from "@repo/contracts"

import { EmptyState, ErrorState } from "@/core/components/shared-states"
import { Alert, AlertDescription } from "@/core/components/ui/alert"
import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@/core/components/ui/tooltip"
import { useIsMobile } from "@/core/hooks/use-mobile"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { cn } from "@/core/lib/utils"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	useAppointmentQuery,
	useBookingQuotePaymentStatusQuery,
} from "@/features/appointments/api/appointments.hooks"
import { useEnpAnchorStatusQuery } from "@/features/appointments/api/session-presence.hooks"
import { AppointmentEnpChangeRequestPanel } from "@/features/appointments/components/appointment-enp-change-request-panel"
import { AppointmentPaymentReceiptDisclosure } from "@/features/appointments/components/appointment-payment-receipt-disclosure"
import { ClientCancelAppointmentButton } from "@/features/appointments/components/client-cancel-appointment-button"
import { EnpCancelAppointmentButton } from "@/features/appointments/components/enp-cancel-appointment-button"
import { ExternalPaidQuoteStatement } from "@/features/appointments/components/external-paid-quote-statement"
import { ExternalPaymentReviewCard } from "@/features/appointments/components/external-payment-review-card"
import { HybridSignerSetupCard } from "@/features/appointments/components/hybrid-signer-setup-card"
import { DocumentPreviewWithKycPanel } from "@/features/appointments/components/meeting/document-preview-with-kyc-dialog"
import {
	QuotePaymentCountdown,
	quotePaymentTimerPaused,
} from "@/features/appointments/components/quote-payment-countdown"
import { QuotePaymentDeadlineControl } from "@/features/appointments/components/quote-payment-deadline-control"
import { canClientCancelAppointment } from "@/features/appointments/lib/can-client-cancel-appointment"
import {
	announceExternalPaymentRejected,
	forgetExternalPaymentRejection,
} from "@/features/appointments/lib/external-payment-rejection-toast"
import {
	buildIenSignHref,
	viewerIsHybridIenBookingClient,
} from "@/features/appointments/lib/meeting-access"
import { notarizationCompleteBlocksCancel } from "@/features/appointments/lib/meeting-client-no-show"
import {
	availableDocumentsHref,
	enpShouldLeaveOpenPoolDetail,
} from "@/features/available-documents/lib/available-documents-route"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	ClientIenSignActions,
	documentMatchesActiveSigning,
	resolveActiveIenSigningForLiveSign,
} from "@/features/document-review/components/client-ien-sign-actions"
import {
	useSessionStartBlockedByEdst,
	useSessionStartBlockedByUnreviewedDetails,
} from "@/features/edst/api/edst.hooks"
import { EdstDetailsCard } from "@/features/edst/components/edst-details-card"
import {
	EDST_SESSION_START_BLOCKED_TITLE,
	VIEW_DETAILS_REVIEW_REQUIRED_TITLE,
} from "@/features/edst/lib/edst-session-start-gate"
import { DmPeerChatSheet } from "@/features/messages/components/dm-peer-chat-sheet"
import { DmPeerUnreadBadge } from "@/features/messages/components/dm-peer-unread-badge"
import { NotarizedDocumentCard } from "@/features/notary-directory/components/notarized-document-card"
import { NotarialCredentialsRequiredDialog } from "@/features/profile/components/notarial-credentials-required-dialog"
import { needsNotarialCredentialsForQuote } from "@/features/profile/lib/notarial-credentials-gate"
import { QuicksignNotarizedPdfActions } from "@/features/quicksign/components/quicksign-notarized-pdf-actions"
import { useRefetchOnSocketReconnect } from "@/features/realtime/hooks/use-refetch-on-socket-reconnect"
import { shouldApplyRealtimeEvent } from "@/features/realtime/lib/realtime-event-guard"
import { NextStepBanner } from "@/features/session-flow/components/next-step-banner"
import { SessionProgressIndicator } from "@/features/session-flow/components/session-progress-indicator"
import {
	CERTIFY_CTC_ACTION,
	clientReviewNextStep,
	CONFIRM_NOTARIAL_BOOK_ACTION,
	enpReviewNextStep,
	OPEN_QCHAT_ACTION,
	PAY_CTC_FEE_ACTION,
	VERIFY_PRESENCE_AND_SIGN_ACTION,
	type NextStep,
} from "@/features/session-flow/lib/next-step-guidance"
import {
	SESSION_PROGRESS_SIGNING_INDEX,
	sessionProgressIndex,
	sessionProgressStep,
	sessionProgressTone,
	shouldShowSessionProgress,
	type SessionProgressViewer,
} from "@/features/session-flow/lib/session-progress"

import {
	useCancelDocumentReviewRequestMutation,
	useClaimDocumentReviewRequestMutation,
	useDocumentReviewClientKycIdQuery,
	useDocumentReviewRequestQuery,
	useStartCtcCertificationMutation,
} from "../api/document-review.hooks"
import { appointmentPathAfterQuoteSent } from "../lib/appointment-path-after-quote-sent"
import { assignedEnpRoleLabel } from "../lib/client-enp-decision"
import { formatClientRequestedTime } from "../lib/client-requested-time"
import {
	formatBytes,
	formatSlotIso,
	REVIEW_STATUS_VARIANT,
	reviewStatusLabel,
} from "../lib/constants"
import { formatConsultationDurationLabel } from "../lib/consultation-duration"
import { deriveCtcPaymentUi } from "../lib/ctc-payment-ui-status"
import {
	DOCUMENT_REVIEW_CLAIM_AND_QUOTE_PARAM,
	documentReviewClaimAndQuoteRequested,
	documentReviewClaimTokenFrom,
} from "../lib/document-review-claim-link"
import { renRecordingSummary, requestTotalPhp } from "../lib/enp-quote-sent-summary"
import { prepareReviewQuicksignSession } from "../lib/launch-review-quicksign"
import {
	formatSignerScheduleLabel,
	isSharedRenSignerSchedule,
	resolveReviewSessionSignerSlots,
	roleLabelForSignerSchedule,
} from "../lib/ren-signer-meeting-schedules"
import { reviewIsReadyForEnpIenSession } from "../lib/review-is-ready-for-enp-ien-session"
import { reviewPageStatusLabel } from "../lib/review-page-status"
import { sendQuoteHref } from "../lib/send-quote-href"
import {
	MIXED_REQUESTER_ONLY_CLIENT_NOTE,
	REQUESTER_ONLY_CLIENT_INSTRUCTION,
	uploaderRequesterOnlyScope,
} from "../lib/uploader-requester-only"
import { shouldShowSessionRecord } from "../lib/session-record"
import { CollapsibleDocumentPreview } from "./collapsible-document-preview"
import { ConsultationScheduleSummary } from "./consultation-schedule-summary"
import { ContactDetailsCard } from "./contact-details-card"
import {
	CTC_PREVIEW_LOCKED_NOTE,
	CTC_UNCERTIFIED_PREVIEW_NOTE,
	CtcCertifiedCopyButton,
	ctcLocksPrincipalDocuments,
} from "./ctc-certified-copy"
import { CtcDecisionPanel } from "./ctc-decision-panel"
import { CtcPaymentSection, scrollToCtcPaymentSection } from "./ctc-payment-section"
import { DocumentReviewClaimShare } from "./document-review-claim-share"
import { DocumentReviewDetailSkeleton } from "./document-review-detail-skeleton"
import { DocumentReviewQuoteDialog } from "./document-review-quote-dialog"
import { HybridSetupPanel } from "./hybrid-setup-panel"
import { IenSessionLaunchDialog } from "./ien-session-launch-dialog"
import { MarketplaceOfferCountdown } from "./marketplace-offer-countdown"
import { ClientIenApprovedMobile } from "./mobile/client-ien-approved-mobile"
import {
	EnpClientIdCard,
	EnpDirectPaymentCard,
	EnpQuoteSentMobileDock,
	EnpQuoteSentStatusCard,
	EnpSessionDetailsCard,
	EnpSigningPartiesCards,
} from "./mobile/enp-quote-sent-mobile"
import { MobileDocumentPreviewCard } from "./mobile/mobile-document-preview-card"
import {
	MobileTransactionActionBar,
	MobileTransactionActionBarSpacer,
} from "./mobile/mobile-transaction-action-bar"
import { MobileTransactionSummaryCard } from "./mobile/mobile-transaction-summary-card"
import { NotarizationModeRow, WaitingQuoteCard } from "./mobile/waiting-quote-card"
import { PublicPoolCancelDialog, type PublicPoolCancelAction } from "./public-pool-cancel-dialog"
import { RejectReviewDialog } from "./reject-review-dialog"
import { LAST_REVIEW_FILE_REMOVE_HINT, RemoveReviewFileButton } from "./remove-review-file-button"
import { clientCanReplaceReviewFiles, ReplaceReviewFileButton } from "./replace-review-file-button"
import {
	DOCUMENT_REVIEW_REPLACE_ADVISORY,
	ReplaceReviewFileVersionButton,
} from "./replace-review-file-version-button"
import { SendReviewQuoteDialog } from "./send-review-quote-dialog"
import { SessionRecord } from "./session-record"
import { SigningPartyStatusList } from "./signing-party-status-list"
import { SplitRenChildMeetingActions } from "./split-ren-child-meeting-actions"
import {
	canUploadReviewFileVersion,
	CTC_SOURCE_COPY_LOCKED_NOTE,
	UploadReviewFileVersionButton,
} from "./upload-review-file-version-button"
import { UploadedDocumentsSheet } from "./uploaded-documents-sheet"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

type DocumentPreviewRow = {
	fileObjectId: string
	documentKey: string
	displayName: string | null
	latest: boolean
	sizeLabel: string | null
	feePhp: number | null
	removedReason: string | null
}

/** Newest version of each document first. `fileObjectId` on the request file is that version. */
function documentPreviewRows(files: DocumentReviewRequest["files"]): DocumentPreviewRow[] {
	return files.flatMap((file): DocumentPreviewRow[] => {
		const versions = file.versions ?? []
		const documentKey = file.documentKey ?? file.fileObjectId
		const removedReason = file.removedReason?.trim() || null
		const feePhp =
			removedReason || typeof file.feePhp !== "number" || file.feePhp <= 0 ? null : file.feePhp
		if (versions.length === 0 || removedReason) {
			return [
				{
					fileObjectId: file.fileObjectId,
					documentKey,
					displayName: file.displayName,
					latest: !removedReason,
					sizeLabel: formatBytes(file.sizeBytes),
					feePhp,
					removedReason,
				},
			]
		}
		return versions.map(version => {
			const latest = version.fileObjectId === file.fileObjectId
			return {
				fileObjectId: version.fileObjectId,
				documentKey,
				displayName: version.displayName,
				latest,
				sizeLabel: latest ? formatBytes(file.sizeBytes) : null,
				feePhp: latest ? feePhp : null,
				removedReason: null,
			}
		})
	})
}

function SigningPartiesOnRequest({
	request,
	layout = "list",
	hideModeLine = false,
}: {
	request: DocumentReviewRequest
	/** `cards`: mobile — each document's parties in its own card with row-style entries. */
	layout?: "list" | "cards"
	/** `cards`: the page already shows the notarization mode in its own row above. */
	hideModeLine?: boolean
}) {
	const files = request.files.filter(file => {
		if (file.removedReason?.trim()) return false
		return (file.clientSigningDetails?.parties.length ?? 0) > 0
	})
	if (files.length === 0) return null
	if (layout === "cards") {
		return (
			<>
				{files.map(file => (
					<section
						key={file.fileObjectId}
						aria-label={files.length > 1 ? (file.displayName ?? "Document") : "Signing parties"}
						className="bg-card rounded-xl border p-4 shadow-xs"
					>
						<SigningPartyStatusList
							layout="rows"
							hideModeLine={hideModeLine}
							heading={files.length > 1 ? (file.displayName ?? "Document") : "Signing parties"}
							parties={file.clientSigningDetails?.parties ?? []}
							notarizationMode={file.clientSigningDetails?.notarizationMode}
							signingMode={
								file.clientSigningMode ?? file.signingMode ?? request.signingMode ?? "live"
							}
						/>
					</section>
				))}
			</>
		)
	}
	return (
		<div className="space-y-3">
			{files.map(file => (
				<SigningPartyStatusList
					key={file.fileObjectId}
					heading={files.length > 1 ? (file.displayName ?? "Document") : "Signing parties"}
					parties={file.clientSigningDetails?.parties ?? []}
					notarizationMode={file.clientSigningDetails?.notarizationMode}
					signingMode={file.clientSigningMode ?? file.signingMode ?? request.signingMode ?? "live"}
				/>
			))}
		</div>
	)
}

/**
 * The meeting behind this upload was cancelled — by either party, or as a no-show.
 *
 * The upload itself stays approved (it was paid), so its own status cannot say so; the
 * header badge reads the meeting instead.
 */
function isMeetingStopped(meeting: { status?: string | null } | undefined): boolean {
	return meeting?.status === "cancelled" || meeting?.status === "declined"
}

function DetailReviewCallout({
	children,
	className,
}: {
	children: React.ReactNode
	className?: string
}) {
	return (
		<div
			className={cn(
				"border-foreground/15 rounded-lg border px-3 py-2.5 text-sm leading-relaxed",
				className
			)}
		>
			{children}
		</div>
	)
}

export function DocumentReviewDetailPageContent({ reviewRequestId }: { reviewRequestId: string }) {
	const router = useRouter()
	const searchParams = useSearchParams()
	// Opened from a transaction: the back link returns to Transactions, not the notary's queue.
	const cameFromTransactions = searchParams.get("from") === "transactions"
	const requestQ = useDocumentReviewRequestQuery(reviewRequestId)
	const profileQ = useAuthProfileMeQuery()
	const requestPreview = requestQ.data
	const profile = profileQ.data as UserProfile | undefined
	const activeIenSigningPreview = requestPreview?.activeIenSigning ?? null
	const pendingIenAttestationPreview = requestPreview?.pendingIenAttestation ?? null
	const pendingIenAttestationMatchesActive = Boolean(
		pendingIenAttestationPreview &&
		(!activeIenSigningPreview ||
			(activeIenSigningPreview.appointmentId === pendingIenAttestationPreview.appointmentId &&
				activeIenSigningPreview.documentFileId === pendingIenAttestationPreview.documentFileId))
	)
	const clientIenSigningPreview =
		requestPreview?.clientId === profile?.id
			? pendingIenAttestationMatchesActive
				? pendingIenAttestationPreview
				: activeIenSigningPreview
			: null
	const ienEnpAnchorQ = useEnpAnchorStatusQuery(clientIenSigningPreview?.appointmentId, {
		enabled: Boolean(clientIenSigningPreview?.appointmentId),
	})
	const edstGateViewerIsAssignedEnp = Boolean(
		profile?.id &&
		requestPreview?.clientId !== profile.id &&
		(profile.role === "enp" || requestPreview?.enpId === profile.id)
	)
	const edstBlocksStartRen = useSessionStartBlockedByEdst(
		"appointment",
		requestPreview?.approvedPath === "meeting" ? requestPreview.approvedAppointmentId : null,
		Boolean(
			edstGateViewerIsAssignedEnp &&
			requestPreview &&
			requestPreview.status === "approved" &&
			requestPreview.approvedPath === "meeting" &&
			requestPreview.sessionMode === "remote" &&
			(requestPreview.appointmentPurpose ?? "notarization") !== "consultation"
		)
	)
	// RON-234: a Certified True Copy is eDST exempt, so certifying it is never gated on eDST details
	// (not even a CTC whose file still carries the eDST quoted while RON-223 was live).
	const edstBlocksOpenIen = useSessionStartBlockedByUnreviewedDetails(
		"documentReviewRequest",
		requestPreview?.id,
		Boolean(
			edstGateViewerIsAssignedEnp &&
			requestPreview &&
			!requestPreview.ctc &&
			requestPreview.status === "approved" &&
			requestPreview.approvedPath === "quicksign" &&
			(requestPreview.appointmentPurpose ?? "notarization") !== "consultation"
		),
		requestPreview?.detailsReviewedAt
	)
	const isRequestClient = Boolean(profile?.id && requestQ.data?.clientId === profile.id)
	const isAssignedProvider = Boolean(profile?.id && requestQ.data?.enpId === profile.id)
	// Provider UI: ENP role, or assigned lawyer/ENP even if bootstrap still says client.
	const isEnp = !isRequestClient && (profile?.role === "enp" || isAssignedProvider)
	const cancelMutation = useCancelDocumentReviewRequestMutation()
	const claimMutation = useClaimDocumentReviewRequestMutation()
	const [reviewQuoteOpen, setReviewQuoteOpen] = React.useState(false)
	const [sendQuoteOpen, setSendQuoteOpen] = React.useState(false)
	const [credentialsGateOpen, setCredentialsGateOpen] = React.useState(false)
	const [declineOpen, setDeclineOpen] = React.useState(false)
	const [cancelDialogOpen, setCancelDialogOpen] = React.useState(false)
	const [quicksignBusy, setQuicksignBusy] = React.useState(false)
	const startCtcCertificationMutation = useStartCtcCertificationMutation()
	const [chatOpen, setChatOpen] = React.useState(false)
	const [selectedFileId, setSelectedFileId] = React.useState<string | null>(null)
	const previewFileObjectIdForKyc = React.useMemo(() => {
		const files = requestQ.data ? documentPreviewRows(requestQ.data.files) : []
		return (
			files.find(row => row.fileObjectId === selectedFileId)?.fileObjectId ??
			files[0]?.fileObjectId ??
			null
		)
	}, [requestQ.data, selectedFileId])
	const kycQ = useDocumentReviewClientKycIdQuery(
		reviewRequestId,
		previewFileObjectIdForKyc ?? undefined,
		{ enabled: isEnp && Boolean(previewFileObjectIdForKyc) }
	)
	// Phones (below md) get the stacked client layout with a pinned action bar; desktop is unchanged.
	const isMobile = useIsMobile()
	const claimAndQuoteHandledRef = React.useRef(false)
	const refetchReviewRequest = requestQ.refetch
	const claimAndQuoteRequested = documentReviewClaimAndQuoteRequested(searchParams)
	const claimTokenFromLink = documentReviewClaimTokenFrom(searchParams)

	React.useEffect(() => {
		return subscribeQlegalEvent("document-review:updated", payload => {
			if (payload.reviewRequestId !== reviewRequestId) return
			// SE-5: duplicate and out-of-order deliveries are dropped by eventId/version.
			if (!shouldApplyRealtimeEvent(`document-review:${reviewRequestId}`, payload)) return
			if (payload.approvedByOtherEnp) {
				toast.info("This document was approved by another ENP", {
					id: `document-review-claimed-${reviewRequestId}`,
					description: "This review has been refreshed with the latest status.",
				})
			}
			void refetchReviewRequest()
		})
	}, [refetchReviewRequest, reviewRequestId])

	React.useEffect(() => {
		return subscribeQlegalEvent("quicksign:signing-link-sent", () => {
			void refetchReviewRequest()
		})
	}, [refetchReviewRequest])

	// SE-5: events emitted while the socket was down are gone; converge on reconnect.
	useRefetchOnSocketReconnect(() => void refetchReviewRequest())

	const request = requestQ.data
	const quotePaymentStatusQ = useBookingQuotePaymentStatusQuery(
		request?.quoteAppointmentId ?? undefined,
		{
			enabled:
				Boolean(request?.quoteAppointmentId) &&
				(request?.status === "quote_sent" ||
					request?.ctc?.stage === "approved_awaiting_payment" ||
					request?.ctc?.stage === "paid_ready"),
			pollWhileUnpaid: false,
		}
	)
	const quotePaymentStatus = quotePaymentStatusQ.data as BookingQuotePaymentStatus | undefined
	const externalPaymentProofStatus = quotePaymentStatus?.externalPayment?.proofStatus
	const externalPaymentPending = externalPaymentProofStatus === "submitted"
	const externalPaymentRejected = externalPaymentProofStatus === "rejected"
	const ctcPaymentUi = deriveCtcPaymentUi({
		ctcStage: request?.ctc?.stage,
		proofStatus: externalPaymentProofStatus,
		quoteSent: request?.status === "quote_sent",
	})
	const isCtc = Boolean(request?.ctc)
	const previousProofStatusRef = React.useRef<string | undefined>(undefined)
	React.useEffect(() => {
		const appointmentId = request?.quoteAppointmentId
		if (!appointmentId) return
		if (
			externalPaymentProofStatus === "rejected" &&
			previousProofStatusRef.current === "submitted"
		) {
			announceExternalPaymentRejected(
				appointmentId,
				quotePaymentStatus?.externalPayment?.rejectionReason
			)
		}
		if (externalPaymentProofStatus === "submitted") forgetExternalPaymentRejection(appointmentId)
		if (externalPaymentProofStatus) previousProofStatusRef.current = externalPaymentProofStatus
	}, [
		externalPaymentProofStatus,
		quotePaymentStatus?.externalPayment?.rejectionReason,
		request?.quoteAppointmentId,
	])
	const externalPaymentSubmitted = quotePaymentStatus?.externalPayment?.proofStatus === "submitted"
	/**
	 * REN/hybrid: approvedPath=meeting. Paid IEN: approvedPath=quicksign but still stamps
	 * approvedAppointmentId on the quote payment shell — load it so Cancel works before
	 * Open IEN session. Video lobby CTAs stay gated on approvedPath=meeting below.
	 */
	const approvedMeetingAppointmentId =
		request?.status === "approved" && request.approvedAppointmentId
			? request.approvedAppointmentId
			: undefined
	const approvedPathIsMeeting = request?.approvedPath === "meeting"
	const approvedMeetingQ = useAppointmentQuery(approvedMeetingAppointmentId)
	const approvedMeeting = approvedMeetingQ.data
	const refetchApprovedMeeting = approvedMeetingQ.refetch

	React.useEffect(() => {
		if (!approvedMeetingAppointmentId) return
		return subscribeQlegalEvent("appointments:updated", payload => {
			if (payload.appointmentId !== approvedMeetingAppointmentId) return
			if (!shouldApplyRealtimeEvent(`appointment:${approvedMeetingAppointmentId}`, payload)) {
				return
			}
			void refetchApprovedMeeting()
		})
	}, [approvedMeetingAppointmentId, refetchApprovedMeeting])

	function clearClaimAndQuoteParam() {
		const params = new URLSearchParams(searchParams.toString())
		params.delete(DOCUMENT_REVIEW_CLAIM_AND_QUOTE_PARAM)
		const query = params.toString()
		router.replace(
			(query
				? `/upload-document/${reviewRequestId}?${query}`
				: `/upload-document/${reviewRequestId}`) as Route
		)
	}

	React.useEffect(() => {
		if (!claimAndQuoteRequested || claimAndQuoteHandledRef.current) return
		if (profileQ.isPending) return

		claimAndQuoteHandledRef.current = true
		if (isEnp) {
			router.replace(availableDocumentsHref(reviewRequestId) as Route)
			return
		}

		toast.error("Sign in as a certified Electronic Notary to approve this upload.")
		clearClaimAndQuoteParam()
		// Old claim links redirect ENPs to Available Documents instead of claiming here.
		// eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot deep-link redirect
	}, [claimAndQuoteRequested, isEnp, profileQ.isPending, reviewRequestId, router])

	React.useEffect(() => {
		if (!isEnp || !request || !enpShouldLeaveOpenPoolDetail(request)) return
		router.replace(availableDocumentsHref(request.id) as Route)
	}, [isEnp, request, router])

	if (requestQ.isPending) {
		return <DocumentReviewDetailSkeleton />
	}

	if (requestQ.isError) {
		return (
			<ErrorState message="Could not load this upload." onRetry={() => void requestQ.refetch()} />
		)
	}

	if (!request) {
		return (
			<EmptyState
				title="Upload not found"
				message="This upload may have been removed or is not available to your account."
			/>
		)
	}

	const totalPhp = requestTotalPhp(request)
	const activeIenSigning = request.activeIenSigning
	// Prefer the review's signer-specific ENB target. If it has not refreshed yet, mirror the
	// appointment page only when this approved IEN appointment is the client's and ENB is active.
	const approvedActiveEnbAppointmentId =
		request.approvedPath === "quicksign" &&
		approvedMeeting &&
		approvedMeeting.clientId === request.clientId &&
		approvedMeeting.enbSigningStatus === "active"
			? approvedMeeting.id
			: null
	const pendingEnbSignAppointmentId =
		request.pendingEnbSignAppointmentId ?? approvedActiveEnbAppointmentId
	const pendingIenAttestation = request.pendingIenAttestation ?? null
	const canAttestPreSignedDocument = Boolean(
		!isEnp &&
		!request.notarizationComplete &&
		pendingIenAttestation &&
		(!activeIenSigning ||
			(activeIenSigning.appointmentId === pendingIenAttestation.appointmentId &&
				activeIenSigning.documentFileId === pendingIenAttestation.documentFileId))
	)
	const enbHandledInIenFlow = Boolean(
		!isEnp && request.approvedPath === "quicksign" && pendingEnbSignAppointmentId
	)
	const chatPeerId = isEnp ? request.clientId : (request.enpId ?? null)
	// "I'm not a signer" is per document: only when every document is tagged is the uploader
	// not a signer of this session, so only then are Join REN and the IEN
	// signing actions hidden for them.
	const requesterOnlyScope = uploaderRequesterOnlyScope(request.files)
	const clientUploaderRequesterOnly = isRequestClient && requesterOnlyScope === "all"
	const clientMixedRequesterOnly = isRequestClient && requesterOnlyScope === "some"
	let clientStep = isEnp ? null : clientReviewNextStep({ ...request, pendingEnbSignAppointmentId })
	if (clientStep?.action === VERIFY_PRESENCE_AND_SIGN_ACTION && !ienEnpAnchorQ.data?.anchorFresh) {
		clientStep = {
			...clientStep,
			instruction: "Your ENP needs to verify the signing location before you can continue.",
			waitingOnOthers: true,
		}
	}
	if (enbHandledInIenFlow && clientStep?.action === CONFIRM_NOTARIAL_BOOK_ACTION) {
		clientStep = {
			action: null,
			instruction:
				"Your notarial book step is handled in the IEN signing flow after your attestation and location check.",
			waitingOnOthers: true,
		}
	}
	const ctcPaymentOpen = Boolean(ctcPaymentUi.showClientPaySection && request.quoteAppointmentId)
	if (!isEnp && isCtc && ctcPaymentUi.clientStep) {
		// RON-141 / RON-189: CTC status from stage-first helper (not booking quote_sent copy).
		clientStep = ctcPaymentUi.clientStep
	}
	if (canAttestPreSignedDocument) {
		clientStep = {
			action: VERIFY_PRESENCE_AND_SIGN_ACTION,
			instruction:
				"Your pre-signed document still needs your attestation. Verify your presence to continue.",
			waitingOnOthers: false,
		}
	}
	// A requester-only uploader doesn't sign or attest, so the next step never opens ien-sign
	// for them as the principal.
	if (
		clientUploaderRequesterOnly &&
		clientStep?.action === VERIFY_PRESENCE_AND_SIGN_ACTION
	) {
		clientStep = {
			action: null,
			instruction: REQUESTER_ONLY_CLIENT_INSTRUCTION,
			waitingOnOthers: true,
		}
	}
	const clientStepAction = (() => {
		if (clientStep?.action === CONFIRM_NOTARIAL_BOOK_ACTION && pendingEnbSignAppointmentId) {
			return () => router.push(`/appointments/${pendingEnbSignAppointmentId}/enb-sign` as Route)
		}
		if (
			clientStep?.action === VERIFY_PRESENCE_AND_SIGN_ACTION &&
			!clientUploaderRequesterOnly &&
			(canAttestPreSignedDocument || activeIenSigning)
		) {
			const target = canAttestPreSignedDocument ? pendingIenAttestation : activeIenSigning
			if (!target) return undefined
			return () =>
				router.push(
					buildIenSignHref({
						appointmentId: target.appointmentId,
						documentFileId: target.documentFileId,
						role: "principal",
					}) as Route
				)
		}
		if (clientStep?.action === OPEN_QCHAT_ACTION && chatPeerId) {
			return () => setChatOpen(true)
		}
		if (clientStep?.action === PAY_CTC_FEE_ACTION) {
			return scrollToCtcPaymentSection
		}
		return undefined
	})()
	const chatPeerName = isEnp ? request.clientName : (request.enpName ?? "ENP")
	const showChatButton = Boolean(chatPeerId) && request.status !== "open"
	const uploadViewer: "client" | "assigned-enp" | "other" = isEnp
		? request.enpId === profile?.id
			? "assigned-enp"
			: "other"
		: "client"
	const canUploadVersions = canUploadReviewFileVersion(request, uploadViewer)
	// Before the notary sends a quote the client swaps or removes a document directly
	// (replaceFile / removeFile); versions only open after the quote is paid.
	const clientEditsDocuments =
		uploadViewer === "client" && clientCanReplaceReviewFiles(request, isEnp)
	// Once the latest document is with the signing provider, or the session is over, it is final.
	const uploadClosedReason = (() => {
		if (approvedMeeting?.status === "cancelled") return "The session was cancelled"
		if (approvedMeeting?.status === "ended" || request.notarizationComplete) {
			return "The session has finished"
		}
		if (request.files.some(file => file.signingLocked)) {
			return "The document was already sent for signing"
		}
		return null
	})()
	const previewRows = documentPreviewRows(request.files)
	// RON-201: the principal gets no preview or download of a CTC copy before release.
	const principalCtcLocked = ctcLocksPrincipalDocuments(request.ctc, isRequestClient)
	const selectedPreview =
		previewRows.find(row => row.fileObjectId === selectedFileId) ??
		previewRows.find(row => row.fileObjectId === request.files[0]?.fileObjectId) ??
		previewRows[0] ??
		null
	const kycRecord = kycQ.data
	const previewKyc = isEnp
		? {
				name: kycRecord?.clientName?.trim() || request.clientName,
				governmentIdType: kycRecord?.governmentIdType?.trim() || null,
				front: kycRecord?.front
					? { url: kycRecord.front.url, contentType: kycRecord.front.contentType }
					: null,
				back: kycRecord?.back
					? { url: kycRecord.back.url, contentType: kycRecord.back.contentType }
					: null,
				loading: kycQ.isLoading,
				error: kycQ.isError,
				emptyMessage: "No KYC ID image is on file for this client yet.",
				errorMessage: "Could not load the client’s KYC ID for this review.",
			}
		: null
	const recordingLabel = renRecordingSummary(request)
	const isConsultation = (request.appointmentPurpose ?? "notarization") === "consultation"
	const startMeetingLabel = isConsultation
		? "Start consultation"
		: request.sessionMode === "remote"
			? "Start REN"
			: "Start meeting"
	const joinMeetingLabel = isConsultation
		? "Join consultation"
		: request.sessionMode === "remote"
			? "Join REN"
			: "Join meeting"
	const consultationDurationLabel =
		isConsultation &&
		typeof request.quoteDurationMinutes === "number" &&
		request.quoteDurationMinutes > 0
			? formatConsultationDurationLabel(request.quoteDurationMinutes)
			: null
	const approvedMeetingHref =
		approvedPathIsMeeting && approvedMeetingAppointmentId
			? (`/appointments/${approvedMeetingAppointmentId}` as Route)
			: null
	const isAssignedEnp = Boolean(isEnp && profile?.id && request.enpId === profile.id)
	const isClientForApprovedMeeting = Boolean(
		!isEnp && profile?.id && approvedMeeting?.clientId === profile.id
	)
	const showClientClaimShare = !isEnp && request.status === "open"
	const isSecretary = profile?.role === "secretary"
	const canReviewExternalPayment = isEnp || isSecretary
	const hybridPanelViewer = isEnp || isSecretary ? "enp" : "client"
	const showHybridSetupPanel =
		request.sessionMode === "hybrid" &&
		!isConsultation &&
		(isEnp ? isAssignedEnp : true) &&
		((request.hybridParticipants?.length ?? 0) > 0 ||
			(isEnp && ["pending", "quote_sent"].includes(request.status) && !request.hybridSetupLockedAt))
	const showEdstDetails =
		(isAssignedEnp || isSecretary) &&
		request.status === "approved" &&
		(request.appointmentPurpose ?? "notarization") !== "consultation"
	/**
	 * Paid IEN quotes set `approvedAppointmentId` to a payment shell with no stamped
	 * documents. The BIR receipt lives on the upload files, same as an unpaid IEN quote.
	 * REN meetings copy those stamps onto the appointment, so that page is the source.
	 */
	const edstDetailsTarget =
		request.approvedPath === "quicksign" || !request.approvedAppointmentId
			? { source: "documentReviewRequest" as const, id: request.id }
			: { source: "appointment" as const, id: request.approvedAppointmentId }
	const approvedMeetingStarted =
		approvedMeetingQ.data?.status === "in_session" && approvedMeetingQ.data.canRejoin
	const childAppointmentIds = request.childAppointmentIds ?? []
	const hasSplitRenChildren = childAppointmentIds.length > 0
	const clientUsesIenSigning = Boolean(
		approvedMeeting && viewerIsHybridIenBookingClient(approvedMeeting, profile?.id)
	)
	const meetingEligibleForStart =
		approvedPathIsMeeting &&
		Boolean(approvedMeetingHref) &&
		(isAssignedEnp || isClientForApprovedMeeting) &&
		!clientUsesIenSigning &&
		!approvedMeetingStarted &&
		!hasSplitRenChildren
	const startWindowOpen = approvedMeetingQ.data?.canStart === true
	// A requester-only uploader (every document tagged "I'm not a signer") never starts the session.
	const showStartMeeting =
		meetingEligibleForStart && startWindowOpen && !clientUploaderRequesterOnly
	const showPrepareLobby = meetingEligibleForStart && isAssignedEnp && !startWindowOpen
	const showJoinMeeting = Boolean(
		approvedPathIsMeeting &&
		approvedMeetingHref &&
		approvedMeetingStarted &&
		!hasSplitRenChildren &&
		!clientUsesIenSigning
	)
	const showWaitingForSchedule = Boolean(
		approvedPathIsMeeting &&
		approvedMeetingHref &&
		approvedMeeting?.status === "confirmed" &&
		isClientForApprovedMeeting &&
		!clientUsesIenSigning &&
		!isAssignedEnp &&
		!approvedMeetingStarted &&
		!startWindowOpen &&
		!hasSplitRenChildren
	)
	const showIenSigningLink = Boolean(
		clientUsesIenSigning &&
		!clientUploaderRequesterOnly &&
		approvedMeetingHref &&
		(approvedMeeting?.status === "confirmed" || approvedMeeting?.status === "in_session")
	)
	const showHybridSignerSetup = Boolean(
		approvedMeeting &&
		approvedMeeting.sessionMode === "hybrid" &&
		(approvedMeeting.appointmentPurpose ?? "notarization") !== "consultation" &&
		!hasSplitRenChildren &&
		!approvedMeeting.parentAppointmentId &&
		(isAssignedEnp || isClientForApprovedMeeting) &&
		(approvedMeeting.status === "confirmed" || approvedMeeting.status === "in_session")
	)
	// RON-125/126: a Certified True Copy is denied with the official letter, not declined.
	const canDeclineReview =
		isEnp &&
		!request.ctc &&
		(request.status === "open" || request.status === "pending" || request.status === "quote_sent")
	const viewerIsAssignedEnp = Boolean(profile?.id && profile.id === request.enpId)
	const showClientStartIen =
		!isEnp &&
		!clientUploaderRequesterOnly &&
		request.status === "approved" &&
		request.approvedPath === "quicksign" &&
		!request.notarizationComplete
	// Pre-signed docs only need attestation (QChat / ien-sign), not a live principal signature.
	// Including them in Sign IEN locks later UNSIGNED docs behind a turn the client cannot finish.
	const ienSignDocuments = [...request.files]
		.filter(file => {
			if (file.removedAt) return false
			const mode = file.clientSigningMode ?? file.signingMode ?? request.signingMode ?? "live"
			return mode !== "pre_signed"
		})
		.sort((a, b) => a.sortOrder - b.sortOrder)
		.map(file => ({
			fileObjectId: file.fileObjectId,
			displayName: file.displayName,
			documentType: file.documentType,
			sortOrder: file.sortOrder,
			versionFileIds: (file.versions ?? []).map(version => version.fileObjectId),
		}))
	// Keep request.activeIenSigning for NEXT STEP / QChat (may point at pre-signed attestation).
	// Sign IEN uses the live-doc resolver so rewritten project file ids still unlock.
	const activeIenSigningForLiveSign = resolveActiveIenSigningForLiveSign({
		activeIenSigning: request.activeIenSigning ?? null,
		liveDocuments: ienSignDocuments,
		reviewFiles: request.files,
		requestSigningMode: request.signingMode,
	})
	const ienSignCurrentIndex = (() => {
		const activeId = activeIenSigningForLiveSign?.documentFileId
		if (!activeId) return 1
		const matched = ienSignDocuments.findIndex(doc => documentMatchesActiveSigning(doc, activeId))
		return matched >= 0 ? matched + 1 : 1
	})()
	const showClientIenSignActions = showClientStartIen && ienSignDocuments.length > 0
	const multipleIenDocuments = showClientIenSignActions && ienSignDocuments.length > 1
	const signIenOwnsPresenceAction = Boolean(
		showClientIenSignActions &&
		activeIenSigningForLiveSign &&
		clientStep?.action === VERIFY_PRESENCE_AND_SIGN_ACTION
	)
	const canOpenIen = isEnp && reviewIsReadyForEnpIenSession(request)
	// RON-209: paid CTC whose automatic QuickSign handoff stalled (still "quote sent").
	const canStartCtcCertification = Boolean(
		isAssignedEnp &&
		!canOpenIen &&
		request.ctc?.stage === "paid_ready" &&
		request.status === "quote_sent"
	)
	const showCertifyAction = canOpenIen || canStartCtcCertification

	const isApprovedMeeting = request.status === "approved" && request.approvedPath === "meeting"
	const signerSlots = resolveReviewSessionSignerSlots({
		request,
		appointment: approvedMeetingQ.data ?? null,
	})
	const nonEnpSignerSlots = nonEnpSessionSignerSlots(signerSlots)
	const showSplitSignerSchedules =
		isApprovedMeeting &&
		sessionUsesVideoMeeting(request.sessionMode) &&
		!isSharedRenSignerSchedule(signerSlots) &&
		nonEnpSignerSlots.length > 0
	const meetingScheduleIso =
		approvedMeetingQ.data?.scheduledAt?.trim() ||
		request.quoteScheduledAt?.trim() ||
		(isSharedRenSignerSchedule(signerSlots)
			? (nonEnpSignerSlots[0]?.scheduledAt?.trim() ?? signerSlots[0]?.scheduledAt?.trim() ?? "")
			: "") ||
		null

	const mobileClientLayout = isMobile && isRequestClient
	// Phones, client, before the request is approved: waiting-style card on top, documents in
	// a bottom sheet. Covers open (waiting for an ENP), pending (ENP approved) and quote_sent.
	const waitingQuoteMobileLayout =
		mobileClientLayout &&
		(request.status === "open" ||
			request.status === "pending" ||
			request.status === "quote_sent") &&
		!request.ctc
	const waitingPendingMobile = waitingQuoteMobileLayout && request.status === "pending"
	const waitingQuoteSentMobile = waitingQuoteMobileLayout && request.status === "quote_sent"
	// Review quote moves to the pinned bottom row; hidden while a payment proof is pending.
	const showMobileReviewQuote = waitingQuoteSentMobile && !externalPaymentPending
	const showMobileChatFab = waitingQuoteMobileLayout && showChatButton
	const waitingSheetDocuments = waitingQuoteMobileLayout
		? request.files
				.filter(file => !file.removedReason?.trim() && !file.removedAt)
				.map(file => ({
					fileObjectId: file.fileObjectId,
					displayName: file.displayName ?? "Document",
					sizeBytes: file.sizeBytes,
					mimeType: file.mimeType,
				}))
		: []
	// Phones, assigned ENP, quote sent: status card on top, documents in the bottom sheet,
	// Cancel quote / Send payment notice (View proof once the client sent one) pinned below.
	const enpQuoteSentMobileLayout =
		isMobile && isAssignedEnp && request.status === "quote_sent" && !request.ctc
	// Phones, client, approved IEN upload: one status card, Waiting / Next step, documents in a
	// peeking sheet whose sticky footer holds Cancel and Sign IEN.
	const clientIenApprovedMobileLayout =
		mobileClientLayout &&
		request.status === "approved" &&
		request.approvedPath === "quicksign" &&
		!request.ctc &&
		!request.notarizationComplete &&
		!isMeetingStopped(approvedMeeting) &&
		approvedMeeting?.status !== "ended"
	const enpSheetDocuments = enpQuoteSentMobileLayout
		? request.files
				.filter(file => !file.removedReason?.trim() && !file.removedAt)
				.map(file => ({
					fileObjectId: file.fileObjectId,
					displayName: file.displayName ?? "Document",
					sizeBytes: file.sizeBytes,
					mimeType: file.mimeType,
				}))
		: []
	const enpQuotePaymentNotice =
		enpQuoteSentMobileLayout &&
		request.quoteAppointmentId &&
		quoteRequiresClientPayment({
			quotePaymentChannel: request.quotePaymentChannel,
			quoteExternalPaidFeePhp: request.quoteExternalPaidFeePhp,
			quoteTotalPhp: request.quoteTotalPhp ?? 0,
		})
			? { appointmentId: request.quoteAppointmentId, quoteExpiresAt: request.quoteExpiresAt }
			: null
	const mobileModeLabel = isConsultation
		? null
		: (documentNotarizationModeLabel(
				request.files.find(
					file => !file.removedReason?.trim() && file.clientSigningDetails?.notarizationMode
				)?.clientSigningDetails?.notarizationMode
			) ?? documentNotarizationModeLabel(request.sessionMode))
	// The latest version of each document (older versions stay on the desktop Documents card).
	const clientIenApprovedDocuments = clientIenApprovedMobileLayout
		? previewRows.filter(row => row.latest && !row.removedReason)
		: []
	// The 4-step progress indicator sits in the status banner for the client and the assigned
	// ENP, on phones and on desktop.
	const showSessionProgress = shouldShowSessionProgress({
		viewer: isEnp ? "enp" : "client",
		isApprovedMeeting: Boolean(isApprovedMeeting && approvedMeeting),
		meetingStopped: isMeetingStopped(approvedMeeting),
		isConsultation,
		hasSplitRenChildren,
		clientUsesIenSigning,
		isAssignedEnp,
	})
	const sessionProgressCurrent = sessionProgressIndex({
		notarizationComplete: request.notarizationComplete,
		meetingStatus: approvedMeeting?.status,
		sessionLive: Boolean(approvedMeetingStarted),
		startWindowOpen,
	})
	// "Completed" once the approved session ended and the work is finished (never "Scheduled").
	const pageStatusLabel = reviewPageStatusLabel(request, approvedMeeting)
	const showNotarizedDocumentCard =
		isRequestClient &&
		!isConsultation &&
		Boolean(approvedMeeting) &&
		pageStatusLabel === "Completed"
	const sessionProgressBannerTone = showSessionProgress
		? sessionProgressTone(sessionProgressCurrent)
		: undefined
	const withSessionProgress = (step: NextStep | null, viewer: SessionProgressViewer) => {
		const progressed =
			step && showSessionProgress ? sessionProgressStep(step, sessionProgressCurrent, viewer) : step
		if (!progressed || viewer !== "client" || !clientUploaderRequesterOnly) return progressed
		// Requester-only clients may still Join to observe; keep that action and clarify copy.
		if (progressed.action === "Join session") {
			return {
				...progressed,
				instruction: REQUESTER_ONLY_CLIENT_INSTRUCTION,
				waitingOnOthers: false,
			}
		}
		return progressed
	}
	const showClientAppointmentCancel = Boolean(
		!isEnp &&
		approvedMeeting &&
		!request.notarizationComplete &&
		!notarizationCompleteBlocksCancel({
			appointmentPurpose: approvedMeeting.appointmentPurpose,
			enbSigningStatus: approvedMeeting.enbSigningStatus,
		})
	)
	const showClientRequestCancel =
		!isEnp && ["open", "pending", "quote_sent"].includes(request.status)
	const showMobileJoinPrimary = Boolean(
		mobileClientLayout && showJoinMeeting && approvedMeetingHref
	)
	const showMobileStartPrimary = Boolean(
		mobileClientLayout && !showMobileJoinPrimary && showStartMeeting && approvedMeetingHref
	)
	const showMobileWaitingPrimary =
		mobileClientLayout &&
		!showMobileJoinPrimary &&
		!showMobileStartPrimary &&
		showWaitingForSchedule
	// QChat and Cancel move into the pinned bar on phones; the inline copies are not rendered.
	const mobileActionBar =
		!clientIenApprovedMobileLayout &&
		mobileClientLayout &&
		(showMobileJoinPrimary ||
			showMobileStartPrimary ||
			showMobileWaitingPrimary ||
			showChatButton ||
			showClientAppointmentCancel ||
			showClientRequestCancel)

	function cancelClientRequest() {
		if (!request.directEnpUserId && request.initiatedBy !== "enp") {
			setCancelDialogOpen(true)
			return
		}
		void cancelRequest()
	}

	async function cancelRequest(poolAction?: PublicPoolCancelAction) {
		try {
			const updated = await cancelMutation.mutateAsync({ id: request.id, poolAction })
			if (poolAction === "return_to_pool") {
				toast.success("Upload is available in the public pool")
				setCancelDialogOpen(false)
			} else if (poolAction === "cancel_completely") {
				toast.success("Upload cancelled completely")
				setCancelDialogOpen(false)
			} else {
				toast.success(
					updated.status === "open"
						? "Cancelled — upload returned to the open pool for other notaries"
						: "Request cancelled"
				)
			}
			await requestQ.refetch()
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Cancellation failed")
		}
	}

	function openSendQuote() {
		if (needsNotarialCredentialsForQuote(profile, request.appointmentPurpose)) {
			setCredentialsGateOpen(true)
			return
		}
		// RON-192: a Certified True Copy keeps its fee-only quote dialog; bookings use the page.
		if (request.ctc) {
			setSendQuoteOpen(true)
			return
		}
		router.push(sendQuoteHref(request.id) as Route)
	}

	async function approveUpload() {
		if (
			claimMutation.isPending ||
			request.alreadyApprovedByViewer ||
			request.viewerBusyWithExclusiveUpload
		) {
			return
		}
		try {
			await claimMutation.mutateAsync({
				id: request.id,
				claimToken: claimTokenFromLink,
			})
			toast.success("Upload approved — send your quote next")
			await requestQ.refetch()
			openSendQuote()
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not approve upload"))
		}
	}

	/** RON-209: run the stalled paid -> QuickSign handoff now, then open the IEN session. */
	async function startCtcCertification() {
		if (!canStartCtcCertification || quicksignBusy) return
		setQuicksignBusy(true)
		try {
			const updated = await startCtcCertificationMutation.mutateAsync({ id: request.id })
			if (!reviewIsReadyForEnpIenSession(updated)) {
				void requestQ.refetch()
				return
			}
			await Promise.all([
				prepareReviewQuicksignSession(updated),
				new Promise(resolve => window.setTimeout(resolve, 1200)),
			])
			router.push("/ien-session")
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not start certification"))
		} finally {
			setQuicksignBusy(false)
		}
	}

	async function openIenSession() {
		if (canStartCtcCertification) return startCtcCertification()
		if (!canOpenIen || quicksignBusy || edstBlocksOpenIen) return
		setQuicksignBusy(true)
		try {
			await Promise.all([
				prepareReviewQuicksignSession(request),
				new Promise(resolve => window.setTimeout(resolve, 1200)),
			])
			router.push("/ien-session")
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not open IEN session")
		} finally {
			setQuicksignBusy(false)
		}
	}

	return (
		<div className="space-y-5">
			<IenSessionLaunchDialog open={quicksignBusy} />
			<DocumentReviewQuoteDialog
				request={request}
				open={reviewQuoteOpen}
				onOpenChange={setReviewQuoteOpen}
				onResponded={() => void requestQ.refetch()}
			/>
			<DmPeerChatSheet
				open={chatOpen}
				onOpenChange={setChatOpen}
				peerUserId={chatPeerId}
				peerName={chatPeerName}
				contextLabel={request.title}
			/>
			<SendReviewQuoteDialog
				request={request}
				open={sendQuoteOpen}
				onOpenChange={setSendQuoteOpen}
				onSent={sent => {
					const appointmentPath = appointmentPathAfterQuoteSent(sent.quoteAppointmentId)
					if (appointmentPath) {
						router.push(appointmentPath as Route)
						return
					}
					void requestQ.refetch()
				}}
			/>
			{profile ? (
				<NotarialCredentialsRequiredDialog
					open={credentialsGateOpen}
					onOpenChange={setCredentialsGateOpen}
					profile={profile}
				/>
			) : null}
			<RejectReviewDialog
				request={request}
				open={declineOpen}
				onOpenChange={setDeclineOpen}
				onSuccess={() => router.push("/appointments?tab=reviews" as Route)}
			/>
			<PublicPoolCancelDialog
				open={cancelDialogOpen}
				onOpenChange={setCancelDialogOpen}
				hasAssignedEnp={Boolean(request.enpId)}
				pending={cancelMutation.isPending}
				onConfirm={poolAction => void cancelRequest(poolAction)}
			/>

			<header className="min-w-0 space-y-4">
				<Link
					href={
						(cameFromTransactions
							? "/transactions"
							: isEnp
								? "/appointments"
								: "/upload-document") as Route
					}
					className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ml-2 w-fit")}
				>
					<HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} className="size-4" />
					{cameFromTransactions
						? "Back to transactions"
						: isEnp
							? "Back to appointments"
							: "Back to upload list"}
				</Link>

				<div className="min-w-0 space-y-3">
					<div className="min-w-0 space-y-2">
						{waitingQuoteMobileLayout || enpQuoteSentMobileLayout ? (
							<h1 className="sr-only">{request.title}</h1>
						) : clientIenApprovedMobileLayout ? (
							<h1 className="text-2xl leading-tight font-semibold text-pretty">{request.title}</h1>
						) : (
							<div className="flex flex-wrap items-center gap-2">
								<h1 className="text-2xl leading-tight font-semibold text-pretty">
									{request.title}
								</h1>
								{request.ctc ? (
									// RON-128: a Certified True Copy shows its own stage, never "Cancelled".
									<Badge variant={request.ctc.stage === "denied" ? "destructive" : "outline"}>
										{CTC_STAGE_LABELS[request.ctc.stage]}
									</Badge>
								) : isMeetingStopped(approvedMeeting) ? (
									<Badge variant="outline" className="border-destructive/40 text-destructive">
										Cancelled
									</Badge>
								) : (
									<Badge variant={REVIEW_STATUS_VARIANT[request.status]}>{pageStatusLabel}</Badge>
								)}
							</div>
						)}
						<CtcDecisionPanel request={request} viewerIsAssignedEnp={isAssignedProvider} />
						{request.ctc?.stage === "certified_released" &&
						(isRequestClient || isAssignedProvider) ? (
							// RON-151: the sealed certified copy, not the uncertified source preview.
							<div>
								<CtcCertifiedCopyButton
									reviewRequestId={request.id}
									referenceNo={request.ctc.referenceNo}
								/>
							</div>
						) : null}
						{isRequestClient && ctcPaymentOpen && request.quoteAppointmentId ? (
							// RON-141: choose a method, then pay (direct-payment proof or AltPayNet).
							<CtcPaymentSection
								quoteAppointmentId={request.quoteAppointmentId}
								feePhp={request.quoteTotalPhp ?? null}
								paymentStatus={quotePaymentStatus}
							/>
						) : null}
						{!waitingQuoteMobileLayout &&
						!enpQuoteSentMobileLayout &&
						!clientIenApprovedMobileLayout ? (
							<p className="text-muted-foreground text-sm">
								{request.enpName
									? request.enpName
									: request.status === "open"
										? "Shared pool — waiting for a notary to approve"
										: "Waiting for ENP assignment"}
							</p>
						) : null}
						{isEnp && request.companyRetainerName?.trim() ? (
							<p className="text-sm" role="status">
								<span className="font-medium">Client noted company retainer: </span>
								{request.companyRetainerName.trim()}
							</p>
						) : null}
						{request.note?.trim() ? (
							<div
								className="flex max-w-2xl items-start gap-2 rounded-md bg-blue-500/10 px-3 py-2 text-sm text-blue-800 dark:bg-blue-400/10 dark:text-blue-200"
								role="status"
								aria-label={isEnp ? "Client note" : "Your note"}
							>
								<HugeiconsIcon
									icon={Note01Icon}
									className="mt-0.5 size-4 shrink-0"
									strokeWidth={1.8}
								/>
								<p className="min-w-0 leading-relaxed">
									<span className="font-medium">{isEnp ? "Client note: " : "Your note: "}</span>
									<span className="whitespace-pre-wrap">{request.note.trim()}</span>
								</p>
							</div>
						) : null}
						{shouldShowSessionRecord({
							notarizationComplete: request.notarizationComplete,
							appointmentPurpose: request.appointmentPurpose,
							entries: request.participantsTimeline,
						}) ? (
							<SessionRecord entries={request.participantsTimeline ?? []} className="max-w-2xl" />
						) : null}
					</div>

					{mobileClientLayout &&
					!waitingQuoteMobileLayout &&
					!clientIenApprovedMobileLayout &&
					!isMeetingStopped(approvedMeeting) ? (
						<MobileTransactionSummaryCard
							modeLabel={mobileModeLabel}
							scheduleNote={
								showWaitingForSchedule ? "Start opens at the scheduled meeting time" : null
							}
						/>
					) : null}

					{!isMeetingStopped(approvedMeeting) ? (
						enpQuoteSentMobileLayout ? (
							<EnpQuoteSentStatusCard
								code={request.title}
								statusLabel={pageStatusLabel}
								clientName={request.clientName}
								proofSubmitted={externalPaymentSubmitted}
							/>
						) : isEnp ? (
							<NextStepBanner
								className="w-full min-w-0"
								step={withSessionProgress(
									isCtc && ctcPaymentUi.enpStep
										? ctcPaymentUi.enpStep
										: enpReviewNextStep(request, {
												detailsReviewBlocked: edstBlocksOpenIen || edstBlocksStartRen,
											}),
									"enp"
								)}
								tone={sessionProgressBannerTone}
								onAction={
									request.ctc && showCertifyAction ? () => void openIenSession() : undefined
								}
								actionDisabled={request.ctc ? quicksignBusy || edstBlocksOpenIen : undefined}
							>
								{showSessionProgress ? (
									<SessionProgressIndicator
										currentIndex={sessionProgressCurrent}
										className="border-primary/15 mt-3 border-t pt-3 md:px-6"
									/>
								) : null}
							</NextStepBanner>
						) : waitingQuoteMobileLayout ? (
							<>
								<WaitingQuoteCard
									statusLabel={reviewStatusLabel(
										request.status,
										request.approvedPath,
										request.notarizationComplete
									)}
									offersOpenUntil={request.offersOpenUntil}
									reviewRequestId={request.id}
									claimToken={request.claimToken}
									showShare={showClientClaimShare}
									message={
										waitingQuoteSentMobile
											? (clientStep?.instruction ??
												"Your quote is ready. Review and pay it to confirm the session.")
											: waitingPendingMobile
												? "Waiting for the ENP to review and send your quote."
												: undefined
									}
									timerMode={waitingPendingMobile ? "send-quote" : "offer"}
									showTimer={!waitingQuoteSentMobile}
								/>
								<NotarizationModeRow modeLabel={mobileModeLabel} />
							</>
						) : clientIenApprovedMobileLayout ? (
							<ClientIenApprovedMobile
								request={request}
								statusLabel={pageStatusLabel}
								nextStep={clientStep}
								documents={clientIenApprovedDocuments}
								replace={
									uploadViewer === "client" && !request.ctc
										? {
												viewer: "client",
												canUploadVersions,
												closedReason: uploadClosedReason,
											}
										: null
								}
								sign={{
									documents: ienSignDocuments,
									activeIenSigning: activeIenSigningForLiveSign,
									currentIndex: ienSignCurrentIndex,
									locationPending: Boolean(activeIenSigning) && !ienEnpAnchorQ.data?.anchorFresh,
								}}
								cancel={
									showClientAppointmentCancel &&
									approvedMeeting &&
									canClientCancelAppointment(
										approvedMeeting.status,
										approvedMeeting.sessionMode
									) ? (
										<ClientCancelAppointmentButton
											appointment={approvedMeeting}
											onCancelled={() => {
												void approvedMeetingQ.refetch()
												void requestQ.refetch()
											}}
										/>
									) : null
								}
								showChat={showChatButton}
								onOpenChat={() => setChatOpen(true)}
								hideSign={clientUploaderRequesterOnly}
							/>
						) : profile?.id === request.clientId && !signIenOwnsPresenceAction ? (
							<NextStepBanner
								className="w-full min-w-0"
								step={withSessionProgress(clientStep, "client")}
								tone={sessionProgressBannerTone}
								onAction={clientStepAction}
								actionDisabled={
									clientStep?.action === VERIFY_PRESENCE_AND_SIGN_ACTION &&
									!ienEnpAnchorQ.data?.anchorFresh
								}
							>
								{showSessionProgress ? (
									<SessionProgressIndicator
										currentIndex={sessionProgressCurrent}
										className="border-primary/15 mt-3 border-t pt-3 md:px-6"
									/>
								) : null}
								{clientMixedRequesterOnly ? (
									<p className="text-muted-foreground mt-2 text-xs leading-relaxed">
										{MIXED_REQUESTER_ONLY_CLIENT_NOTE}
									</p>
								) : null}
							</NextStepBanner>
						) : null
					) : null}

					<div
						className={cn(
							"flex min-w-0 flex-col gap-3 lg:flex-row lg:items-start lg:justify-between",
							(waitingQuoteMobileLayout ||
								enpQuoteSentMobileLayout ||
								clientIenApprovedMobileLayout) &&
								"hidden"
						)}
					>
						<div className="flex min-w-0 flex-wrap items-center gap-2">
							{!isEnp && pendingEnbSignAppointmentId && !enbHandledInIenFlow ? (
								<Link
									href={`/appointments/${pendingEnbSignAppointmentId}/enb-sign` as Route}
									className={buttonVariants()}
								>
									{CONFIRM_NOTARIAL_BOOK_ACTION}
								</Link>
							) : null}
							{showChatButton && !mobileActionBar && !enpQuoteSentMobileLayout ? (
								<Button
									type="button"
									variant="outline"
									className="relative"
									onClick={() => setChatOpen(true)}
								>
									QChat
									<DmPeerUnreadBadge peerUserId={chatPeerId} />
								</Button>
							) : null}
							{isRequestClient &&
							request.status === "quote_sent" &&
							externalPaymentPending &&
							!waitingQuoteMobileLayout ? (
								<span className="text-muted-foreground text-sm font-medium">
									Waiting for the ENP&apos;s approval
								</span>
							) : null}
							{isRequestClient &&
							request.status === "quote_sent" &&
							!externalPaymentPending &&
							!request.ctc &&
							!waitingQuoteMobileLayout ? (
								<Button type="button" onClick={() => setReviewQuoteOpen(true)}>
									Review quote
								</Button>
							) : null}
							{isEnp && request.status === "open" && request.enpId ? (
								<Button
									type="button"
									onClick={() => void approveUpload()}
									disabled={
										claimMutation.isPending ||
										Boolean(request.alreadyApprovedByViewer) ||
										Boolean(request.viewerBusyWithExclusiveUpload)
									}
									title={
										request.alreadyApprovedByViewer
											? "You already approved this upload once"
											: request.viewerBusyWithExclusiveUpload
												? "You already have 3 active approvals. Finish or release one before approving another"
												: undefined
									}
								>
									{claimMutation.isPending ? "Approving…" : "Approve"}
								</Button>
							) : null}
							{!isEnp &&
							request.status === "pending" &&
							request.enpId &&
							!request.ctc &&
							!waitingQuoteMobileLayout ? (
								<span className="text-muted-foreground text-sm">
									{`${request.enpName ?? `Your ${assignedEnpRoleLabel(request)}`} approved this upload and will send a quote next.`}
								</span>
							) : null}
							{isEnp && request.status === "pending" && !request.ctc ? (
								<Button type="button" onClick={openSendQuote}>
									Send quote
								</Button>
							) : null}
							{canDeclineReview && !enpQuoteSentMobileLayout ? (
								<Button
									type="button"
									variant="outline"
									className="hover:border-destructive hover:text-destructive"
									onClick={() => setDeclineOpen(true)}
								>
									{request.status === "quote_sent" ? "Cancel quote" : "Decline"}
								</Button>
							) : null}
							{showClientAppointmentCancel && approvedMeeting && !mobileActionBar ? (
								<ClientCancelAppointmentButton appointment={approvedMeeting} />
							) : null}
							{isAssignedEnp &&
							approvedMeeting &&
							!request.notarizationComplete &&
							!notarizationCompleteBlocksCancel({
								appointmentPurpose: approvedMeeting.appointmentPurpose,
								enbSigningStatus: approvedMeeting.enbSigningStatus,
							}) ? (
								<EnpCancelAppointmentButton
									appointment={approvedMeeting}
									onCancelled={() => {
										void approvedMeetingQ.refetch()
										void requestQ.refetch()
									}}
								/>
							) : null}
							{!enpQuoteSentMobileLayout &&
							isAssignedEnp &&
							request.status === "quote_sent" &&
							// RON-200: a CTC stays quote_sent after payment; offer the notice only while unpaid.
							(!isCtc || ctcPaymentUi.showSendPaymentNotice) &&
							request.quoteAppointmentId &&
							quoteRequiresClientPayment({
								quotePaymentChannel: request.quotePaymentChannel,
								quoteExternalPaidFeePhp: request.quoteExternalPaidFeePhp,
								quoteTotalPhp: request.quoteTotalPhp ?? 0,
							}) ? (
								<QuotePaymentDeadlineControl
									inline
									appointmentId={request.quoteAppointmentId}
									quoteExpiresAt={request.quoteExpiresAt}
								/>
							) : null}
							{showIenSigningLink && approvedMeetingHref ? (
								<Link
									href={
										buildIenSignHref({
											appointmentId: approvedMeetingAppointmentId ?? "",
											role: "principal",
										}) as Route
									}
									className={buttonVariants()}
								>
									Open signing link
								</Link>
							) : null}
							{showClientIenSignActions && !multipleIenDocuments ? (
								<ClientIenSignActions
									documents={ienSignDocuments}
									activeIenSigning={activeIenSigningForLiveSign}
									currentIndex={ienSignCurrentIndex}
									actionDisabled={!ienEnpAnchorQ.data?.anchorFresh}
									layout="single"
								/>
							) : null}
							{showStartMeeting &&
							approvedMeetingHref &&
							startMeetingLabel === "Start REN" &&
							isAssignedEnp &&
							edstBlocksStartRen ? (
								<TooltipProvider delay={150}>
									<Tooltip>
										<TooltipTrigger
											render={
												<span tabIndex={0}>
													<Button type="button" disabled>
														{startMeetingLabel}
													</Button>
												</span>
											}
										/>
										<TooltipContent>{EDST_SESSION_START_BLOCKED_TITLE}</TooltipContent>
									</Tooltip>
								</TooltipProvider>
							) : null}
							{showStartMeeting &&
							approvedMeetingHref &&
							!showMobileStartPrimary &&
							!(startMeetingLabel === "Start REN" && isAssignedEnp && edstBlocksStartRen) ? (
								<Link href={`${approvedMeetingHref}/lobby` as Route} className={buttonVariants()}>
									{startMeetingLabel}
								</Link>
							) : null}
							{showPrepareLobby && approvedMeetingHref ? (
								<>
									<Button
										type="button"
										disabled
										title="Start opens shortly before the scheduled signing time."
									>
										{startMeetingLabel}
									</Button>
									<Link
										href={`${approvedMeetingHref}/lobby` as Route}
										className={buttonVariants({ variant: "outline" })}
									>
										Prepare lobby
									</Link>
								</>
							) : null}
							{showJoinMeeting && approvedMeetingHref && !showMobileJoinPrimary ? (
								<Link href={`${approvedMeetingHref}/lobby` as Route} className={buttonVariants()}>
									{joinMeetingLabel}
								</Link>
							) : null}
							{hasSplitRenChildren && (isAssignedEnp || isClientForApprovedMeeting) ? (
								<SplitRenChildMeetingActions
									childAppointmentIds={childAppointmentIds}
									slots={signerSlots}
									viewerIsEnp={isAssignedEnp}
									hideClientMeetingActions={clientUploaderRequesterOnly}
								/>
							) : null}
							{showWaitingForSchedule && !mobileClientLayout ? (
								<span className="text-muted-foreground text-xs">
									Start opens at the scheduled meeting time
								</span>
							) : null}
							{showCertifyAction ? (
								<Button
									type="button"
									onClick={() => void openIenSession()}
									disabled={quicksignBusy || edstBlocksOpenIen}
									title={edstBlocksOpenIen ? VIEW_DETAILS_REVIEW_REQUIRED_TITLE : undefined}
								>
									{quicksignBusy
										? "Opening..."
										: request.ctc
											? CERTIFY_CTC_ACTION
											: "Open IEN session"}
								</Button>
							) : null}
							{canOpenIen && edstBlocksOpenIen ? (
								<span className="text-muted-foreground text-xs">
									{VIEW_DETAILS_REVIEW_REQUIRED_TITLE} Save the eDST details below to enable the
									session.
								</span>
							) : null}
							{showClientRequestCancel && !mobileActionBar ? (
								<Button
									type="button"
									variant="outline"
									className="hover:border-destructive hover:text-destructive"
									onClick={cancelClientRequest}
									disabled={cancelMutation.isPending}
								>
									Cancel
								</Button>
							) : null}
						</div>
						{(request.status === "pending" || request.status === "open") &&
						request.offersOpenUntil &&
						!waitingQuoteMobileLayout ? (
							<MarketplaceOfferCountdown
								className="w-full min-w-0 shrink-0 lg:max-w-sm"
								offersOpenUntil={request.offersOpenUntil}
								isEnp={isEnp}
								mode={request.status === "pending" ? "send-quote" : "offer"}
							/>
						) : null}
					</div>
				</div>
			</header>

			{enpQuoteSentMobileLayout ? (
				<div className="space-y-3">
					{request.quoteAppointmentId ? (
						<EnpDirectPaymentCard appointmentId={request.quoteAppointmentId} />
					) : null}
					{request.quoteExpiresAt ? (
						<QuotePaymentCountdown
							className="min-w-0"
							quoteSentAt={request.quoteSentAt}
							quoteExpiresAt={request.quoteExpiresAt}
							paused={quotePaymentTimerPaused(quotePaymentStatus)}
						/>
					) : null}
					<EnpSigningPartiesCards request={request} fallbackModeLabel={mobileModeLabel} />
					<EnpSessionDetailsCard
						requestedLabel={
							!HIDE_SCHEDULE_TIMES && request.proposedSlots[0]
								? formatClientRequestedTime(request.proposedSlots[0])
								: null
						}
						quoteLabel={
							request.quoteSentAt
								? totalPhp
									? formatPhp(totalPhp)
									: typeof request.quoteExternalPaidFeePhp === "number" &&
										  request.quoteExternalPaidFeePhp > 0
										? `Billing arrangement · ${formatPhp(request.quoteExternalPaidFeePhp)}`
										: "No notarial fee"
								: null
						}
						recordingLabel={recordingLabel}
						meetingAddress={request.quoteMeetingAddress}
						durationLabel={consultationDurationLabel}
					>
						<ConsultationScheduleSummary request={request} viewer="enp" />
					</EnpSessionDetailsCard>
					{previewKyc ? (
						<EnpClientIdCard
							kyc={previewKyc}
							document={
								selectedPreview && !selectedPreview.removedReason
									? {
											fileObjectId: selectedPreview.fileObjectId,
											displayName: selectedPreview.displayName ?? "Document",
										}
									: null
							}
						/>
					) : null}
					{enpSheetDocuments.length === 0 && uploadViewer !== "other" ? (
						<section
							aria-label="Documents"
							className="bg-card flex items-center justify-between gap-3 rounded-2xl border p-3.5 shadow-xs"
						>
							<h2 className="text-[15px] font-semibold">Documents</h2>
							<UploadReviewFileVersionButton
								request={request}
								documents={request.files.map(file => ({
									documentKey: file.documentKey ?? file.fileObjectId,
									displayName: file.displayName,
								}))}
								viewer={uploadViewer}
								disabledReason={
									canUploadVersions
										? (uploadClosedReason ?? undefined)
										: "Available after the client has paid the quote"
								}
								className="h-11 shrink-0 px-4 text-sm"
							/>
						</section>
					) : null}
				</div>
			) : null}

			{!enpQuoteSentMobileLayout && request.status === "quote_sent" && request.quoteExpiresAt ? (
				<QuotePaymentCountdown
					className="min-w-0"
					quoteSentAt={request.quoteSentAt}
					quoteExpiresAt={request.quoteExpiresAt}
					paused={quotePaymentTimerPaused(quotePaymentStatus)}
				/>
			) : null}

			{showClientIenSignActions && multipleIenDocuments && !clientIenApprovedMobileLayout ? (
				<ClientIenSignActions
					documents={ienSignDocuments}
					activeIenSigning={activeIenSigningForLiveSign}
					currentIndex={ienSignCurrentIndex}
					actionDisabled={!ienEnpAnchorQ.data?.anchorFresh}
					layout="list"
				/>
			) : null}

			{showHybridSetupPanel ? (
				<HybridSetupPanel
					viewer={hybridPanelViewer}
					request={request}
					// The client confirms inside the Review quote dialog; secretaries only view.
					readOnly={isSecretary || (!isEnp && request.status === "quote_sent")}
				/>
			) : null}

			{showEdstDetails ? (
				<EdstDetailsCard source={edstDetailsTarget.source} id={edstDetailsTarget.id} />
			) : null}

			{showHybridSignerSetup && approvedMeeting ? (
				<HybridSignerSetupCard
					appointmentId={approvedMeeting.id}
					fallbackClientAppearance={approvedMeeting.clientAppearanceMode ?? null}
				/>
			) : null}

			{previewRows.length > 0 &&
			!waitingQuoteMobileLayout &&
			!enpQuoteSentMobileLayout &&
			!clientIenApprovedMobileLayout ? (
				<Card className="min-w-0">
					<CardHeader
						className={cn(
							"flex min-w-0 flex-col items-stretch gap-3 sm:flex-row sm:items-start sm:justify-between",
							mobileClientLayout && "flex-row items-start justify-between"
						)}
					>
						<div className="min-w-0 space-y-1.5">
							<CardTitle>Documents</CardTitle>
							<CardDescription>
								{request.ctc
									? request.ctc.stage === "certified_released"
										? CTC_SOURCE_COPY_LOCKED_NOTE
										: principalCtcLocked
											? `${CTC_SOURCE_COPY_LOCKED_NOTE} ${CTC_PREVIEW_LOCKED_NOTE}`
											: `${CTC_SOURCE_COPY_LOCKED_NOTE} ${CTC_UNCERTIFIED_PREVIEW_NOTE}`
									: isEnp
										? "Review the document beside the client’s government ID."
										: clientEditsDocuments
											? "You can replace or remove a document until the notary sends a quote."
											: canUploadVersions
												? "The ENP and the client can upload new versions. Only the highlighted latest version is signed."
												: "The ENP and the client can upload new versions after the client has paid the quote."}
							</CardDescription>
						</div>
						{uploadViewer !== "other" && !request.ctc && !clientEditsDocuments ? (
							<UploadReviewFileVersionButton
								request={request}
								documents={request.files.map(file => ({
									documentKey: file.documentKey ?? file.fileObjectId,
									displayName: file.displayName,
								}))}
								viewer={uploadViewer}
								disabledReason={
									canUploadVersions
										? (uploadClosedReason ?? undefined)
										: "Available after the client has paid the quote"
								}
								className={mobileClientLayout ? "h-11 shrink-0 px-4 text-sm" : "shrink-0"}
							/>
						) : null}
					</CardHeader>
					<CardContent className="space-y-4">
						{uploadViewer !== "other" && !mobileClientLayout ? (
							<Alert>
								<AlertDescription>{DOCUMENT_REVIEW_REPLACE_ADVISORY}</AlertDescription>
							</Alert>
						) : null}
						<ul className="grid min-w-0 gap-2">
							{previewRows.map(row => {
								const selected = selectedPreview?.fileObjectId === row.fileObjectId
								const showReplace =
									uploadViewer !== "other" && !request.ctc && row.latest && !row.removedReason
								const sourceFile = request.files.find(
									file => file.fileObjectId === row.fileObjectId
								)
								const notarizedReady =
									sourceFile?.notarizedResult?.status === "completed" &&
									Boolean(sourceFile.notarizedResult.appointmentId) &&
									Boolean(
										sourceFile.notarizedResult.signingDocumentFileId ?? sourceFile.fileObjectId
									)
								return (
									<li
										key={row.fileObjectId}
										className={cn(
											"flex min-w-0 flex-col gap-2 rounded-lg border px-3 py-2 text-sm sm:flex-row sm:items-center",
											row.removedReason
												? "bg-muted/40 text-muted-foreground opacity-70"
												: row.latest
													? "border-primary bg-primary/10 ring-primary/40 ring-1"
													: "bg-muted/30 opacity-70",
											selected && !row.removedReason && "ring-primary ring-2",
											mobileClientLayout && "rounded-xl p-3"
										)}
									>
										<button
											type="button"
											aria-pressed={selected}
											onClick={() => setSelectedFileId(row.fileObjectId)}
											className="flex w-full min-w-0 flex-1 items-center gap-3 text-left"
										>
											<div className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg text-xs font-semibold">
												PDF
											</div>
											<div className="min-w-0 flex-1">
												<div className="flex min-w-0 flex-wrap items-center gap-2">
													<p
														className={cn(
															"max-w-full min-w-0 truncate font-medium",
															row.removedReason && "line-through"
														)}
														title={row.displayName ?? undefined}
													>
														{row.displayName ?? "Document"}
													</p>
													{row.latest && !row.removedReason ? (
														<Badge>Used for signing</Badge>
													) : null}
												</div>
												{row.removedReason ? (
													<p className="text-muted-foreground text-xs">
														Removed — {row.removedReason}
													</p>
												) : null}
												{row.sizeLabel && !row.removedReason ? (
													<p className="text-muted-foreground text-xs">
														{row.sizeLabel}
														{row.latest ? " · Latest version" : ""}
													</p>
												) : null}
											</div>
										</button>
										{clientEditsDocuments && row.latest && !row.removedReason ? (
											<div className="flex w-full shrink-0 justify-end gap-2 sm:w-auto">
												<ReplaceReviewFileButton
													request={request}
													fileObjectId={row.fileObjectId}
													displayName={row.displayName}
												/>
												<RemoveReviewFileButton
													request={request}
													fileObjectId={row.fileObjectId}
													displayName={row.displayName}
												/>
											</div>
										) : showReplace ? (
											<div
												className={cn(
													"flex w-full shrink-0 justify-end sm:w-auto",
													mobileClientLayout && "justify-start pl-12"
												)}
											>
												<ReplaceReviewFileVersionButton
													request={request}
													documentKey={row.documentKey}
													displayName={row.displayName}
													viewer={uploadViewer}
													className={mobileClientLayout ? "h-11 px-5 text-sm" : undefined}
													disabled={!canUploadVersions}
													disabledReason={
														canUploadVersions
															? (uploadClosedReason ?? undefined)
															: "Available after the client has paid the quote"
													}
												/>
											</div>
										) : null}
										{notarizedReady &&
										!principalCtcLocked &&
										sourceFile?.notarizedResult?.appointmentId ? (
											<div className="w-full min-w-0 sm:ml-auto sm:w-auto">
												<QuicksignNotarizedPdfActions
													// Project URL is ENP-only; clients use the meeting document route.
													quicksignProjectId={isEnp ? sourceFile.quicksignProjectId : null}
													appointmentId={sourceFile.notarizedResult.appointmentId}
													documentFileId={
														sourceFile.notarizedResult.signingDocumentFileId ?? row.fileObjectId
													}
													documentTitle={row.displayName ?? "Document"}
													registrySynced
													canAccessNotarized
												/>
											</div>
										) : null}
									</li>
								)
							})}
						</ul>
						{uploadViewer !== "other" && mobileClientLayout ? (
							<p className="text-muted-foreground text-sm leading-relaxed">
								{DOCUMENT_REVIEW_REPLACE_ADVISORY}
							</p>
						) : null}
						{!mobileClientLayout ? <SigningPartiesOnRequest request={request} /> : null}
						{selectedPreview && !mobileClientLayout && principalCtcLocked ? (
							<CtcPreviewLockedPlaceholder />
						) : null}
						{selectedPreview && !mobileClientLayout && !principalCtcLocked ? (
							<CollapsibleDocumentPreview displayName={selectedPreview.displayName ?? "Document"}>
								<DocumentPreviewWithKycPanel
									fileObjectId={selectedPreview.fileObjectId}
									displayName={selectedPreview.displayName ?? "Document"}
									kyc={previewKyc}
									className="min-h-[32rem]"
								/>
							</CollapsibleDocumentPreview>
						) : null}
						{isClientForApprovedMeeting &&
						approvedMeeting?.status === "cancelled" &&
						approvedMeeting.activeReassignmentProposal ? (
							<AppointmentEnpChangeRequestPanel appointment={approvedMeeting} />
						) : null}
						{!approvedMeeting ? (
							<ConsultationScheduleSummary request={request} viewer={isEnp ? "enp" : "client"} />
						) : null}
						{showClientClaimShare ? (
							<DocumentReviewClaimShare
								reviewRequestId={request.id}
								claimToken={request.claimToken}
								variant="panel"
							/>
						) : null}
					</CardContent>
				</Card>
			) : (
				<div className="space-y-4">
					{isClientForApprovedMeeting &&
					approvedMeeting?.status === "cancelled" &&
					approvedMeeting.activeReassignmentProposal ? (
						<AppointmentEnpChangeRequestPanel appointment={approvedMeeting} />
					) : null}
					{!approvedMeeting && !enpQuoteSentMobileLayout ? (
						<ConsultationScheduleSummary request={request} viewer={isEnp ? "enp" : "client"} />
					) : null}
					{showClientClaimShare && !waitingQuoteMobileLayout ? (
						<DocumentReviewClaimShare
							reviewRequestId={request.id}
							claimToken={request.claimToken}
							variant="panel"
						/>
					) : null}
				</div>
			)}

			{mobileClientLayout && !clientIenApprovedMobileLayout && previewRows.length > 0 ? (
				<SigningPartiesOnRequest
					request={request}
					layout="cards"
					hideModeLine={waitingQuoteMobileLayout}
				/>
			) : null}
			{mobileClientLayout && selectedPreview && principalCtcLocked ? (
				<CtcPreviewLockedPlaceholder />
			) : null}
			{mobileClientLayout &&
			!waitingQuoteMobileLayout &&
			!clientIenApprovedMobileLayout &&
			selectedPreview &&
			!principalCtcLocked ? (
				<MobileDocumentPreviewCard
					key={selectedPreview.fileObjectId}
					fileObjectId={selectedPreview.fileObjectId}
					displayName={selectedPreview.displayName ?? "Document"}
				/>
			) : null}

			<div className={cn("space-y-4", clientIenApprovedMobileLayout && "hidden")}>
				<ContactDetailsCard
					request={request}
					enpPhone={viewerIsAssignedEnp ? profile?.phone : null}
					enpEmail={viewerIsAssignedEnp ? profile?.email : null}
					waitingVariant={
						waitingQuoteMobileLayout
							? waitingPendingMobile || waitingQuoteSentMobile
								? "pending"
								: "open"
							: undefined
					}
					enpRoleLabel={isConsultation ? "Lawyer" : "ENP"}
					accordion={enpQuoteSentMobileLayout}
				>
					{request.quoteSentAt && !waitingQuoteMobileLayout ? (
						<div className="space-y-1">
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								Quote
							</p>
							<p className="text-sm font-medium">
								{totalPhp
									? formatPhp(totalPhp)
									: typeof request.quoteExternalPaidFeePhp === "number" &&
										  request.quoteExternalPaidFeePhp > 0
										? `Billing arrangement · ${formatPhp(request.quoteExternalPaidFeePhp)}`
										: "No notarial fee"}
							</p>
						</div>
					) : null}
					{!waitingQuoteMobileLayout ? (
						<div className="space-y-1">
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								Documents
							</p>
							<p className="text-sm font-medium">
								{request.files.length} document{request.files.length === 1 ? "" : "s"}
							</p>
						</div>
					) : null}
					{request.quoteMeetingAddress ? (
						<div className="space-y-1 sm:col-span-2">
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								Meeting address
							</p>
							<p className="text-sm font-medium whitespace-pre-wrap">
								{request.quoteMeetingAddress}
							</p>
						</div>
					) : null}
					{consultationDurationLabel ? (
						<div className="space-y-1">
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								Duration
							</p>
							<p className="text-sm font-medium">{consultationDurationLabel}</p>
						</div>
					) : null}
					{!HIDE_SCHEDULE_TIMES &&
					isApprovedMeeting &&
					meetingScheduleIso &&
					!showSplitSignerSchedules ? (
						<div className="space-y-1 sm:col-span-2">
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								Schedule
							</p>
							<p className="text-sm font-medium">{formatSlotIso(meetingScheduleIso)}</p>
						</div>
					) : null}
					{!HIDE_SCHEDULE_TIMES && showSplitSignerSchedules ? (
						<div className="space-y-2 sm:col-span-2">
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								Signer schedules
							</p>
							<ul className="space-y-1.5">
								{nonEnpSignerSlots.map((slot, index) => (
									<li key={`${slot.role}-${slot.scheduledAt}-${index}`} className="text-sm">
										<span className="font-medium">{roleLabelForSignerSchedule(slot.role)}</span>
										<span className="text-muted-foreground">
											{" "}
											· {formatSignerScheduleLabel(slot.scheduledAt)}
										</span>
									</li>
								))}
							</ul>
							<p className="text-muted-foreground text-xs leading-relaxed">
								You sign last in each signer meeting.
							</p>
						</div>
					) : null}
					{recordingLabel ? (
						<div className="space-y-1 sm:col-span-2">
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								Recording
							</p>
							<p className="text-sm font-medium">{recordingLabel}</p>
							{!waitingQuoteMobileLayout ? (
								<p className="text-muted-foreground text-xs leading-relaxed">
									Only parties who opted in can access the session recordings after the meeting.
								</p>
							) : null}
						</div>
					) : null}
				</ContactDetailsCard>
				{typeof request.quoteExternalPaidFeePhp === "number" &&
				request.quoteExternalPaidFeePhp > 0 ? (
					<ExternalPaidQuoteStatement
						lines={
							request.files.length > 0
								? request.files.map(file => ({
										label: file.displayName ?? file.documentType ?? "Document",
									}))
								: [{ label: "Consultation" }]
						}
						externalPaidFeePhp={request.quoteExternalPaidFeePhp}
						reference={request.id}
						clientName={request.clientName}
						enpName={request.enpName}
						issuedAt={request.quoteSentAt}
						canDownload={approvedMeeting?.status === "ended"}
					/>
				) : null}
				{showNotarizedDocumentCard && approvedMeeting ? (
					<NotarizedDocumentCard appointmentId={approvedMeeting.id} enabled />
				) : null}
				{approvedMeeting?.status === "ended" ? (
					<AppointmentPaymentReceiptDisclosure
						isConsultation={approvedMeeting.appointmentPurpose === "consultation"}
						appointmentId={approvedMeeting.id}
						appointmentTitle={approvedMeeting.title}
						status={approvedMeeting.status}
						variant="compact"
						presentation="dialog"
						className="w-full"
						billingArrangementFeePhp={request.quoteExternalPaidFeePhp}
					/>
				) : null}
				{!enpQuoteSentMobileLayout &&
				canReviewExternalPayment &&
				request.quoteAppointmentId &&
				(isCtc ? ctcPaymentUi.showProofReviewCard : request.status === "quote_sent") ? (
					<>
						{(!isCtc || ctcPaymentUi.showSendPaymentNotice) && (
							<MarketplaceOfferCountdown
								offersOpenUntil={request.offersOpenUntil}
								isEnp
								paused={externalPaymentSubmitted}
							/>
						)}
						<ExternalPaymentReviewCard appointmentId={request.quoteAppointmentId} />
					</>
				) : null}
				{canReviewExternalPayment &&
				request.quoteAppointmentId &&
				ctcPaymentUi.showPaymentConfirmedReadonly ? (
					<ExternalPaymentReviewCard
						appointmentId={request.quoteAppointmentId}
						variant="confirmed-readonly"
					/>
				) : null}
				{isRequestClient &&
				(isCtc
					? ctcPaymentUi.showClientProofSubmittedCallout
					: request.status === "quote_sent" && externalPaymentPending) ? (
					<DetailReviewCallout className="border-primary/30 bg-primary/5">
						<p className="font-medium">
							{isCtc
								? "Waiting for the ENP's confirmation of your payment"
								: "Waiting for the ENP's approval"}
						</p>
						<p className="text-muted-foreground mt-0.5">
							Your proof of payment was submitted
							{isCtc
								? ". Your notary will confirm it before certifying the copy."
								: ". The Review quote button will return if the ENP rejects the payment."}
						</p>
					</DetailReviewCallout>
				) : null}
				{isRequestClient && request.status === "quote_sent" && externalPaymentRejected ? (
					<DetailReviewCallout className="border-destructive/30 bg-destructive/5">
						<p className="font-medium">Payment rejected by the ENP</p>
						<p className="text-muted-foreground mt-0.5">
							{quotePaymentStatus?.externalPayment?.rejectionReason ??
								"Please review the payment details and submit a new proof."}
						</p>
					</DetailReviewCallout>
				) : null}
			</div>

			{waitingQuoteMobileLayout ? (
				<>
					{/* Room so the content above stays reachable over the collapsed sheet. */}
					<div
						aria-hidden
						className={
							showMobileChatFab
								? "h-[calc(14.5rem+max(1rem,env(safe-area-inset-bottom)))]"
								: "h-[calc(11rem+max(1rem,env(safe-area-inset-bottom)))]"
						}
					/>
					<UploadedDocumentsSheet
						documents={waitingSheetDocuments}
						title="Documents"
						label="Documents"
						// Collapsed peek: just the Cancel row (h-12 over a max(1rem, safe) inset), so the
						// Documents header sits right above Cancel with no extra gap.
						collapsedBottomSpacerClassName="h-[calc(3rem+max(1rem,env(safe-area-inset-bottom)))]"
						floatingAction={
							showMobileChatFab ? (
								<Button
									type="button"
									size="icon"
									aria-label="QChat"
									className="bg-primary text-primary-foreground relative size-13 rounded-full shadow-[0_4px_14px_rgb(0_0_0/0.25)]"
									onClick={() => setChatOpen(true)}
								>
									<HugeiconsIcon icon={BubbleChatIcon} strokeWidth={2} className="size-6" />
									<DmPeerUnreadBadge peerUserId={chatPeerId} />
								</Button>
							) : undefined
						}
						hint={
							clientEditsDocuments
								? "You can replace or remove a document until a notary sends a quote."
								: undefined
						}
						renderRowActions={
							clientEditsDocuments
								? doc => (
										<div className="space-y-2">
											<div className="grid grid-cols-2 gap-2">
												<ReplaceReviewFileButton
													request={request}
													fileObjectId={doc.fileObjectId}
													displayName={doc.displayName}
													className="h-[42px] w-full rounded-[10px] px-3 text-[13.5px]"
													icon={
														<HugeiconsIcon icon={RepeatIcon} className="size-[18px]" aria-hidden />
													}
												/>
												<RemoveReviewFileButton
													request={request}
													fileObjectId={doc.fileObjectId}
													displayName={doc.displayName}
													className="border-destructive/45 text-destructive hover:text-destructive h-[42px] w-full rounded-[10px] px-3 text-[13.5px] dark:border-rose-400/45 dark:text-rose-300"
													icon={
														<HugeiconsIcon
															icon={Delete02Icon}
															className="size-[18px]"
															aria-hidden
														/>
													}
												/>
											</div>
											{waitingSheetDocuments.length < 2 ? (
												<p className="text-muted-foreground px-0.5 text-xs leading-[1.4]">
													{LAST_REVIEW_FILE_REMOVE_HINT}
												</p>
											) : null}
										</div>
									)
								: undefined
						}
					/>
					{showClientRequestCancel ? (
						<div
							className={cn(
								"pointer-events-none fixed inset-x-0 bottom-0 z-40 grid gap-2.5 px-3 pb-[max(1rem,env(safe-area-inset-bottom))]",
								showMobileReviewQuote ? "grid-cols-2" : "grid-cols-1"
							)}
						>
							<Button
								type="button"
								variant="outline"
								className="bg-card text-destructive hover:text-destructive border-destructive/55 dark:bg-card pointer-events-auto h-12 w-full text-sm font-semibold shadow-[0_2px_8px_rgb(0_0_0/0.14)] dark:border-rose-400/55 dark:text-rose-300"
								onClick={cancelClientRequest}
								disabled={cancelMutation.isPending}
							>
								Cancel
							</Button>
							{showMobileReviewQuote ? (
								<Button
									type="button"
									className="pointer-events-auto h-12 w-full text-sm font-semibold shadow-[0_2px_8px_rgb(0_0_0/0.14)]"
									onClick={() => setReviewQuoteOpen(true)}
								>
									Review quote
								</Button>
							) : null}
						</div>
					) : null}
				</>
			) : enpQuoteSentMobileLayout ? (
				<EnpQuoteSentMobileDock
					request={request}
					documents={enpSheetDocuments}
					uploadViewer={uploadViewer}
					canUploadVersions={canUploadVersions}
					uploadClosedReason={uploadClosedReason}
					chatPeerId={chatPeerId}
					showChat={showChatButton}
					onOpenChat={() => setChatOpen(true)}
					showCancel={canDeclineReview}
					onCancelQuote={() => setDeclineOpen(true)}
					paymentNotice={enpQuotePaymentNotice}
					proofAppointmentId={request.quoteAppointmentId ?? null}
					proofSubmitted={externalPaymentSubmitted}
				/>
			) : mobileActionBar ? (
				<>
					<MobileTransactionActionBarSpacer />
					<MobileTransactionActionBar
						primary={
							showMobileJoinPrimary && approvedMeetingHref ? (
								<Link
									href={`${approvedMeetingHref}/lobby` as Route}
									className={buttonVariants({ size: "lg" })}
								>
									<HugeiconsIcon icon={PlayIcon} strokeWidth={2} className="size-4" />
									{joinMeetingLabel}
								</Link>
							) : showMobileStartPrimary && approvedMeetingHref ? (
								<Link
									href={`${approvedMeetingHref}/lobby` as Route}
									className={buttonVariants({ size: "lg" })}
								>
									<HugeiconsIcon icon={PlayIcon} strokeWidth={2} className="size-4" />
									{startMeetingLabel}
								</Link>
							) : showMobileWaitingPrimary ? (
								<Button
									type="button"
									size="lg"
									disabled
									title="Start opens at the scheduled meeting time"
								>
									<HugeiconsIcon icon={PlayIcon} strokeWidth={2} className="size-4" />
									{startMeetingLabel}
								</Button>
							) : null
						}
						secondary={[
							showChatButton ? (
								<Button
									key="qchat"
									type="button"
									variant="outline"
									className="text-primary relative"
									onClick={() => setChatOpen(true)}
								>
									<HugeiconsIcon icon={BubbleChatIcon} strokeWidth={2} className="size-4" />
									QChat
									<DmPeerUnreadBadge peerUserId={chatPeerId} />
								</Button>
							) : null,
							showClientAppointmentCancel && approvedMeeting ? (
								<div
									key="cancel"
									className="[&>button]:border-destructive/40 [&>button]:text-destructive [&>button]:h-11 [&>button]:w-full [&>button]:text-sm"
								>
									<ClientCancelAppointmentButton appointment={approvedMeeting} />
								</div>
							) : showClientRequestCancel ? (
								<Button
									key="cancel"
									type="button"
									variant="outline"
									className="border-destructive/40 text-destructive"
									onClick={cancelClientRequest}
									disabled={cancelMutation.isPending}
								>
									Cancel
								</Button>
							) : null,
						]}
					/>
				</>
			) : null}
		</div>
	)
}

/** RON-201: stands in for the CTC copy preview until the notary certifies and releases it. */
function CtcPreviewLockedPlaceholder() {
	return (
		<div
			role="status"
			data-testid="ctc-preview-locked"
			className="text-muted-foreground flex min-h-40 items-center justify-center rounded-lg border border-dashed p-6 text-center text-sm"
		>
			{CTC_PREVIEW_LOCKED_NOTE}
		</div>
	)
}
