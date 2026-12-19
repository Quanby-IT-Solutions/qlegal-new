"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { BubbleChatIcon, PlayIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueries, type UseQueryResult } from "@tanstack/react-query"
import { format, parseISO } from "date-fns"
import { toast } from "sonner"

import {
	appointmentSupportsIenSigning,
	documentNotarizationModeLabel,
	quoteRequiresClientPayment,
	sessionUsesVideoMeeting,
	type Appointment,
	type AppointmentAttachment,
	type ListMeetingDocumentSignersResult,
	type UserProfile,
} from "@repo/contracts"

import { EmptyState, ErrorState, LoadingState } from "@/core/components/shared-states"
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
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { cn } from "@/core/lib/utils"
import { orpc } from "@/services/orpc/client"
import {
	useAppointmentQuery,
	useBookingQuotePaymentStatusQuery,
} from "@/features/appointments/api/appointments.hooks"
import { useAppointmentAttachmentsQuery } from "@/features/appointments/api/meeting.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	useDocumentReviewRequestQuery,
	useDocumentReviewRequestsQuery,
} from "@/features/document-review/api/document-review.hooks"
import { IenSessionLaunchDialog } from "@/features/document-review/components/ien-session-launch-dialog"
import {
	MobileTransactionActionBar,
	MobileTransactionActionBarSpacer,
} from "@/features/document-review/components/mobile/mobile-transaction-action-bar"
import { SplitRenChildMeetingActions } from "@/features/document-review/components/split-ren-child-meeting-actions"
import { formatConsultationDurationLabel } from "@/features/document-review/lib/consultation-duration"
import { prepareReviewQuicksignSession } from "@/features/document-review/lib/launch-review-quicksign"
import { isSharedRenSignerSchedule } from "@/features/document-review/lib/ren-signer-meeting-schedules"
import {
	MIXED_REQUESTER_ONLY_CLIENT_NOTE,
	REQUESTER_ONLY_CLIENT_INSTRUCTION,
	uploaderRequesterOnlyScope,
} from "@/features/document-review/lib/uploader-requester-only"
import { reviewIsReadyForEnpIenSession } from "@/features/document-review/lib/review-is-ready-for-enp-ien-session"
import {
	useEdstDocumentsQuery,
	useSessionStartBlockedByEdst,
	useSessionStartBlockedByUnreviewedDetails,
} from "@/features/edst/api/edst.hooks"
import { EdstDetailsCard } from "@/features/edst/components/edst-details-card"
import {
	EDST_SESSION_START_BLOCKED_TITLE,
	edstReceiptIsSaved,
	VIEW_DETAILS_REVIEW_REQUIRED_TITLE,
} from "@/features/edst/lib/edst-session-start-gate"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"
import { DmPeerChatSheet } from "@/features/messages/components/dm-peer-chat-sheet"
import { DmPeerUnreadBadge } from "@/features/messages/components/dm-peer-unread-badge"
import { NotarizedDocumentCard } from "@/features/notary-directory/components/notarized-document-card"
import {
	QsignPreSessionFieldsCard,
	type QsignPreSessionReadiness,
} from "@/features/qsign-signing/components/qsign-pre-session-fields-card"
import { showQsignEnpPreSessionPrep } from "@/features/qsign-signing/lib/field-placement-access"
import { NextStepBanner } from "@/features/session-flow/components/next-step-banner"
import {
	clientAppointmentNextStep,
	CONFIRM_NOTARIAL_BOOK_ACTION,
	enpAppointmentNextStep,
	OPEN_QCHAT_ACTION,
} from "@/features/session-flow/lib/next-step-guidance"
import {
	sessionProgressIndex,
	shouldShowSessionProgress,
} from "@/features/session-flow/lib/session-progress"
import { useLobbyLocationStatusQuery } from "@/features/sessions/api/location-verification.hooks"
import { SessionQreditsConsumedCard } from "@/features/tokens/components/session-qredits-consumed-card"

import {
	appointmentCameFromLobby,
	appointmentLobbyPathFromDetails,
} from "../lib/appointment-lobby-routes"
import { canEnpRescheduleRenAppointment } from "../lib/can-enp-reschedule-ren"
import {
	appointmentCompletedDisplayLabel,
	COMPLETED_STATUS_BADGE_CLASSNAME,
	isAppointmentCompleted,
} from "../lib/completed-status"
import { formatAppointmentTitleDisplay } from "../lib/format-appointment-title"
import { resolveIenClientSigningTurn } from "../lib/ien-client-signing-turn"
import {
	isAppointmentRescheduledWaiting,
	NOTARIZATION_TYPE_LABELS,
	RESCHEDULED_STATUS_BADGE_CLASSNAME,
	sessionModeDisplayLabel,
	type AppointmentStatus,
} from "../lib/labels"
import {
	appointmentUiStatusAfterQuotePayment,
	appointmentWaitingForQuotePayment,
	linkedReviewShowsQuotePaid,
} from "../lib/linked-review-shows-quote-paid"
import {
	isLobbyLocationStatusReadyForRedirect,
	shouldRedirectAppointmentDetailToLobby,
} from "../lib/live-session-lobby-redirect"
import {
	buildIenSignHref,
	canAccessMeetingLobby,
	isInPersonIenNotarizationAppointment,
	isInPersonQuicksignAppointment,
	viewerIsHybridIenBookingClient,
	viewerIsInPersonIenBookingClient,
	viewerSignsOnIenAsBookingClient,
} from "../lib/meeting-access"
import { AppointmentAppliedSavedPaymentNotice } from "./appointment-applied-saved-payment-notice"
import { AppointmentCancellationDetails } from "./appointment-cancellation-details"
import { AppointmentDocumentsCard, reviewMatchesAppointment } from "./appointment-documents-card"
import { AppointmentEnpCancelledPaymentNotice } from "./appointment-enp-cancelled-payment-notice"
import { AppointmentEnpChangeRequestPanel } from "./appointment-enp-change-request-panel"
import { AppointmentGuestInviteActions } from "./appointment-guest-invite-actions"
import { AppointmentIenDocumentPreviewCard } from "./appointment-ien-document-preview-card"
import { AppointmentPaymentReceiptDisclosure } from "./appointment-payment-receipt-disclosure"
import { AppointmentQuotePaymentHoldNotice } from "./appointment-quote-payment-hold-notice"
import { AppointmentRefundStatusNotice } from "./appointment-refund-status-notice"
import { AppointmentRegistrationIntakeSection } from "./appointment-registration-intake-section"
import { AppointmentStatusSummary } from "./appointment-status-summary"
import { BookingQuoteReviewDialog } from "./booking-quote-review-dialog"
import { ClientCancelAppointmentButton } from "./client-cancel-appointment-button"
import { ClientRescheduleDialog } from "./client-reschedule-dialog"
import { ConsultationRescheduleDialog } from "./consultation-reschedule-dialog"
import {
	enpCanCancelAppointment,
	EnpCancelAppointmentButton,
} from "./enp-cancel-appointment-button"
import { ExternalPaidQuoteStatement } from "./external-paid-quote-statement"
import { ExternalPaymentReviewCard } from "./external-payment-review-card"
import { HybridSignerSetupCard } from "./hybrid-signer-setup-card"
import {
	IenGuestSessionStatusCard,
	useGuestInviteSigningStates,
} from "./ien-guest-session-status-card"
import { ClientConfirmedAppointmentMobile } from "./mobile/client-confirmed-appointment-mobile"
import { ClientIenSessionAppointmentMobile } from "./mobile/client-ien-session-appointment-mobile"
import { EnpConfirmedAppointmentMobile } from "./mobile/enp-confirmed-appointment-mobile"
import {
	EnpMobileChecklist,
	EnpMobileStatusPanel,
	type EnpChecklistItem,
} from "./mobile/enp-mobile-status-panel"
import { EnpMobileSummaryCard } from "./mobile/enp-mobile-summary-card"
import { EnpQuoteSentAppointmentMobile } from "./mobile/enp-quote-sent-appointment-mobile"
import { QuotePaymentCountdown, quotePaymentTimerPaused } from "./quote-payment-countdown"
import { QuotePaymentDeadlineControl } from "./quote-payment-deadline-control"
import { RenRescheduleDialog } from "./ren-reschedule-dialog"
import { RenSignerScheduleEditor } from "./ren-signer-schedule-editor"

