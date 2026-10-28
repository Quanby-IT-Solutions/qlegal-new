"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { ArrowLeft01Icon, Cancel01Icon, Tick02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import {
	nonEnpSessionSignerSlots,
	sessionUsesVideoMeeting,
	type Appointment,
	type BookingQuotePaymentStatus,
	type DocumentReviewRequest,
	type UserProfile,
} from "@repo/contracts"

import { QuoteExpiryCountdown } from "@/core/components/quote-expiry-countdown"
import { EmptyState, ErrorState } from "@/core/components/shared-states"
import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Progress } from "@/core/components/ui/progress"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { cn } from "@/core/lib/utils"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	useAppointmentQuery,
	useBookingQuotePaymentStatusQuery,
} from "@/features/appointments/api/appointments.hooks"
import { AppointmentEnpChangeRequestPanel } from "@/features/appointments/components/appointment-enp-change-request-panel"
import { AppointmentStatusSummary } from "@/features/appointments/components/appointment-status-summary"
import { ClientCancelAppointmentButton } from "@/features/appointments/components/client-cancel-appointment-button"
import { EnpCancelAppointmentButton } from "@/features/appointments/components/enp-cancel-appointment-button"
import { ExternalPaidQuoteStatement } from "@/features/appointments/components/external-paid-quote-statement"
import { ExternalPaymentReviewCard } from "@/features/appointments/components/external-payment-review-card"
import { HybridSignerSetupCard } from "@/features/appointments/components/hybrid-signer-setup-card"
import { DocumentPreviewWithKycPanel } from "@/features/appointments/components/meeting/document-preview-with-kyc-dialog"
import { getAppointmentNextAction } from "@/features/appointments/lib/appointment-lifecycle"
import {
	buildIenSignHref,
	viewerIsHybridIenBookingClient,
} from "@/features/appointments/lib/meeting-access"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { ClientIenSignActions } from "@/features/document-review/components/client-ien-sign-actions"
import { EdstDetailsCard } from "@/features/edst/components/edst-details-card"
import { DmPeerChatSheet } from "@/features/messages/components/dm-peer-chat-sheet"
import { DmPeerUnreadBadge } from "@/features/messages/components/dm-peer-unread-badge"
import { isConsultationOnlyPurpose } from "@/features/profile/lib/account-role-badge"

import {
	useAcceptAssignedEnpMutation,
	useCancelDocumentReviewRequestMutation,
	useClaimDocumentReviewRequestMutation,
	useDocumentReviewClientKycIdQuery,
	useDocumentReviewRequestQuery,
} from "../api/document-review.hooks"
import { assignedEnpRoleLabel, clientMustDecideAssignedEnp } from "../lib/client-enp-decision"
import {
	formatBytes,
	formatSlotIso,
	REVIEW_STATUS_VARIANT,
	reviewStatusLabel,
} from "../lib/constants"
import { formatConsultationDurationLabel } from "../lib/consultation-duration"
import {
	DOCUMENT_REVIEW_CLAIM_AND_QUOTE_PARAM,
	documentReviewClaimAndQuoteRequested,
	documentReviewClaimTokenFrom,
} from "../lib/document-review-claim-link"
import { prepareReviewQuicksignSession } from "../lib/launch-review-quicksign"
import {
	formatSignerScheduleLabel,
	isSharedRenSignerSchedule,
	resolveReviewSessionSignerSlots,
	roleLabelForSignerSchedule,
} from "../lib/ren-signer-meeting-schedules"
import { ConsultationScheduleSummary } from "./consultation-schedule-summary"
import { ContactDetailsCard } from "./contact-details-card"
import { DenyAssignedEnpDialog } from "./deny-assigned-enp-dialog"
import { DocumentReviewClaimShare } from "./document-review-claim-share"
import { DocumentReviewDetailSkeleton } from "./document-review-detail-skeleton"
import { DocumentReviewQuoteDialog } from "./document-review-quote-dialog"
import { HybridSetupPanel } from "./hybrid-setup-panel"
import { IenSessionLaunchDialog } from "./ien-session-launch-dialog"
import { MarketplaceOfferCountdown } from "./marketplace-offer-countdown"
import { RejectReviewDialog } from "./reject-review-dialog"
import { SendReviewQuoteDialog } from "./send-review-quote-dialog"
import { SplitRenChildMeetingActions } from "./split-ren-child-meeting-actions"
import {
	canUploadReviewFileVersion,
	UploadReviewFileVersionButton,
} from "./upload-review-file-version-button"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

function formatTimestamp(iso: string | Date): string {
	const date = typeof iso === "string" ? new Date(iso) : iso
	if (Number.isNaN(date.getTime())) return ""
	return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
}

type ReviewProgressStep = {
	key: string
	title: string
	description: string
	timestamp: string | Date | null
	state: "complete" | "current" | "pending" | "stopped"
}