const ENP_EDST_CARD_ID = "enp-edst-card"
const ENP_SIGNERS_CARD_ID = "enp-signers-card"

function scrollToCard(id: string) {
	window.requestAnimationFrame(() => {
		document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" })
	})
}

const STATUS_VARIANT: Record<
	AppointmentStatus,
	"default" | "secondary" | "outline" | "destructive"
> = {
	pending: "outline",
	quote_sent: "secondary",
	confirmed: "default",
	in_session: "secondary",
	ended: "outline",
	declined: "destructive",
	cancelled: "outline",
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

/** Stable `useQueries` result: each IEN document's signers plus the latest update time. */
function combineIenSignerQueries(
	results: ReadonlyArray<Pick<UseQueryResult, "data" | "dataUpdatedAt">>
) {
	return {
		data: results.map(result => result.data as ListMeetingDocumentSignersResult | undefined),
		wakeKey: results.reduce((max, query) => Math.max(max, query.dataUpdatedAt ?? 0), 0),
	}
}

function formatAppointmentDate(iso: string): string {
	return format(parseISO(iso), "MMM d, yyyy · h:mm a")
}

function DetailItem({ label, value }: { label: string; value: React.ReactNode }) {
	return (
		<div className="min-w-0 space-y-1">
			<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</p>
			<div className="text-sm leading-snug font-medium break-words">{value}</div>
		</div>
	)
}

export function AppointmentDetailPageContent({ appointmentId }: { appointmentId: string }) {
	const router = useRouter()
	const appointmentQ = useAppointmentQuery(appointmentId)
	const quoteAwaitingPayment = appointmentQ.data?.status === "quote_sent"
	const paymentStatusQ = useBookingQuotePaymentStatusQuery(
		quoteAwaitingPayment ? appointmentId : undefined,
		{ enabled: quoteAwaitingPayment, pollWhileUnpaid: false }
	)
	const profileQ = useAuthProfileMeQuery()
	const appointmentPreview = appointmentQ.data
	const profile = profileQ.data as UserProfile | undefined
	const searchParams = useSearchParams()
	const escapedFromLobby = appointmentCameFromLobby(searchParams)
	const mayNeedLiveLobbyRedirect = Boolean(
		appointmentPreview?.status === "in_session" &&
		(appointmentPreview.appointmentPurpose ?? "notarization") !== "consultation" &&
		sessionUsesVideoMeeting(appointmentPreview.sessionMode) &&
		profile?.id &&
		(profile.id === appointmentPreview.clientId ||
			profile.id === appointmentPreview.enpId ||
			appointmentPreview.viewerIsGuestInvitee === true) &&
		!escapedFromLobby
	)
	const lobbyLocationStatusQ = useLobbyLocationStatusQuery(appointmentId, {
		enabled: mayNeedLiveLobbyRedirect,
	})
	const locationStatusReady = isLobbyLocationStatusReadyForRedirect(lobbyLocationStatusQ)
	const locationVerified = lobbyLocationStatusQ.data?.verified === true

	const viewerIsAssignedEnp = Boolean(profile?.id && appointmentPreview?.enpId === profile.id)
	const clientIenSessionActive = Boolean(
		profile?.id &&
		appointmentPreview?.clientId === profile.id &&
		appointmentPreview.status === "in_session" &&
		appointmentPreview.enbSigningStatus !== "active" &&
		appointmentSupportsIenSigning(appointmentPreview) &&
		(isInPersonQuicksignAppointment(appointmentPreview) ||
			viewerIsHybridIenBookingClient(appointmentPreview, profile.id))
	)
	// Whether the viewer already signed (hybrid in-person booking client): their "Open signing
	// link" would only reopen a finished ceremony.
	const signingStateList = React.useMemo(
		() => (appointmentPreview ? [appointmentPreview] : []),
		[appointmentPreview]
	)
	const viewerSigningStates = useGuestInviteSigningStates(signingStateList)
	const ienAttachmentsQ = useAppointmentAttachmentsQuery(
		clientIenSessionActive ? appointmentId : undefined,
		{ enabled: clientIenSessionActive }
	)
	const ienAttachments = React.useMemo(
		() =>
			clientIenSessionActive
				? ((ienAttachmentsQ.data as AppointmentAttachment[] | undefined) ?? [])
				: [],
		[clientIenSessionActive, ienAttachmentsQ.data]
	)
	const liveIenAttachments = React.useMemo(
		() => ienAttachments.filter(attachment => attachment.signingMode === "live"),
		[ienAttachments]
	)
	const ienSignerQueries = useQueries({
		queries: liveIenAttachments.map(attachment => ({
			...api.session.listMeetingDocumentSigners.queryOptions({
				input: { meetingId: appointmentId, documentId: attachment.fileObjectId },
			}),
			enabled: clientIenSessionActive,
			staleTime: 5 * 1000,
			refetchOnMount: "always" as const,
		})),
		combine: combineIenSignerQueries,
	})
	const ienSignerWakeKey = ienSignerQueries.wakeKey
	const verifiedIenEnpTurn = React.useMemo(() => {
		if (!clientIenSessionActive) return false
		return resolveIenClientSigningTurn({
			attachments: ienAttachments,
			clientUserId: profile?.id,
			signerStatuses: Object.fromEntries(
				liveIenAttachments.map((attachment, index) => [
					attachment.fileObjectId,
					ienSignerQueries.data[index],
				])
			),
		})
	}, [
		clientIenSessionActive,
		ienAttachments,
		ienSignerQueries.data,
		ienSignerWakeKey,
		liveIenAttachments,
	])
	const sessionStartable =
		appointmentPreview?.status === "confirmed" || appointmentPreview?.status === "in_session"
	const edstBlocksStartRen = useSessionStartBlockedByEdst(
		"appointment",
		appointmentId,
		Boolean(
			viewerIsAssignedEnp &&
			sessionStartable &&
			appointmentPreview &&
			(appointmentPreview.appointmentPurpose ?? "notarization") !== "consultation" &&
			appointmentPreview.sessionMode === "remote"
		)
	)
	React.useEffect(() => {
		if (
			!shouldRedirectAppointmentDetailToLobby({
				appointment: appointmentPreview,
				viewerUserId: profile?.id,
				locationVerified,
				locationStatusReady,
				escapedFromLobby,
				edstStartBlocked: Boolean(viewerIsAssignedEnp && edstBlocksStartRen),
			})
		) {
			return
		}
		router.replace(appointmentLobbyPathFromDetails(appointmentId, profile?.role))
	}, [
		appointmentId,
		appointmentPreview,
		edstBlocksStartRen,
		escapedFromLobby,
		locationStatusReady,
		locationVerified,
		profile?.id,
		profile?.role,
		router,
		viewerIsAssignedEnp,
	])
	// SE-1: hybrid sessions and in-person IEN both require View Details / eDST
	// saved before the ENP can start. Clients must not be blocked by this.
	const detailsBlockSessionStart = useSessionStartBlockedByUnreviewedDetails(
		"appointment",
		appointmentId,
		Boolean(
			viewerIsAssignedEnp &&
			sessionStartable &&
			appointmentPreview &&
			(appointmentPreview.appointmentPurpose ?? "notarization") !== "consultation" &&
			(appointmentPreview.sessionMode === "hybrid" ||
				isInPersonIenNotarizationAppointment(appointmentPreview))
		),
		appointmentPreview?.detailsReviewedAt
	)
	const reviewListQ = useDocumentReviewRequestsQuery()
	const linkedReviewId = reviewListQ.data?.find(request =>
		reviewMatchesAppointment(request, appointmentId)
	)?.id
	const linkedReviewQ = useDocumentReviewRequestQuery(linkedReviewId)
	const linkedReviewRequest = linkedReviewQ.data
	const quotePaidByReview = linkedReviewShowsQuotePaid(linkedReviewRequest)
	const waitingForQuotePayment = appointmentWaitingForQuotePayment(
		appointmentPreview,
		linkedReviewRequest
	)
	const kycVerified = isProfileKycVerified(profile?.identityStatus)
	const [quoteReviewOpen, setQuoteReviewOpen] = React.useState(false)
	const [rescheduleOpen, setRescheduleOpen] = React.useState(false)
	const [clientRescheduleOpen, setClientRescheduleOpen] = React.useState(false)
	// SE-6: the client's "Open QChat" banner action opens the chat with their ENP.
	const [clientChatOpen, setClientChatOpen] = React.useState(false)
	const [ienSessionLaunchOpen, setIenSessionLaunchOpen] = React.useState(false)
	// Phones (below md): the assigned ENP gets the stacked layout with a pinned action bar.
	// Desktop and every other viewer are unchanged.
	const isMobile = useIsMobile()
	const [enpChatOpen, setEnpChatOpen] = React.useState(false)
	const [mobileRescheduleOpen, setMobileRescheduleOpen] = React.useState(false)
	const [mobileEdstOpen, setMobileEdstOpen] = React.useState(false)
	const [signersReadiness, setSignersReadiness] = React.useState<QsignPreSessionReadiness | null>(
		null
	)
	const mobileEdstQ = useEdstDocumentsQuery("appointment", appointmentId, {
		enabled: viewerIsAssignedEnp,
	})

	React.useEffect(() => {
		const status = appointmentQ.data?.status
		if (status !== "confirmed" && status !== "quote_sent") return
		const intervalId = window.setInterval(
			() => {
				void appointmentQ.refetch()
			},
			status === "quote_sent" ? 5_000 : 10_000
		)
		return () => window.clearInterval(intervalId)
	}, [appointmentQ])

	// The review query already polls while quote_sent. When it flips to approved,
	// pull a fresh appointment so the waiting screen is not stuck on stale status.
	React.useEffect(() => {
		if (appointmentQ.data?.status !== "quote_sent" || !quotePaidByReview) return
		void appointmentQ.refetch()
	}, [appointmentQ, quotePaidByReview])

	if (appointmentQ.isPending) {
		return <LoadingState message="Loading appointment..." />
	}

	if (appointmentQ.isError) {
		return (
			<ErrorState
				message="Could not load this appointment."
				onRetry={() => void appointmentQ.refetch()}
			/>
		)
	}

	const appointment = appointmentQ.data
	if (!appointment) {
		return (
			<EmptyState
				title="Appointment not found"
				message="This appointment may have been removed or is not available to your account."
			/>
		)
	}
	const uiStatus = appointmentUiStatusAfterQuotePayment(appointment.status, linkedReviewRequest)
	// Completed = the session ended AND the notarized document is published (the linked upload
	// is notarization-complete, or the notarial book is signed). Until then it stays "Ended".
	const completionInput = { ...appointment, status: uiStatus }
	const completionOpts = {
		notarizationComplete: Boolean(linkedReviewRequest?.notarizationComplete),
	}
	const appointmentCompleted = isAppointmentCompleted(completionInput, completionOpts)

	const usesMeetingLobby = canAccessMeetingLobby(appointment, {
		viewerUserId: profile?.id,
	})
	const isClientForAppointment = Boolean(profile?.id && appointment.clientId === profile.id)
	const isEnpForAppointment = Boolean(profile?.id && appointment.enpId === profile.id)
	// Invited guest principal / witness: their signing status leads the page (see
	// IenGuestSessionStatusCard), not the booking's "Session in progress" summary.
	const viewerIsInvitedSigner =
		!isClientForAppointment && !isEnpForAppointment && appointment.viewerIsGuestInvitee === true
	const showClientIenDocumentPreview =
		isClientForAppointment &&
		appointmentSupportsIenSigning(appointment) &&
		(isInPersonQuicksignAppointment(appointment) ||
			viewerIsHybridIenBookingClient(appointment, profile?.id)) &&
		(appointment.status === "confirmed" ||
			appointment.status === "in_session" ||
			appointment.status === "ended")
	// The payment card only earns its column when it has something to say: a proof to review,
	// a billing arrangement, a saved credit, a cancellation's money, or a finished session's
	// receipt. Otherwise the details take the full width.
	const showPaymentCard =
		(waitingForQuotePayment && !isClientForAppointment) ||
		(typeof appointment.quoteExternalPaidFeePhp === "number" &&
			appointment.quoteExternalPaidFeePhp > 0) ||
		Boolean(appointment.appliedSavedPaymentCredit) ||
		appointment.status === "cancelled" ||
		appointment.status === "ended"
	// "I'm not a signer" is per document: only when the booking client ticked it on every
	// document of the linked upload are Start REN / Join REN and the IEN
	// "Join session" / "Open signing link" actions hidden for them.
	const requesterOnlyScope = uploaderRequesterOnlyScope(linkedReviewRequest?.files)
	const clientUploaderRequesterOnly = isClientForAppointment && requesterOnlyScope === "all"
	const clientMixedRequesterOnly = isClientForAppointment && requesterOnlyScope === "some"
	const clientUsesIenSigning = viewerSignsOnIenAsBookingClient(appointment, profile?.id)
	// Pure in-person (IEN) booking client: "Join session" opens `/ien-sign` as the principal. A
	// live session is always joinable (`canStart` is only a confirmed-booking window flag and is
	// false once in session); a confirmed booking unlocks with `canStart`.
	const clientJoinsInPersonIen = viewerIsInPersonIenBookingClient(appointment, profile?.id)
	const viewerSigningState = viewerSigningStates.get(appointment.id)
	const clientHasIenSigningOpen =
		clientUsesIenSigning &&
		viewerSigningState !== "signed" &&
		viewerSigningState !== "notarized" &&
		(clientJoinsInPersonIen
			? appointment.status === "in_session" ||
				(appointment.status === "confirmed" && appointment.canStart === true)
			: appointment.status === "confirmed" || appointment.status === "in_session")
	const showIenSigningAction =
		clientHasIenSigningOpen && kycVerified && !clientUploaderRequesterOnly
	const meetingStarted = appointment.status === "in_session" && appointment.canRejoin
	const childAppointmentIds = appointment.childAppointmentIds ?? []
	const hasSplitRenChildren = childAppointmentIds.length > 0
	const signerSlots = appointment.sessionSignerSlots ?? []
	/**
	 * Children stay in the DB (schedules remain individually editable).
	 * Matching Client/Witness times → one shared Start meeting on the parent;
	 * different times → per-child Start actions.
	 */
	const showPerChildMeetingStarts = hasSplitRenChildren && !isSharedRenSignerSchedule(signerSlots)
	const startWindowOpen = appointment.canStart === true
	const isConsultation = (appointment.appointmentPurpose ?? "notarization") === "consultation"
	const startMeetingLabel = isConsultation
		? "Start consultation"
		: appointment.sessionMode === "remote"
			? "Start REN"
			: "Start meeting"
	const joinMeetingLabel = isConsultation
		? "Join consultation"
		: appointment.sessionMode === "remote"
			? "Join REN"
			: "Join meeting"
	const isRenSession = sessionUsesVideoMeeting(appointment.sessionMode)
	const canEditRenSchedules =
		isRenSession &&
		isEnpForAppointment &&
		!isConsultation &&
		(appointment.status === "confirmed" || appointment.status === "in_session")
	const showStartAction =
		usesMeetingLobby &&
		appointment.status === "confirmed" &&
		startWindowOpen &&
		!showPerChildMeetingStarts &&
		kycVerified &&
		(isEnpForAppointment || (isClientForAppointment && !clientUploaderRequesterOnly))
	const showPrepareLobbyAction =
		usesMeetingLobby &&
		appointment.status === "confirmed" &&
		isEnpForAppointment &&
		kycVerified &&
		!startWindowOpen &&
		!showPerChildMeetingStarts
	const showRescheduleAction =
		!HIDE_SCHEDULE_TIMES && isEnpForAppointment && canEnpRescheduleRenAppointment(appointment)
	const showJoinAction =
		usesMeetingLobby &&
		meetingStarted &&
		kycVerified &&
		!showPerChildMeetingStarts &&
		!clientUploaderRequesterOnly
	const showWaitingForSchedule =
		usesMeetingLobby &&
		appointment.status === "confirmed" &&
		isClientForAppointment &&
		!isEnpForAppointment &&
		kycVerified &&
		!startWindowOpen &&
		!showPerChildMeetingStarts
	const showSplitRenActions =
		showPerChildMeetingStarts &&
		(isEnpForAppointment || isClientForAppointment) &&
		kycVerified &&
		(appointment.status === "confirmed" || appointment.status === "in_session")
	const showHybridSignerSetup =
		appointment.sessionMode === "hybrid" &&
		!isConsultation &&
		!hasSplitRenChildren &&
		!appointment.parentAppointmentId &&
		(isEnpForAppointment || isClientForAppointment) &&
		(appointment.status === "confirmed" || appointment.status === "in_session")
	const showGuestInviteActions =
		usesMeetingLobby &&
		isEnpForAppointment &&
		kycVerified &&
		!isConsultation &&
		(appointment.status === "in_session" ||
			(appointment.status === "confirmed" && !showHybridSignerSetup))
	const showEdstDetails =
		isEnpForAppointment &&
		!isConsultation &&
		(uiStatus === "confirmed" ||
			appointment.status === "in_session" ||
			appointment.status === "ended")
	// Pre-session prep for in-house (qsign) documents: signers and fields while the booking
	// is pending or confirmed. Once the session starts the meeting card owns it, and this
	// page never opens the meeting.
	const reviewDocumentCount = linkedReviewRequest?.files?.length ?? 0
	const documentsCount = Math.max(appointment.documentsCount, reviewDocumentCount)
	const showPreSessionFields =
		isEnpForAppointment &&
		!isConsultation &&
		showQsignEnpPreSessionPrep(appointment.status) &&
		documentsCount > 0
	const showKycHint =
		(usesMeetingLobby || (clientHasIenSigningOpen && clientJoinsInPersonIen)) && !kycVerified
	const documentsLabel = `${documentsCount} ${documentsCount === 1 ? "document" : "documents"}`
	const headerScheduleLabel = showPerChildMeetingStarts
		? "Separate signer meetings"
		: HIDE_SCHEDULE_TIMES
			? null
			: formatAppointmentDate(appointment.scheduledAt)
	const displayTitle = formatAppointmentTitleDisplay(appointment.title)

	const clientEnbManagedInIenFlow = Boolean(
		isClientForAppointment &&
		appointment.enbSigningStatus === "active" &&
		appointment.sessionMode === "in_person" &&
		appointmentSupportsIenSigning(appointment)
	)
	const showConfirmNotarialBook =
		isClientForAppointment &&
		appointment.enbSigningStatus === "active" &&
		!clientEnbManagedInIenFlow

	// Paid IEN quote shells stay kind "standard" + sessionMode "in_person" until Open IEN.
	// Show the CTA from the appointment shape; enable it with the shared review predicate.
	const isIenInPerson = isInPersonIenNotarizationAppointment(appointment)
	const edstBlocksOpenIen = isIenInPerson && detailsBlockSessionStart
	const ienSessionStatusOk = uiStatus === "confirmed" || appointment.status === "in_session"
	/** Show the control whenever this is a confirmed IEN for the assigned ENP — not only after the linked review finishes loading. */
	const showOpenIenButton = isEnpForAppointment && isIenInPerson && ienSessionStatusOk
	// A live IEN session was already prepared (by its review or created directly), so
	// reopening it needs no linked review: it is just the `/ien-session` workspace.
	const ienSessionAlreadyLive = appointment.status === "in_session"
	const ienReviewReady = ienSessionAlreadyLive
		? true
		: reviewIsReadyForEnpIenSession(linkedReviewRequest)
	const canOpenIen = showOpenIenButton && ienReviewReady
	const openIenBlockedReason = !showOpenIenButton
		? undefined
		: edstBlocksOpenIen
			? VIEW_DETAILS_REVIEW_REQUIRED_TITLE
			: !ienReviewReady
				? reviewListQ.isPending || linkedReviewQ.isPending
					? "Loading IEN session…"
					: "IEN session is not ready yet. Open the linked review from Reviews if this persists."
				: undefined

	async function openIenSession() {
		if (
			!canOpenIen ||
			ienSessionLaunchOpen ||
			edstBlocksOpenIen ||
			(!linkedReviewRequest && !ienSessionAlreadyLive)
		) {
			if (showOpenIenButton && openIenBlockedReason) {
				toast.error(openIenBlockedReason)
			}
			return
		}
		if (ienSessionAlreadyLive) {
			router.push("/ien-session" as Route)
			return
		}
		if (!linkedReviewRequest) return
		setIenSessionLaunchOpen(true)
		try {
			await Promise.all([
				prepareReviewQuicksignSession(linkedReviewRequest),
				new Promise(resolve => window.setTimeout(resolve, 1200)),
			])
			router.push("/ien-session" as Route)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not open IEN session")
		} finally {
			setIenSessionLaunchOpen(false)
		}
	}

	// The ENP redesign: phones get the stacked layout with a pinned bar (mobileEnpLayout);
	// desktop gets a two-column layout with the actions in the header (desktopEnpLayout).
	const enpRedesign = isEnpForAppointment
	const mobileEnpLayout = isMobile && enpRedesign
	const desktopEnpLayout = !isMobile && enpRedesign
	const enpStep = isEnpForAppointment
		? enpAppointmentNextStep(uiStatus, {
				detailsReviewBlocked: detailsBlockSessionStart || edstBlocksStartRen,
				appointmentPurpose: appointment.appointmentPurpose,
				ienInPersonQuicksign: isIenInPerson,
				notarizationComplete: appointmentCompleted,
			})
		: null
	const showEnpSessionProgress =
		enpRedesign &&
		!(enpStep?.action === "Open IEN session" && !ienSessionAlreadyLive) &&
		shouldShowSessionProgress({
			viewer: "enp",
			isApprovedMeeting:
				usesMeetingLobby &&
				(uiStatus === "confirmed" || uiStatus === "in_session" || uiStatus === "ended"),
			meetingStopped: false,
			isConsultation,
			hasSplitRenChildren,
			clientUsesIenSigning: false,
			isAssignedEnp: true,
		})
	const enpProgressIndex = sessionProgressIndex({
		notarizationComplete: Boolean(linkedReviewRequest?.notarizationComplete),
		meetingStatus: appointment.status,
		sessionLive: meetingStarted,
		startWindowOpen,
	})
	const mobileEdstDocuments = mobileEdstQ.data?.documents ?? []
	// Same rows on phone and desktop: the saved-eDST row must not vanish on the wider layout.
	const enpChecklist: EnpChecklistItem[] = enpRedesign
		? [
				...(showEdstDetails && mobileEdstDocuments.length > 0
					? [
							{
								key: "edst",
								label: "BIR eDST receipt details",
								done: mobileEdstDocuments.every(edstReceiptIsSaved),
								doneLabel: "Saved",
								pendingLabel: "Needs details",
								onSelect: () => {
									setMobileEdstOpen(true)
									scrollToCard(ENP_EDST_CARD_ID)
								},
							},
						]
					: []),
				...(showPreSessionFields && signersReadiness
					? [
							{
								key: "signers",
								label: "Signers and fields",
								done: signersReadiness === "ready",
								doneLabel: "Ready",
								// Optional: it can be set up before or during the session, so it never blocks Start REN.
								optional: true,
								pendingLabel: "Optional",
								hint: "Set up now or during the session",
								onSelect: () => scrollToCard(ENP_SIGNERS_CARD_ID),
							},
						]
					: []),
			]
		: []
	// Reschedule lives in the summary card on phones: inline schedule editor for REN,
	// the existing dialog otherwise.
	const mobileRescheduleMode: "inline" | "dialog" | null = !enpRedesign
		? null
		: canEditRenSchedules && !hasSplitRenChildren
			? "inline"
			: showRescheduleAction
				? "dialog"
				: null
	const enpStartBlocked = edstBlocksStartRen || detailsBlockSessionStart
	const mobileEnpPrimary = !mobileEnpLayout ? null : showJoinAction && enpStartBlocked ? (
		<Button
			type="button"
			disabled
			title={
				detailsBlockSessionStart
					? VIEW_DETAILS_REVIEW_REQUIRED_TITLE
					: EDST_SESSION_START_BLOCKED_TITLE
			}
		>
			<HugeiconsIcon icon={PlayIcon} strokeWidth={2} className="size-4" />
			{joinMeetingLabel}
		</Button>
	) : showJoinAction ? (
		<Link href={`/appointments/${appointment.id}/lobby` as Route} className={buttonVariants()}>
			<HugeiconsIcon icon={PlayIcon} strokeWidth={2} className="size-4" />
			{joinMeetingLabel}
		</Link>
	) : showOpenIenButton && ienSessionAlreadyLive ? (
		<Button
			type="button"
			onClick={() => void openIenSession()}
			disabled={Boolean(openIenBlockedReason)}
			title={openIenBlockedReason}
		>
			<HugeiconsIcon icon={PlayIcon} strokeWidth={2} className="size-4" />
			Open IEN session
		</Button>
	) : showStartAction && enpStartBlocked ? (
		<Button
			type="button"
			disabled
			title={
				detailsBlockSessionStart
					? VIEW_DETAILS_REVIEW_REQUIRED_TITLE
					: EDST_SESSION_START_BLOCKED_TITLE
			}
		>
			<HugeiconsIcon icon={PlayIcon} strokeWidth={2} className="size-4" />
			{startMeetingLabel}
		</Button>
	) : showStartAction ? (
		<Link href={`/appointments/${appointment.id}/lobby` as Route} className={buttonVariants()}>
			<HugeiconsIcon icon={PlayIcon} strokeWidth={2} className="size-4" />
			{startMeetingLabel}
		</Link>
	) : showPrepareLobbyAction ? (
		<Button
			type="button"
			disabled
			title={
				isConsultation
					? "This consultation’s scheduled window has ended. Reschedule to continue."
					: "Start opens shortly before the scheduled signing time."
			}
		>
			<HugeiconsIcon icon={PlayIcon} strokeWidth={2} className="size-4" />
			{startMeetingLabel}
		</Button>
	) : null
	const showEnpQchat =
		enpRedesign &&
		Boolean(appointment.clientId) &&
		appointment.status !== "cancelled" &&
		appointment.status !== "declined" &&
		appointment.status !== "ended"
	const showEnpMobileCancel = mobileEnpLayout && enpCanCancelAppointment(appointment)
	const mobileEnpActionBar = Boolean(mobileEnpPrimary || showEnpQchat || showEnpMobileCancel)
	const summaryReplacesStatusCard = uiStatus === "confirmed" || appointment.status === "in_session"
	const mobileRenScheduleReadOnly = isRenSession && mobileRescheduleMode !== "inline"
	const showMobileDetailsCard =
		enpRedesign &&
		(!summaryReplacesStatusCard ||
			appointment.status === "cancelled" ||
			Boolean(appointment.description?.trim() || appointment.notes?.trim()) ||
			mobileRenScheduleReadOnly ||
			(hasSplitRenChildren && !isRenSession && !HIDE_SCHEDULE_TIMES) ||
			showGuestInviteActions)

	const enpSummaryCard = (
		<EnpMobileSummaryCard
			scheduleLabel={headerScheduleLabel}
			rescheduleMode={mobileRescheduleMode}
			rescheduleOpen={mobileRescheduleOpen}
			onReschedule={() =>
				mobileRescheduleMode === "inline"
					? setMobileRescheduleOpen(open => !open)
					: setRescheduleOpen(true)
			}
			rescheduleContent={
				<RenSignerScheduleEditor appointment={appointment} canEdit={canEditRenSchedules} />
			}
			rows={[
				...(isConsultation
					? [
							{
								label: "Duration",
								value: formatConsultationDurationLabel(appointment.durationMinutes),
							},
						]
					: [
							{
								label: "Notarization mode",
								value: documentNotarizationModeLabel(appointment.sessionMode) ?? "—",
							},
						]),
				{ label: "Session", value: sessionModeDisplayLabel(appointment, "enp") },
				{
					label: "Notarization",
					value: isConsultation
						? "Consultation"
						: NOTARIZATION_TYPE_LABELS[appointment.notarizationType],
				},
				{ label: "Documents", value: documentsLabel },
			]}
			clientName={appointment.clientName}
			clientPhone={appointment.clientPhone}
			layout={desktopEnpLayout ? "desktop" : "mobile"}
		/>
	)
	const enpEdstCard = (
		<EdstDetailsCard
			source="appointment"
			id={appointment.id}
			variant="mobile"
			alwaysExpanded={desktopEnpLayout}
			anchorId={ENP_EDST_CARD_ID}
			expanded={mobileEdstOpen}
			onExpandedChange={setMobileEdstOpen}
		/>
	)
	const enpSignersCard = (
		<QsignPreSessionFieldsCard
			appointment={appointment}
			currentUserId={profile?.id}
			currentUserEmail={profile?.email}
			layout="mobile"
			id={ENP_SIGNERS_CARD_ID}
			onReadinessChange={setSignersReadiness}
		/>
	)
	const enpStatusSection =
		showEnpSessionProgress && enpStep ? (
			<EnpMobileStatusPanel
				progressIndex={enpProgressIndex}
				nextStep={enpStep}
				checklist={enpChecklist}
				layout={desktopEnpLayout ? "desktop" : "mobile"}
			/>
		) : enpStep ? (
			<div className="space-y-3">
				<NextStepBanner
					step={enpStep}
					onAction={enpStep.action === "Open IEN session" ? () => void openIenSession() : undefined}
					actionDisabled={ienSessionLaunchOpen || Boolean(openIenBlockedReason)}
				/>
				<EnpMobileChecklist items={enpChecklist} columns={desktopEnpLayout ? 2 : 1} />
			</div>
		) : null

	const headerActions = (
		<>
			{waitingForQuotePayment ? (
				<Button type="button" onClick={() => setQuoteReviewOpen(true)}>
					Review quote
				</Button>
			) : null}
			{showConfirmNotarialBook ? (
				<Link
					href={`/appointments/${appointment.id}/enb-sign` as Route}
					className={buttonVariants()}
				>
					{CONFIRM_NOTARIAL_BOOK_ACTION}
				</Link>
			) : null}
			{isClientForAppointment &&
			appointment.status !== "ended" &&
			appointment.status !== "cancelled" &&
			appointment.status !== "declined" ? (
				<Button type="button" variant="outline" onClick={() => setClientRescheduleOpen(true)}>
					Reschedule
				</Button>
			) : null}
			{isClientForAppointment ? <ClientCancelAppointmentButton appointment={appointment} /> : null}
			{isEnpForAppointment && !mobileEnpLayout ? (
				<EnpCancelAppointmentButton
					appointment={appointment}
					onCancelled={() => void appointmentQ.refetch()}
				/>
			) : null}
			{isEnpForAppointment &&
			waitingForQuotePayment &&
			quoteRequiresClientPayment({
				quotePaymentChannel: appointment.quotePaymentChannel,
				quoteExternalPaidFeePhp: appointment.quoteExternalPaidFeePhp,
				quoteTotalPhp: appointment.quoteTotalPhp ?? 0,
			}) ? (
				<QuotePaymentDeadlineControl
					inline
					appointmentId={appointment.id}
					quoteExpiresAt={appointment.quoteExpiresAt}
				/>
			) : null}
			{showIenSigningAction ? (
				<Link
					href={buildIenSignHref({ appointmentId: appointment.id, role: "principal" }) as Route}
					className={buttonVariants()}
				>
					{clientJoinsInPersonIen ? "Join session" : "Open signing link"}
				</Link>
			) : null}
			{showStartAction && !mobileEnpLayout && enpStartBlocked ? (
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
						<TooltipContent>
							{detailsBlockSessionStart
								? VIEW_DETAILS_REVIEW_REQUIRED_TITLE
								: EDST_SESSION_START_BLOCKED_TITLE}
						</TooltipContent>
					</Tooltip>
				</TooltipProvider>
			) : null}
			{showStartAction && !mobileEnpLayout && !enpStartBlocked ? (
				<Link href={`/appointments/${appointment.id}/lobby` as Route} className={buttonVariants()}>
					{startMeetingLabel}
				</Link>
			) : null}
			{showPrepareLobbyAction ? (
				<>
					{!mobileEnpLayout ? (
						<Button
							type="button"
							disabled
							title={
								isConsultation
									? "This consultation’s scheduled window has ended. Reschedule to continue."
									: "Start opens shortly before the scheduled signing time."
							}
						>
							{startMeetingLabel}
						</Button>
					) : null}
					<Link
						href={`/appointments/${appointment.id}/lobby` as Route}
						className={buttonVariants({ variant: "outline" })}
					>
						Prepare lobby
					</Link>
				</>
			) : null}
			{showRescheduleAction && !mobileRescheduleMode ? (
				<Button type="button" variant="outline" onClick={() => setRescheduleOpen(true)}>
					Reschedule
				</Button>
			) : null}
			{showJoinAction && !mobileEnpLayout && isEnpForAppointment && enpStartBlocked ? (
				<TooltipProvider delay={150}>
					<Tooltip>
						<TooltipTrigger
							render={
								<span tabIndex={0}>
									<Button type="button" disabled>
										{joinMeetingLabel}
									</Button>
								</span>
							}
						/>
						<TooltipContent>
							{detailsBlockSessionStart
								? VIEW_DETAILS_REVIEW_REQUIRED_TITLE
								: EDST_SESSION_START_BLOCKED_TITLE}
						</TooltipContent>
					</Tooltip>
				</TooltipProvider>
			) : null}
			{showJoinAction &&
			!mobileEnpLayout &&
			!(isEnpForAppointment && enpStartBlocked) ? (
				<Link href={`/appointments/${appointment.id}/lobby` as Route} className={buttonVariants()}>
					{joinMeetingLabel}
				</Link>
			) : null}
			{desktopEnpLayout && showEnpQchat ? (
				<Button
					type="button"
					variant="outline"
					className="text-primary relative"
					onClick={() => setEnpChatOpen(true)}
				>
					<HugeiconsIcon icon={BubbleChatIcon} strokeWidth={2} className="size-4" />
					QChat
					<DmPeerUnreadBadge peerUserId={appointment.clientId} />
				</Button>
			) : null}
			{showSplitRenActions ? (
				<SplitRenChildMeetingActions
					childAppointmentIds={childAppointmentIds}
					slots={appointment.sessionSignerSlots ?? []}
					viewerIsEnp={isEnpForAppointment}
					hideClientMeetingActions={clientUploaderRequesterOnly}
				/>
			) : null}
			{showWaitingForSchedule ? (
				<span className="text-muted-foreground text-xs">
					{isConsultation
						? "This consultation’s scheduled window has ended. Ask your lawyer to reschedule."
						: "Start opens at the scheduled meeting time"}
				</span>
			) : null}
			{showOpenIenButton ? (
				<Button
					type="button"
					onClick={() => void openIenSession()}
					disabled={ienSessionLaunchOpen || Boolean(openIenBlockedReason)}
					title={openIenBlockedReason}
				>
					{ienSessionLaunchOpen
						? "Opening..."
						: !ienSessionAlreadyLive && (reviewListQ.isPending || linkedReviewQ.isPending)
							? "Loading IEN…"
							: "Open IEN session"}
				</Button>
			) : null}
			{showOpenIenButton && edstBlocksOpenIen ? (
				<span className="text-muted-foreground text-xs">
					{VIEW_DETAILS_REVIEW_REQUIRED_TITLE} Save the eDST details below to enable the session.
				</span>
			) : null}
			{showKycHint ? (
				<span className="text-muted-foreground text-xs">Verify identity on Profile to join</span>
			) : null}
		</>
	)

	// Phones, assigned ENP, quote out (not a CTC): the approved mobile quote-sent design, fed by
	// the linked review. Without a linked review the existing layout below stays.
	const enpQuoteSentMobile =
		mobileEnpLayout && appointment.status === "quote_sent" && uiStatus === "quote_sent"
	if (
		enpQuoteSentMobile &&
		!linkedReviewRequest &&
		(reviewListQ.isLoading || (Boolean(linkedReviewId) && linkedReviewQ.isLoading))
	) {
		return <LoadingState message="Loading quote..." />
	}
	const enpConfirmedIenMobile =
		mobileEnpLayout &&
		appointment.status === "confirmed" &&
		uiStatus === "confirmed" &&
		isIenInPerson &&
		!isConsultation
	if (enpConfirmedIenMobile) {
		const edstSaved =
			mobileEdstDocuments.length > 0 && mobileEdstDocuments.every(edstReceiptIsSaved)
		return (
			<div className="space-y-5">
				<IenSessionLaunchDialog open={ienSessionLaunchOpen} />
				<EnpConfirmedAppointmentMobile
					appointment={appointment}
					request={linkedReviewRequest && !linkedReviewRequest.ctc ? linkedReviewRequest : null}
					showChat={showEnpQchat}
					onOpenChat={() => setEnpChatOpen(true)}
					onCancelled={() => void appointmentQ.refetch()}
					onOpenIen={() => void openIenSession()}
					ienDisabled={!edstSaved || !canOpenIen || Boolean(openIenBlockedReason)}
					ienDisabledReason={!edstSaved ? "Save the eDST details first" : openIenBlockedReason}
					ienLaunching={ienSessionLaunchOpen}
				/>
				{showEnpQchat ? (
					<DmPeerChatSheet
						open={enpChatOpen}
						onOpenChange={setEnpChatOpen}
						peerUserId={appointment.clientId}
						peerName={appointment.clientName}
						contextLabel={appointment.title}
					/>
				) : null}
			</div>
		)
	}

	// Phones, booking client, confirmed in-person IEN: the approved client mobile design.
	const clientConfirmedIenMobile =
		isMobile &&
		isClientForAppointment &&
		!isEnpForAppointment &&
		appointment.status === "confirmed" &&
		uiStatus === "confirmed" &&
		isIenInPerson &&
		!isConsultation
	if (clientConfirmedIenMobile) {
		return (
			<div className="space-y-5">
				<ClientRescheduleDialog
					open={clientRescheduleOpen}
					onOpenChange={setClientRescheduleOpen}
					appointment={appointment}
				/>
				<ClientConfirmedAppointmentMobile
					appointment={appointment}
					displayTitle={displayTitle}
					request={linkedReviewRequest && !linkedReviewRequest.ctc ? linkedReviewRequest : null}
					kycVerified={kycVerified}
					onOpenChat={() => setClientChatOpen(true)}
					onReschedule={() => setClientRescheduleOpen(true)}
					onCancelled={() => void appointmentQ.refetch()}
					hideJoinSession={clientUploaderRequesterOnly}
				/>
				{appointment.enpId ? (
					<DmPeerChatSheet
						open={clientChatOpen}
						onOpenChange={setClientChatOpen}
						peerUserId={appointment.enpId}
						peerName={appointment.enpName}
						contextLabel={appointment.title}
					/>
				) : null}
			</div>
		)
	}

	// Phones, booking client, in-person IEN that is live or has ended: the approved client
	// in-session / completed mobile design (schedule card, one message, document sheet).
	const clientIenSessionMobile =
		isMobile &&
		isClientForAppointment &&
		!isEnpForAppointment &&
		(appointment.status === "in_session" || appointment.status === "ended") &&
		isIenInPerson &&
		!isConsultation
	if (clientIenSessionMobile) {
		let mobileClientStep = clientAppointmentNextStep(appointment.status, {
			...appointment,
			verifiedIenEnpTurn,
		})
		if (clientEnbManagedInIenFlow && mobileClientStep.action === CONFIRM_NOTARIAL_BOOK_ACTION) {
			mobileClientStep = {
				action: null,
				instruction:
					"Your notarial book step is handled in the IEN signing flow after presence verification.",
				waitingOnOthers: true,
			}
		}
		return (
			<div className="space-y-5">
				<ClientRescheduleDialog
					open={clientRescheduleOpen}
					onOpenChange={setClientRescheduleOpen}
					appointment={appointment}
				/>
				<ClientIenSessionAppointmentMobile
					appointment={appointment}
					displayTitle={displayTitle}
					statusLabel={appointmentCompletedDisplayLabel(completionInput, completionOpts)}
					completed={appointmentCompleted}
					nextStep={mobileClientStep}
					// Same rule as the client header Reschedule button.
					canReschedule={appointment.status === "in_session"}
					onReschedule={() => setClientRescheduleOpen(true)}
					join={
						clientHasIenSigningOpen && !clientUploaderRequesterOnly
							? {
									href: buildIenSignHref({ appointmentId: appointment.id, role: "principal" }),
									label: clientJoinsInPersonIen ? "Join session" : "Open signing link",
									locked: !kycVerified,
								}
							: null
					}
					confirmNotarialBookHref={
						showConfirmNotarialBook ? `/appointments/${appointment.id}/enb-sign` : null
					}
					showChat={Boolean(appointment.enpId)}
					onOpenChat={() => setClientChatOpen(true)}
				/>
				{appointment.enpId ? (
					<DmPeerChatSheet
						open={clientChatOpen}
						onOpenChange={setClientChatOpen}
						peerUserId={appointment.enpId}
						peerName={appointment.enpName}
						contextLabel={appointment.title}
					/>
				) : null}
			</div>
		)
	}

	if (enpQuoteSentMobile && linkedReviewRequest && !linkedReviewRequest.ctc) {
		return (
			<div className="space-y-5">
				<EnpQuoteSentAppointmentMobile
					appointment={appointment}
					request={linkedReviewRequest}
					statusLabel={appointmentCompletedDisplayLabel(completionInput, completionOpts)}
					paymentStatus={paymentStatusQ.data}
					enpPhone={profile?.phone}
					enpEmail={profile?.email}
					showChat={showEnpQchat}
					onOpenChat={() => setEnpChatOpen(true)}
					onCancelled={() => void appointmentQ.refetch()}
				/>
				{showEnpQchat ? (
					<DmPeerChatSheet
						open={enpChatOpen}
						onOpenChange={setEnpChatOpen}
						peerUserId={appointment.clientId}
						peerName={appointment.clientName}
						contextLabel={appointment.title}
					/>
				) : null}
			</div>
		)
	}

	// Once the client submits direct-payment proof, the ENP has to review it (View proof /
	// Confirm payment / Reject), so the Payment and changes card moves above the documents and
	// status cards instead of sitting in the bottom grid.
	const promotePaymentCardToTop =
		showPaymentCard &&
		waitingForQuotePayment &&
		!isClientForAppointment &&
		paymentStatusQ.data?.paid !== true &&
		paymentStatusQ.data?.externalPayment?.proofStatus === "submitted"

	const paymentAndChangesCard = showPaymentCard ? (
		<Card className="min-w-0">
			<CardHeader>
				<CardTitle>Payment and changes</CardTitle>
				<CardDescription>Current payment, receipt, and notary change status.</CardDescription>
			</CardHeader>
			<CardContent className="space-y-3">
				{waitingForQuotePayment && !isClientForAppointment ? (
					<ExternalPaymentReviewCard appointmentId={appointment.id} />
				) : null}
				{typeof appointment.quoteExternalPaidFeePhp === "number" &&
				appointment.quoteExternalPaidFeePhp > 0 ? (
					<ExternalPaidQuoteStatement
						lines={[
							{
								label: formatAppointmentTitleDisplay(appointment.title),
							},
						]}
						externalPaidFeePhp={appointment.quoteExternalPaidFeePhp}
						reference={appointment.id}
						clientName={appointment.clientName}
						enpName={appointment.enpName}
						issuedAt={appointment.quoteSentAt}
						canDownload={appointment.status === "ended"}
					/>
				) : null}
				{appointment.appliedSavedPaymentCredit ? (
					<AppointmentAppliedSavedPaymentNotice appointment={appointment} />
				) : null}
				{isClientForAppointment &&
				appointment.status === "cancelled" &&
				appointment.activeReassignmentProposal ? (
					<AppointmentEnpChangeRequestPanel appointment={appointment} />
				) : null}
				{appointment.status === "cancelled" && appointment.refundRequestStatus ? (
					<AppointmentRefundStatusNotice status={appointment.refundRequestStatus} />
				) : appointment.status === "cancelled" ? (
					<AppointmentEnpCancelledPaymentNotice
						appointment={appointment}
						viewer={isEnpForAppointment ? "enp" : "client"}
					/>
				) : null}
				{isClientForAppointment && appointmentCompleted && !isConsultation ? (
					<NotarizedDocumentCard appointmentId={appointment.id} enabled />
				) : null}
				{appointment.status === "ended" ? (
					<AppointmentPaymentReceiptDisclosure
						isConsultation={appointment.appointmentPurpose === "consultation"}
						appointmentId={appointment.id}
						appointmentTitle={appointment.title}
						status={appointment.status}
						variant="compact"
						presentation="dialog"
						className="w-full"
						billingArrangementFeePhp={appointment.quoteExternalPaidFeePhp}
					/>
				) : null}
				{isEnpForAppointment && appointment.status === "ended" ? (
					<SessionQreditsConsumedCard
						appointmentId={appointment.id}
						appointmentPurpose={appointment.appointmentPurpose ?? "notarization"}
					/>
				) : null}
			</CardContent>
		</Card>
	) : null

	return (
		<div className="space-y-5">
			<IenSessionLaunchDialog open={ienSessionLaunchOpen} />
			<BookingQuoteReviewDialog
				appointment={appointment}
				open={quoteReviewOpen}
				onOpenChange={setQuoteReviewOpen}
				onResponded={() => setQuoteReviewOpen(false)}
			/>
			{isClientForAppointment ? (
				<ClientRescheduleDialog
					open={clientRescheduleOpen}
					onOpenChange={setClientRescheduleOpen}
					appointment={appointment}
				/>
			) : null}
			{isConsultation ? (
				<ConsultationRescheduleDialog
					open={rescheduleOpen}
					onOpenChange={setRescheduleOpen}
					appointment={appointment}
				/>
			) : (
				<RenRescheduleDialog
					open={rescheduleOpen}
					onOpenChange={setRescheduleOpen}
					appointment={appointment}
				/>
			)}

			<header className="min-w-0 space-y-4">
				<Link
					href={"/appointments" as Route}
					className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ml-2 w-fit")}
				>
					Back to appointments
				</Link>

				<div className="min-w-0 space-y-3">
					<div className="min-w-0 space-y-2">
						<h1
							className="text-foreground max-w-3xl text-xl leading-snug font-semibold text-pretty sm:text-2xl"
							title={appointment.title}
						>
							{displayTitle}
						</h1>
						<div className="flex flex-wrap items-center gap-x-3 gap-y-2">
							<div className="flex flex-wrap items-center gap-2">
								{isConsultation ? <Badge variant="outline">Consultation</Badge> : null}
								<Badge
									variant={
										isAppointmentRescheduledWaiting(appointment)
											? "outline"
											: STATUS_VARIANT[uiStatus]
									}
									className={
										isAppointmentRescheduledWaiting(appointment)
											? RESCHEDULED_STATUS_BADGE_CLASSNAME
											: appointmentCompleted
												? COMPLETED_STATUS_BADGE_CLASSNAME
												: undefined
									}
								>
									{appointmentCompletedDisplayLabel(completionInput, completionOpts)}
								</Badge>
								{uiStatus === "confirmed" ? (
									<AppointmentQuotePaymentHoldNotice
										appointmentId={appointment.id}
										status={appointment.status}
									/>
								) : null}
							</div>
							{headerScheduleLabel && !desktopEnpLayout ? (
								<p className="text-muted-foreground text-sm">{headerScheduleLabel}</p>
							) : null}
						</div>
					</div>

					{mobileEnpLayout ? enpSummaryCard : null}

					{enpRedesign
						? mobileEnpLayout
							? enpStatusSection
							: null
						: isClientForAppointment
							? (() => {
									let clientStep = clientAppointmentNextStep(appointment.status, {
										...appointment,
										verifiedIenEnpTurn,
									})
									if (
										clientEnbManagedInIenFlow &&
										clientStep.action === CONFIRM_NOTARIAL_BOOK_ACTION
									) {
										clientStep = {
											action: null,
											instruction:
												"Your notarial book step is handled in the IEN signing flow after presence verification.",
											waitingOnOthers: true,
										}
									}
									if (
										clientUploaderRequesterOnly &&
										(appointment.status === "confirmed" || appointment.status === "in_session")
									) {
										// Keep Join session when present; only swap empty/other actions for observer copy.
										if (!clientStep.action || clientStep.action !== "Join session") {
											clientStep = {
												action: "Join session",
												instruction: REQUESTER_ONLY_CLIENT_INSTRUCTION,
												waitingOnOthers: false,
											}
										} else {
											clientStep = {
												...clientStep,
												instruction: REQUESTER_ONLY_CLIENT_INSTRUCTION,
											}
										}
									}
									return (
										<NextStepBanner
											step={clientStep}
											onAction={
												clientStep.action === CONFIRM_NOTARIAL_BOOK_ACTION
													? () => router.push(`/appointments/${appointment.id}/enb-sign` as Route)
													: clientStep.action === OPEN_QCHAT_ACTION && appointment.enpId
														? () => setClientChatOpen(true)
														: undefined
											}
										/>
									)
								})()
							: null}

					{clientMixedRequesterOnly ? (
						<p className="text-muted-foreground text-xs leading-relaxed">
							{MIXED_REQUESTER_ONLY_CLIENT_NOTE}
						</p>
					) : null}

					{viewerIsInvitedSigner ? <IenGuestSessionStatusCard appointment={appointment} /> : null}

					<div className="flex flex-wrap items-center gap-2">{headerActions}</div>
				</div>
			</header>

			{promotePaymentCardToTop ? paymentAndChangesCard : null}

			{waitingForQuotePayment && appointment.quoteExpiresAt ? (
				<QuotePaymentCountdown
					className="min-w-0"
					quoteSentAt={appointment.quoteSentAt}
					quoteExpiresAt={appointment.quoteExpiresAt}
					paused={quotePaymentTimerPaused(paymentStatusQ.data)}
				/>
			) : null}

			{showEdstDetails && !enpRedesign ? (
				<EdstDetailsCard source="appointment" id={appointment.id} />
			) : null}

			{showPreSessionFields && !enpRedesign ? (
				<QsignPreSessionFieldsCard
					appointment={appointment}
					currentUserId={profile?.id}
					currentUserEmail={profile?.email}
				/>
			) : null}

			{showHybridSignerSetup ? (
				<HybridSignerSetupCard
					appointmentId={appointment.id}
					fallbackClientAppearance={appointment.clientAppearanceMode ?? null}
				/>
			) : null}

			{showClientIenDocumentPreview ? (
				<AppointmentIenDocumentPreviewCard
					appointmentId={appointment.id}
					appointmentStatus={appointment.status}
				/>
			) : null}

			{desktopEnpLayout ? (
				<div
					className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]"
					data-testid="enp-desktop-layout"
				>
					<div className="min-w-0 space-y-5">
						{enpSummaryCard}
						{enpStatusSection}
						<AppointmentDocumentsCard
							appointment={appointment}
							viewer="assigned-enp"
							layout="mobile"
							hideUploadButton
							hidePreviewCard
						/>
					</div>
					<div className="min-w-0 space-y-5">
						{showEdstDetails ? enpEdstCard : null}
						{showPreSessionFields ? enpSignersCard : null}
					</div>
				</div>
			) : (
				<AppointmentDocumentsCard
					appointment={appointment}
					viewer={
						isEnpForAppointment ? "assigned-enp" : isClientForAppointment ? "client" : "other"
					}
					layout={mobileEnpLayout ? "mobile" : "default"}
				/>
			)}

			{mobileEnpLayout && showEdstDetails ? enpEdstCard : null}

			{mobileEnpLayout && showPreSessionFields ? enpSignersCard : null}

			<div
				className={cn(
					"grid min-w-0 gap-4",
					showPaymentCard &&
						!promotePaymentCardToTop &&
						"lg:grid-cols-[minmax(0,1.4fr)_minmax(0,0.9fr)]"
				)}
			>
				{enpRedesign ? (
					showMobileDetailsCard ? (
						<Card className="min-w-0" data-testid="enp-mobile-details-card">
							<CardHeader>
								{summaryReplacesStatusCard ? null : (
									<AppointmentStatusSummary
										appointment={appointment}
										verifiedIenEnpTurn={verifiedIenEnpTurn}
									/>
								)}
								<AppointmentCancellationDetails appointment={appointment} />
							</CardHeader>
							<CardContent className="space-y-5">
								<AppointmentRegistrationIntakeSection
									description={appointment.description}
									notes={appointment.notes}
								/>
								{mobileRenScheduleReadOnly ? (
									<RenSignerScheduleEditor
										appointment={appointment}
										canEdit={canEditRenSchedules}
									/>
								) : null}
								{hasSplitRenChildren && !isRenSession && !HIDE_SCHEDULE_TIMES ? (
									<p className="text-muted-foreground text-sm">
										Separate signer meetings are scheduled for this appointment.
									</p>
								) : null}
								{showGuestInviteActions ? (
									<AppointmentGuestInviteActions
										appointment={appointment}
										childAppointmentIds={showPerChildMeetingStarts ? childAppointmentIds : []}
									/>
								) : null}
							</CardContent>
						</Card>
					) : null
				) : (
					<Card className="min-w-0">
						<CardHeader>
							{viewerIsInvitedSigner ? null : (
								<AppointmentStatusSummary
									appointment={appointment}
									verifiedIenEnpTurn={verifiedIenEnpTurn}
								/>
							)}
							<AppointmentCancellationDetails appointment={appointment} />
						</CardHeader>
						<CardContent className="space-y-5">
							<div className="grid max-w-2xl min-w-0 gap-x-8 gap-y-4 sm:grid-cols-2">
								<DetailItem label="Notary" value={appointment.enpName} />
								<DetailItem
									label="Client"
									value={
										<span className="block">
											{appointment.clientName}
											{appointment.clientPhone ? (
												<span className="text-muted-foreground mt-0.5 block font-normal">
													{appointment.clientPhone}
												</span>
											) : null}
										</span>
									}
								/>
								<DetailItem
									label="Session"
									value={sessionModeDisplayLabel(
										appointment,
										isEnpForAppointment ? "enp" : isClientForAppointment ? "client" : "other"
									)}
								/>
								{isConsultation ? (
									<DetailItem
										label="Duration"
										value={formatConsultationDurationLabel(appointment.durationMinutes)}
									/>
								) : null}
								<DetailItem
									label="Notarization"
									value={
										isConsultation
											? "Consultation"
											: NOTARIZATION_TYPE_LABELS[appointment.notarizationType]
									}
								/>
								{!HIDE_SCHEDULE_TIMES && !isRenSession && !hasSplitRenChildren ? (
									<div className="sm:col-span-2">
										<DetailItem
											label="Schedule"
											value={formatAppointmentDate(appointment.scheduledAt)}
										/>
									</div>
								) : null}
								<DetailItem label="Documents" value={documentsLabel} />
							</div>
							<AppointmentRegistrationIntakeSection
								description={appointment.description}
								notes={appointment.notes}
							/>
							{isRenSession ? (
								<RenSignerScheduleEditor appointment={appointment} canEdit={canEditRenSchedules} />
							) : hasSplitRenChildren && !HIDE_SCHEDULE_TIMES ? (
								<div className="min-w-0 space-y-2">
									<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
										Signer schedules
									</p>
									<p className="text-muted-foreground text-sm">
										Separate signer meetings are scheduled for this appointment.
									</p>
								</div>
							) : null}
							{showGuestInviteActions ? (
								<AppointmentGuestInviteActions
									appointment={appointment}
									childAppointmentIds={showPerChildMeetingStarts ? childAppointmentIds : []}
								/>
							) : null}
						</CardContent>
					</Card>
				)}

				{promotePaymentCardToTop ? null : paymentAndChangesCard}
			</div>

			{isClientForAppointment && appointment.enpId ? (
				<DmPeerChatSheet
					open={clientChatOpen}
					onOpenChange={setClientChatOpen}
					peerUserId={appointment.enpId}
					peerName={appointment.enpName}
					contextLabel={appointment.title}
				/>
			) : null}

			{showEnpQchat ? (
				<DmPeerChatSheet
					open={enpChatOpen}
					onOpenChange={setEnpChatOpen}
					peerUserId={appointment.clientId}
					peerName={appointment.clientName}
					contextLabel={appointment.title}
				/>
			) : null}

			{mobileEnpLayout && mobileEnpActionBar ? (
				<>
					<MobileTransactionActionBarSpacer />
					<MobileTransactionActionBar
						primary={mobileEnpPrimary ?? undefined}
						secondary={[
							showEnpQchat ? (
								<Button
									key="qchat"
									type="button"
									variant="outline"
									className="text-primary relative"
									onClick={() => setEnpChatOpen(true)}
								>
									<HugeiconsIcon icon={BubbleChatIcon} strokeWidth={2} className="size-4" />
									QChat
									<DmPeerUnreadBadge peerUserId={appointment.clientId} />
								</Button>
							) : null,
							showEnpMobileCancel ? (
								<EnpCancelAppointmentButton
									key="cancel"
									appointment={appointment}
									className="border-destructive/40 bg-background text-destructive hover:bg-destructive/5 h-11 w-full border text-sm"
									onCancelled={() => void appointmentQ.refetch()}
								/>
							) : null,
						]}
					/>
				</>
			) : null}
		</div>
	)
}