type DocumentPreviewRow = {
	fileObjectId: string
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
		const removedReason = file.removedReason?.trim() || null
		const feePhp =
			removedReason || typeof file.feePhp !== "number" || file.feePhp <= 0 ? null : file.feePhp
		if (versions.length === 0 || removedReason) {
			return [
				{
					fileObjectId: file.fileObjectId,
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
				displayName: version.displayName,
				latest,
				sizeLabel: latest ? formatBytes(file.sizeBytes) : null,
				feePhp: latest ? feePhp : null,
				removedReason: null,
			}
		})
	})
}

function renRecordingSummary(request: DocumentReviewRequest): string | null {
	if ((request.appointmentPurpose ?? "notarization") === "consultation") return null
	if (!sessionUsesVideoMeeting(request.sessionMode)) return null

	const clientOpted = Boolean(request.clientRecordingRequested)
	const enpOpted = Boolean(request.enpRecordingRequested)
	if (clientOpted && enpOpted) return "Yes — client and ENP"
	if (clientOpted) return "Yes — client only"
	if (enpOpted) return "Yes — ENP only"
	return "No"
}

function requestTotalPhp(request: DocumentReviewRequest): number | null {
	if (typeof request.quoteTotalPhp === "number" && request.quoteTotalPhp > 0) {
		return request.quoteTotalPhp
	}
	const total = request.files.reduce(
		(sum, file) => sum + (typeof file.feePhp === "number" && file.feePhp > 0 ? file.feePhp : 0),
		0
	)
	return total > 0 ? total : null
}

/**
 * The meeting behind this upload was cancelled — by either party, or as a no-show.
 *
 * The upload itself stays approved (it was paid), so its own status cannot say so; the
 * header and the timeline read the meeting instead.
 */
function isMeetingStopped(meeting: { status?: string | null } | undefined): boolean {
	return meeting?.status === "cancelled" || meeting?.status === "declined"
}

function isPaymentReceived(request: DocumentReviewRequest): boolean {
	return request.status === "approved" || Boolean(request.respondedAt)
}

function isSessionStarted(
	appointment: { status?: string | null; canRejoin?: boolean | null } | undefined
): boolean {
	return appointment?.status === "in_session" || appointment?.status === "ended"
}

function statusDescription(request: DocumentReviewRequest, isEnp: boolean): string {
	if (request.status === "quote_sent") {
		return isEnp
			? "Waiting for the client to review and pay."
			: "Review the quote and continue to payment."
	}
	if (request.status === "approved") return "The quote has been accepted."
	if (request.status === "pending") {
		if (clientMustDecideAssignedEnp(request)) {
			if (isEnp) return "Waiting for the client to accept you before you can send a quote."
			return isConsultationOnlyPurpose(request.appointmentPurpose)
				? "A lawyer approved this booking. Accept or deny them before they send a quote."
				: "A notary approved this upload. Accept or deny them before they send a quote."
		}
		// A consultation is booked, not uploaded; the word "upload" describes the other service.
		return isConsultationOnlyPurpose(request.appointmentPurpose)
			? "The ENP is reviewing this booking."
			: "The ENP is reviewing this upload."
	}
	if (request.status === "open") {
		if (isConsultationOnlyPurpose(request.appointmentPurpose)) {
			return isEnp
				? "Accept this consultation to take it exclusively, then send a quote."
				: "Waiting for a certified lawyer to accept this booking."
		}
		return isEnp
			? "Approve this upload to review it exclusively, then send a quote."
			: "Waiting for a certified notary to approve this upload."
	}
	return request.declineReason ?? request.rejectionReason ?? "No further action is needed."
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

function reviewNextAction({
	request,
	isEnp,
	isAssignedEnp,
	approvedMeeting,
}: {
	request: DocumentReviewRequest
	isEnp: boolean
	isAssignedEnp: boolean
	approvedMeeting: Pick<Appointment, "status"> | undefined
}): string {
	if (request.status === "open") {
		if (isConsultationOnlyPurpose(request.appointmentPurpose)) {
			return isEnp
				? "Accept the consultation, then send a quote."
				: "Wait for a lawyer to accept this booking."
		}
		return isEnp
			? "Approve the upload, then send a quote."
			: "Wait for a notary to approve this upload."
	}
	if (request.status === "pending") {
		if (clientMustDecideAssignedEnp(request)) {
			if (isEnp && isAssignedEnp) return "Wait for the client to accept you, then send a quote."
			return isConsultationOnlyPurpose(request.appointmentPurpose)
				? "Accept or deny this lawyer."
				: "Accept or deny this notary."
		}
		if (isEnp && isAssignedEnp) return "Send the quote to the principal."
		return isConsultationOnlyPurpose(request.appointmentPurpose)
			? "Wait for the ENP / Lawyer to send a quote."
			: "Wait for the ENP to send a quote."
	}
	if (request.status === "quote_sent") {
		return isEnp ? "Wait for the principal to pay." : "Review and pay the quote."
	}
	if (request.status === "approved" && request.approvedPath === "meeting") {
		if (approvedMeeting) {
			return getAppointmentNextAction({
				appointment: approvedMeeting,
				viewer: isEnp ? "enp" : "client",
				isAssignedEnp,
			})
		}
		return "Wait for the appointment to become available."
	}
	if (request.status === "approved" && request.approvedPath === "quicksign") {
		if (isEnp) return "Open the IEN session."
		return request.activeIenSigning
			? request.files.length > 1
				? "Your notary sent a signing link. Use Sign IEN on the document that is your turn."
				: "Your notary sent signing links. Click Sign IEN to sign."
			: "Wait for the ENP to complete notarization."
	}
	if (request.notarizationComplete) return "No further action is needed."
	return "No further action is needed."
}

function reviewProgressSteps({
	request,
	approvedMeeting,
}: {
	request: DocumentReviewRequest
	approvedMeeting:
		| {
				status?: string | null
				confirmedAt?: string | null
				scheduledAt?: string | null
				updatedAt?: string | Date | null
				declineReason?: string | null
		  }
		| undefined
}): ReviewProgressStep[] {
	// A consultation has no notary, no room and no principal — it has a lawyer, a session
	// and a client, and every line here said otherwise.
	const isConsultation = isConsultationOnlyPurpose(request.appointmentPurpose)
	const paymentReceived = isPaymentReceived(request)
	const sessionStarted = isSessionStarted(approvedMeeting)
	const ienLinksSent =
		request.status === "approved" &&
		request.approvedPath === "quicksign" &&
		Boolean(request.activeIenSigning)
	const paymentTimestamp = request.respondedAt ?? approvedMeeting?.confirmedAt ?? null
	const meetingStopped = isMeetingStopped(approvedMeeting)
	const sessionTimestamp = sessionStarted
		? (approvedMeeting?.updatedAt ??
			approvedMeeting?.scheduledAt ??
			approvedMeeting?.confirmedAt ??
			null)
		: null

	return [
		{
			key: "uploaded",
			title: "Upload received",
			description: `${request.clientName} submitted ${request.files.length} document${
				request.files.length === 1 ? "" : "s"
			}.`,
			timestamp: request.createdAt,
			state: "complete",
		},
		{
			key: "quoted",
			title: "Quotation sent",
			description: request.quoteSentAt
				? `${request.enpName ?? "The ENP"} issued a quote for this upload.`
				: isConsultation
					? "Waiting for the ENP / Lawyer to issue a quote."
					: "Waiting for the ENP to issue a quote.",
			timestamp: request.quoteSentAt,
			state: request.quoteSentAt
				? "complete"
				: request.status === "pending"
					? "current"
					: "pending",
		},
		{
			key: "paid",
			title: "Payment received",
			description: paymentReceived
				? `Quote accepted${request.respondedAt ? "" : " and payment confirmed"}.`
				: isConsultation
					? "Waiting for the client to accept and pay the quote."
					: "Waiting for the principal to accept and pay the quote.",
			timestamp: paymentTimestamp,
			state: paymentReceived ? "complete" : request.status === "quote_sent" ? "current" : "pending",
		},
		meetingStopped
			? {
					key: "session",
					title: isConsultation ? "Consultation cancelled" : "Session cancelled",
					description: approvedMeeting?.declineReason?.trim() || "The appointment was cancelled.",
					timestamp: approvedMeeting?.updatedAt ?? null,
					state: "stopped",
				}
			: {
					key: "session",
					title: "Session started",
					description: sessionStarted
						? isConsultation
							? "Consultation session started."
							: "Remote online notarization room opened."
						: ienLinksSent
							? request.files.length > 1
								? "Your notary sent a signing link. Use Sign IEN on the document that is your turn."
								: "Your notary sent signing links. Click Sign IEN to sign."
							: isConsultation
								? "Waiting for the ENP / Lawyer to start the session."
								: "Waiting for the ENP to open the room.",
					timestamp: sessionTimestamp,
					state: sessionStarted ? "complete" : paymentReceived ? "current" : "pending",
				},
	]
}

export function DocumentReviewDetailPageContent({ reviewRequestId }: { reviewRequestId: string }) {
	const router = useRouter()
	const searchParams = useSearchParams()
	// Opened from a transaction: the back link returns to Transactions, not the notary's queue.
	const cameFromTransactions = searchParams.get("from") === "transactions"
	const requestQ = useDocumentReviewRequestQuery(reviewRequestId)
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const isEnp = profile?.role === "enp" && !(profile.id && requestQ.data?.clientId === profile.id)
	const kycQ = useDocumentReviewClientKycIdQuery(reviewRequestId, { enabled: isEnp })
	const cancelMutation = useCancelDocumentReviewRequestMutation()
	const claimMutation = useClaimDocumentReviewRequestMutation()
	const acceptEnpMutation = useAcceptAssignedEnpMutation()
	const [reviewQuoteOpen, setReviewQuoteOpen] = React.useState(false)
	const [sendQuoteOpen, setSendQuoteOpen] = React.useState(false)
	const [denyEnpOpen, setDenyEnpOpen] = React.useState(false)
	const [declineOpen, setDeclineOpen] = React.useState(false)
	const [quicksignBusy, setQuicksignBusy] = React.useState(false)
	const [chatOpen, setChatOpen] = React.useState(false)
	const [selectedFileId, setSelectedFileId] = React.useState<string | null>(null)
	const claimAndQuoteHandledRef = React.useRef(false)
	const refetchReviewRequest = requestQ.refetch
	const claimAndQuoteRequested = documentReviewClaimAndQuoteRequested(searchParams)
	const claimTokenFromLink = documentReviewClaimTokenFrom(searchParams)

	React.useEffect(() => {
		return subscribeQlegalEvent("document-review:updated", payload => {
			if (payload.reviewRequestId !== reviewRequestId) return
			void refetchReviewRequest()
		})
	}, [refetchReviewRequest, reviewRequestId])

	React.useEffect(() => {
		return subscribeQlegalEvent("quicksign:signing-link-sent", () => {
			void refetchReviewRequest()
		})
	}, [refetchReviewRequest])

	const request = requestQ.data
	const quotePaymentStatusQ = useBookingQuotePaymentStatusQuery(
		request?.quoteAppointmentId ?? undefined,
		{
			enabled: request?.status === "quote_sent" && Boolean(request?.quoteAppointmentId),
			pollWhileUnpaid: false,
		}
	)
	const quotePaymentStatus = quotePaymentStatusQ.data as BookingQuotePaymentStatus | undefined
	const externalPaymentProofStatus = quotePaymentStatus?.externalPayment?.proofStatus
	const externalPaymentPending = externalPaymentProofStatus === "submitted"
	const externalPaymentRejected = externalPaymentProofStatus === "rejected"
	const externalPaymentSubmitted = quotePaymentStatus?.externalPayment?.proofStatus === "submitted"
	const approvedMeetingAppointmentId =
		request?.status === "approved" &&
		request.approvedPath === "meeting" &&
		request.approvedAppointmentId
			? request.approvedAppointmentId
			: undefined
	const approvedMeetingQ = useAppointmentQuery(approvedMeetingAppointmentId)
	const approvedMeeting = approvedMeetingQ.data
	const refetchApprovedMeeting = approvedMeetingQ.refetch

	React.useEffect(() => {
		if (!approvedMeetingAppointmentId) return
		return subscribeQlegalEvent("appointments:updated", payload => {
			if (payload.appointmentId !== approvedMeetingAppointmentId) return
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
		if (profileQ.isPending || requestQ.isPending) return

		if (requestQ.isError || !request) {
			claimAndQuoteHandledRef.current = true
			toast.error("Could not open this upload.")
			clearClaimAndQuoteParam()
			return
		}

		if (!isEnp) {
			claimAndQuoteHandledRef.current = true
			toast.error("Sign in as a certified Electronic Notary to approve this upload.")
			clearClaimAndQuoteParam()
			return
		}

		const assignedToMe = Boolean(profile?.id && request.enpId === profile.id)

		if (request.status === "open") {
			claimAndQuoteHandledRef.current = true
			void claimMutation
				.mutateAsync({ id: request.id, claimToken: claimTokenFromLink })
				.then(updated => {
					const waiting = clientMustDecideAssignedEnp(updated)
					toast.success(
						waiting
							? "Upload approved — waiting for the client to accept you"
							: "Upload approved — send your quote"
					)
					if (!waiting) setSendQuoteOpen(true)
					void requestQ.refetch()
				})
				.catch(error => {
					// Surfaces the server's reason (e.g. reserved for another notary's
					// turn) instead of a generic failure that reads like a bug.
					toast.error(getOrpcMutationErrorMessage(error, "Could not approve upload"))
				})
				.finally(() => {
					clearClaimAndQuoteParam()
				})
			return
		}

		claimAndQuoteHandledRef.current = true

		if (request.status === "pending" && assignedToMe && !clientMustDecideAssignedEnp(request)) {
			setSendQuoteOpen(true)
		} else if (request.status === "pending" && assignedToMe) {
			toast.message("Waiting for the client to accept you before you can send a quote.")
		} else if (assignedToMe) {
			toast.message("This upload is already past the quote step.")
		} else {
			toast.error("This upload is no longer available for approval.")
		}
		clearClaimAndQuoteParam()
		// Intentionally omit router — run once per claimAndQuote open.
		// eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot deep-link handler
	}, [
		claimAndQuoteRequested,
		claimMutation,
		isEnp,
		profile?.id,
		profileQ.isPending,
		request,
		requestQ,
		requestQ.isError,
		requestQ.isPending,
		reviewRequestId,
	])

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
	const chatPeerId = isEnp ? request.clientId : (request.enpId ?? null)
	const chatPeerName = isEnp ? request.clientName : (request.enpName ?? "ENP")
	const showChatButton = Boolean(chatPeerId) && request.status !== "open"
	const uploadViewer: "client" | "assigned-enp" | "other" = isEnp
		? request.enpId === profile?.id
			? "assigned-enp"
			: "other"
		: "client"
	const canUploadVersions = canUploadReviewFileVersion(request, uploadViewer)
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
	const approvedMeetingHref = approvedMeetingAppointmentId
		? (`/appointments/${approvedMeetingAppointmentId}` as Route)
		: null
	const isAssignedEnp = Boolean(isEnp && profile?.id && request.enpId === profile.id)
	const isClientForApprovedMeeting = Boolean(
		!isEnp && profile?.id && approvedMeeting?.clientId === profile.id
	)
	const showClientClaimShare = !isEnp && request.status === "open"
	const isSecretary = profile?.role === "secretary"
	const hybridPanelViewer = isEnp || isSecretary ? "enp" : "client"
	const showHybridSetupPanel =
		request.sessionMode === "hybrid" &&
		!isConsultation &&
		(isEnp ? isAssignedEnp : true) &&
		((request.hybridParticipants?.length ?? 0) > 0 ||
			(isEnp && ["pending", "quote_sent"].includes(request.status) && !request.hybridSetupLockedAt))
	const showEdstDetails =
		isAssignedEnp &&
		request.status === "approved" &&
		(request.appointmentPurpose ?? "notarization") !== "consultation"
	const approvedMeetingStarted =
		approvedMeetingQ.data?.status === "in_session" && approvedMeetingQ.data.canRejoin
	const childAppointmentIds = request.childAppointmentIds ?? []
	const hasSplitRenChildren = childAppointmentIds.length > 0
	const clientUsesIenSigning = Boolean(
		approvedMeeting && viewerIsHybridIenBookingClient(approvedMeeting, profile?.id)
	)
	const meetingEligibleForStart =
		Boolean(approvedMeetingHref) &&
		(isAssignedEnp || isClientForApprovedMeeting) &&
		!clientUsesIenSigning &&
		!approvedMeetingStarted &&
		!hasSplitRenChildren
	const startWindowOpen = approvedMeetingQ.data?.canStart === true
	const showStartMeeting = meetingEligibleForStart && startWindowOpen
	const showPrepareLobby = meetingEligibleForStart && isAssignedEnp && !startWindowOpen
	const showJoinMeeting = Boolean(
		approvedMeetingHref && approvedMeetingStarted && !hasSplitRenChildren && !clientUsesIenSigning
	)
	const showWaitingForSchedule = Boolean(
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
	const isConsultationRequest = isConsultationOnlyPurpose(request.appointmentPurpose)
	const progressSteps = reviewProgressSteps({ request, approvedMeeting })
	const completedProgressSteps = progressSteps.filter(step => step.state === "complete").length
	const progressValue = (completedProgressSteps / progressSteps.length) * 100
	const nextAction =
		!isEnp && externalPaymentPending
			? "Wait for the ENP to confirm your payment."
			: reviewNextAction({
					request,
					isEnp,
					isAssignedEnp,
					approvedMeeting,
				})
	const canDeclineReview =
		isEnp &&
		(request.status === "open" || request.status === "pending" || request.status === "quote_sent")
	const viewerIsAssignedEnp = Boolean(profile?.id && profile.id === request.enpId)
	const showClientStartIen =
		!isEnp &&
		request.status === "approved" &&
		request.approvedPath === "quicksign" &&
		!request.notarizationComplete
	const ienSignDocuments = [...request.files]
		.sort((a, b) => a.sortOrder - b.sortOrder)
		.map(file => ({
			fileObjectId: file.fileObjectId,
			displayName: file.displayName,
			documentType: file.documentType,
			sortOrder: file.sortOrder,
			versionFileIds: (file.versions ?? []).map(version => version.fileObjectId),
		}))
	const multipleIenDocuments = showClientStartIen && ienSignDocuments.length > 1
	const canOpenIen =
		isEnp &&
		request.status === "approved" &&
		request.approvedPath === "quicksign" &&
		Boolean(request.activeQuicksignProjectId)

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

	async function acceptAssignedEnp() {
		if (acceptEnpMutation.isPending) return
		try {
			await acceptEnpMutation.mutateAsync({ id: request.id })
			toast.success(`You accepted ${request.enpName ?? `this ${assignedEnpRoleLabel(request)}`}`)
			await requestQ.refetch()
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not accept this notary"))
		}
	}

	async function cancelRequest() {
		try {
			const updated = await cancelMutation.mutateAsync(request.id)
			toast.success(
				updated.status === "open"
					? "Cancelled — upload returned to the open pool for other notaries"
					: "Request cancelled"
			)
			await requestQ.refetch()
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Cancellation failed")
		}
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
			const updated = await claimMutation.mutateAsync({
				id: request.id,
				claimToken: claimTokenFromLink,
			})
			const waiting = clientMustDecideAssignedEnp(updated)
			toast.success(
				waiting
					? "Upload approved — waiting for the client to accept you"
					: "Upload approved — send your quote next"
			)
			await requestQ.refetch()
			if (!waiting) setSendQuoteOpen(true)
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not approve upload"))
		}
	}

	async function openIenSession() {
		if (!canOpenIen || quicksignBusy) return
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
			<DenyAssignedEnpDialog
				request={request}
				open={denyEnpOpen}
				onOpenChange={open => {
					setDenyEnpOpen(open)
					if (!open) void requestQ.refetch()
				}}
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
				onSent={() => void requestQ.refetch()}
			/>
			<RejectReviewDialog
				request={request}
				open={declineOpen}
				onOpenChange={setDeclineOpen}
				onSuccess={() => router.push("/appointments?tab=reviews" as Route)}
			/>

			<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
				<div className="space-y-2">
					<Link
						href={
							(cameFromTransactions
								? "/book-appointments"
								: isEnp
									? "/appointments"
									: "/upload-document") as Route
						}
						className={buttonVariants({ variant: "ghost", size: "sm" })}
					>
						<HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} className="size-4" />
						{cameFromTransactions
							? "Back to transactions"
							: isEnp
								? "Back to appointments"
								: "Back to upload list"}
					</Link>
					<div className="space-y-2">
						<div className="flex flex-wrap items-center gap-2">
							<h1 className="text-2xl leading-tight font-semibold">{request.title}</h1>
							{isMeetingStopped(approvedMeeting) ? (
								<Badge variant="outline" className="border-destructive/40 text-destructive">
									Cancelled
								</Badge>
							) : (
								<Badge variant={REVIEW_STATUS_VARIANT[request.status]}>
									{reviewStatusLabel(
										request.status,
										request.approvedPath,
										request.notarizationComplete
									)}
								</Badge>
							)}
						</div>
						<p className="text-muted-foreground text-sm">
							{request.enpName
								? request.enpName
								: request.status === "open"
									? "Shared pool — waiting for a notary to approve"
									: "Waiting for ENP assignment"}
						</p>
					</div>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					{showChatButton ? (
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
					{!isEnp && request.status === "quote_sent" && !externalPaymentPending ? (
						<>
							<QuoteExpiryCountdown expiresAt={request.quoteExpiresAt} />
							<Button type="button" onClick={() => setReviewQuoteOpen(true)}>
								Review quote
							</Button>
						</>
					) : null}
					{isEnp && request.status === "open" ? (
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
					{!isEnp && clientMustDecideAssignedEnp(request) ? (
						<>
							<Button
								type="button"
								onClick={() => void acceptAssignedEnp()}
								disabled={acceptEnpMutation.isPending}
							>
								{acceptEnpMutation.isPending
									? "Accepting…"
									: `Accept ${assignedEnpRoleLabel(request)}`}
							</Button>
							<Button type="button" variant="outline" onClick={() => setDenyEnpOpen(true)}>
								Deny {assignedEnpRoleLabel(request)}
							</Button>
						</>
					) : null}
					{isEnp && request.status === "pending" && clientMustDecideAssignedEnp(request) ? (
						<span className="text-muted-foreground text-xs">
							Waiting for the client to accept you
						</span>
					) : null}
					{isEnp && request.status === "pending" && !clientMustDecideAssignedEnp(request) ? (
						<Button type="button" onClick={() => setSendQuoteOpen(true)}>
							Send quote
						</Button>
					) : null}
					{canDeclineReview ? (
						<Button
							type="button"
							variant="outline"
							className="hover:border-destructive hover:text-destructive"
							onClick={() => setDeclineOpen(true)}
						>
							{request.status === "quote_sent" ? "Cancel quote" : "Decline"}
						</Button>
					) : null}
					{!isEnp && approvedMeeting ? (
						<ClientCancelAppointmentButton appointment={approvedMeeting} />
					) : null}
					{isAssignedEnp && approvedMeeting ? (
						<EnpCancelAppointmentButton
							appointment={approvedMeeting}
							onCancelled={() => {
								void approvedMeetingQ.refetch()
								void requestQ.refetch()
							}}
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
					{showClientStartIen && !multipleIenDocuments ? (
						<ClientIenSignActions
							documents={ienSignDocuments}
							activeIenSigning={request.activeIenSigning ?? null}
							currentIndex={request.quicksignQueue?.currentIndex ?? 1}
							layout="single"
						/>
					) : null}
					{showStartMeeting && approvedMeetingHref ? (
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
					{showJoinMeeting && approvedMeetingHref ? (
						<Link href={`${approvedMeetingHref}/lobby` as Route} className={buttonVariants()}>
							{joinMeetingLabel}
						</Link>
					) : null}
					{hasSplitRenChildren && (isAssignedEnp || isClientForApprovedMeeting) ? (
						<SplitRenChildMeetingActions
							childAppointmentIds={childAppointmentIds}
							slots={signerSlots}
							viewerIsEnp={isAssignedEnp}
						/>
					) : null}
					{showWaitingForSchedule ? (
						<span className="text-muted-foreground text-xs">
							Start opens at the scheduled meeting time
						</span>
					) : null}
					{canOpenIen ? (
						<Button type="button" onClick={() => void openIenSession()} disabled={quicksignBusy}>
							{quicksignBusy ? "Opening..." : "Open IEN session"}
						</Button>
					) : null}
					{!isEnp && ["open", "pending", "quote_sent"].includes(request.status) ? (
						<Button
							type="button"
							variant="outline"
							className="hover:border-destructive hover:text-destructive"
							onClick={() => void cancelRequest()}
							disabled={cancelMutation.isPending}
						>
							Cancel
						</Button>
					) : null}
				</div>
			</div>

			{multipleIenDocuments ? (
				<ClientIenSignActions
					documents={ienSignDocuments}
					activeIenSigning={request.activeIenSigning ?? null}
					currentIndex={request.quicksignQueue?.currentIndex ?? 1}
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
				request.approvedAppointmentId ? (
					<EdstDetailsCard source="appointment" id={request.approvedAppointmentId} />
				) : (
					<EdstDetailsCard source="documentReviewRequest" id={request.id} />
				)
			) : null}

			{previewRows.length > 0 ? (
				<Card>
					<CardHeader className="flex flex-row items-start justify-between gap-3">
						<div className="space-y-1.5">
							<CardTitle>Documents</CardTitle>
							<CardDescription>
								{isEnp
									? "Review the document beside the client’s government ID."
									: canUploadVersions
										? "The ENP and the client can upload new versions. Only the highlighted latest version is signed."
										: "The ENP and the client can upload new versions after the client has paid the quote."}
							</CardDescription>
						</div>
						{uploadViewer !== "other" ? (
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
								className="shrink-0"
							/>
						) : null}
					</CardHeader>
					<CardContent className="space-y-4">
						<ul className="grid gap-2">
							{previewRows.map(row => {
								const selected = selectedPreview?.fileObjectId === row.fileObjectId
								return (
									<li key={row.fileObjectId}>
										<button
											type="button"
											aria-pressed={selected}
											onClick={() => setSelectedFileId(row.fileObjectId)}
											className={cn(
												"flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-sm",
												row.removedReason
													? "bg-muted/40 text-muted-foreground opacity-70"
													: row.latest
														? "border-primary bg-primary/10 ring-primary/40 ring-1"
														: "bg-muted/30 opacity-70",
												selected && !row.removedReason && "ring-primary ring-2"
											)}
										>
											<div className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg text-xs font-semibold">
												PDF
											</div>
											<div className="min-w-0 flex-1">
												<div className="flex flex-wrap items-center gap-2">
													<p
														className={cn(
															"truncate font-medium",
															row.removedReason && "line-through"
														)}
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
											{row.feePhp !== null ? (
												<p className="shrink-0 font-medium">{formatPhp(row.feePhp)}</p>
											) : null}
										</button>
									</li>
								)
							})}
						</ul>
						{selectedPreview ? (
							<div className="overflow-hidden rounded-lg border">
								<DocumentPreviewWithKycPanel
									fileObjectId={selectedPreview.fileObjectId}
									displayName={selectedPreview.displayName ?? "Document"}
									kyc={previewKyc}
									className="min-h-[32rem]"
								/>
							</div>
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
				</div>
			)}

			<div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.35fr_0.65fr]">
				<div className="space-y-4">
					<ContactDetailsCard
						request={request}
						enpPhone={viewerIsAssignedEnp ? profile?.phone : null}
						enpEmail={viewerIsAssignedEnp ? profile?.email : null}
					>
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
										: request.quoteSentAt
											? "No notarial fee"
											: "Not quoted yet"}
							</p>
						</div>
						<div className="space-y-1">
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								Documents
							</p>
							<p className="text-sm font-medium">
								{request.files.length} document{request.files.length === 1 ? "" : "s"}
							</p>
						</div>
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
								<p className="text-muted-foreground text-xs leading-relaxed">
									Only parties who opted in can access the session recording after the meeting.
								</p>
							</div>
						) : null}
						{showHybridSignerSetup && approvedMeeting ? (
							<HybridSignerSetupCard
								appointmentId={approvedMeeting.id}
								fallbackClientAppearance={approvedMeeting.clientAppearanceMode ?? null}
							/>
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
					{isEnp && request.status === "quote_sent" && request.quoteAppointmentId ? (
						<>
							<MarketplaceOfferCountdown
								offersOpenUntil={request.offersOpenUntil}
								isEnp
								paused={externalPaymentSubmitted}
							/>
							<ExternalPaymentReviewCard appointmentId={request.quoteAppointmentId} />
						</>
					) : null}
					{!isEnp && request.status === "quote_sent" && externalPaymentPending ? (
						<DetailReviewCallout className="border-primary/30 bg-primary/5">
							<p className="font-medium">Waiting for the ENP&apos;s approval</p>
							<p className="text-muted-foreground mt-0.5">
								Your proof of payment was submitted. The Review quote button will return if the ENP
								rejects the payment.
							</p>
						</DetailReviewCallout>
					) : null}
					{!isEnp && request.status === "quote_sent" && externalPaymentRejected ? (
						<DetailReviewCallout className="border-destructive/30 bg-destructive/5">
							<p className="font-medium">Payment rejected by the ENP</p>
							<p className="text-muted-foreground mt-0.5">
								{quotePaymentStatus?.externalPayment?.rejectionReason ??
									"Please review the payment details and submit a new proof."}
							</p>
						</DetailReviewCallout>
					) : null}

					<Card>
						<CardHeader className="gap-2">
							<div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
								<div className="min-w-0">
									<CardTitle>Timeline history</CardTitle>
									<CardDescription>
										{isConsultationRequest
											? "Every step of this consultation."
											: "Every step of this notarization, in order."}
									</CardDescription>
								</div>
								{HIDE_SCHEDULE_TIMES ? null : (
									<span className="text-muted-foreground shrink-0 rounded-full border px-2 py-1 text-xs">
										Updated {formatTimestamp(request.updatedAt)}
									</span>
								)}
							</div>
						</CardHeader>
						<CardContent>
							<ol className="space-y-0">
								{progressSteps.map((step, index) => (
									<li key={step.key} className="grid grid-cols-[2rem_1fr] gap-3">
										<div className="relative flex justify-center">
											{index < progressSteps.length - 1 ? (
												<span
													className={cn(
														"bg-border absolute top-8 bottom-0 w-px",
														step.state === "complete" && "bg-primary/50"
													)}
													aria-hidden="true"
												/>
											) : null}
											<span
												className={cn(
													"bg-background ring-border relative z-10 flex size-8 items-center justify-center rounded-full text-xs font-semibold ring-1",
													step.state === "complete" && "bg-primary/10 text-primary ring-primary/40",
													step.state === "current" && "bg-primary/5 text-primary ring-primary/70",
													step.state === "stopped" &&
														"bg-destructive/10 text-destructive ring-destructive/40"
												)}
												aria-hidden="true"
											>
												{step.state === "complete" ? (
													<HugeiconsIcon icon={Tick02Icon} strokeWidth={2} className="size-4" />
												) : step.state === "stopped" ? (
													<HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} className="size-4" />
												) : (
													index + 1
												)}
											</span>
										</div>
										<div className="pb-7">
											<div className="flex flex-wrap items-center gap-2">
												<p className="font-medium">{step.title}</p>
												{step.state === "current" ? (
													<Badge variant="secondary">In progress</Badge>
												) : null}
												{step.state === "pending" ? <Badge variant="outline">Pending</Badge> : null}
												{step.state === "stopped" ? (
													<Badge
														variant="outline"
														className="border-destructive/40 text-destructive"
													>
														Cancelled
													</Badge>
												) : null}
											</div>
											<p className="text-muted-foreground mt-1 text-sm">{step.description}</p>
											{HIDE_SCHEDULE_TIMES && step.timestamp ? null : (
												<p className="text-muted-foreground mt-1 text-xs">
													{step.timestamp ? formatTimestamp(step.timestamp) : "Not yet"}
												</p>
											)}
										</div>
									</li>
								))}
							</ol>
						</CardContent>
					</Card>
				</div>

				<div className="min-w-0 space-y-4">
					<Card>
						<CardHeader>
							{approvedMeeting ? (
								<AppointmentStatusSummary appointment={approvedMeeting} />
							) : (
								<>
									<CardTitle>Status</CardTitle>
									<CardDescription>{statusDescription(request, isEnp)}</CardDescription>
								</>
							)}
						</CardHeader>
						<CardContent className="space-y-4">
							{isClientForApprovedMeeting &&
							approvedMeeting?.status === "cancelled" &&
							approvedMeeting.activeReassignmentProposal ? (
								<AppointmentEnpChangeRequestPanel appointment={approvedMeeting} />
							) : null}
							<div className="space-y-2">
								<div className="flex items-center justify-between gap-3 text-xs">
									<span className="font-medium">Progress</span>
									<span className="text-muted-foreground">
										{completedProgressSteps} of {progressSteps.length} steps
									</span>
								</div>
								<Progress value={progressValue} />
								<p className="text-muted-foreground text-sm">Next: {nextAction}</p>
							</div>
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
				</div>
			</div>
		</div>
	)
}
