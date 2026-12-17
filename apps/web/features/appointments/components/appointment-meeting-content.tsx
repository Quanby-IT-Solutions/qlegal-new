"use client"

import * as React from "react"
import type { Route } from "next"
import dynamic from "next/dynamic"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
	AlertCircleFreeIcons,
	ArrowLeft01Icon,
	Book02Icon,
	Calendar03FreeIcons,
	Cancel01Icon,
	CheckmarkCircle02Icon,
	Clock01Icon,
	CreditCardIcon,
	File02Icon,
	InformationCircleIcon,
	Logout01Icon,
	Message01Icon,
	MoreHorizontalIcon,
	PenTool01Icon,
	QrCodeIcon,
	RefreshIcon,
	UserGroupIcon,
	Video01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import {
	canAccessRenSessionRecording,
	defaultSignerAppearance,
	notarialAttestationTextFor,
	requireMeetingScreenShareForParticipant,
	requiresNotarialAttestation,
	shouldAutoStartRenRoomRecording,
	type Appointment,
	type AppointmentAttachment,
	type IenAttestationRole,
	type JoinTokenPayload,
	type ListMeetingDocumentSignersResult,
	type MeetingEnbSigningStatus,
	type MeetingPaymentStatus,
	type MeetingRecording,
	type SessionChatMessage,
} from "@repo/contracts"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import { Sheet, SheetContent, SheetTitle } from "@/core/components/ui/sheet"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@/core/components/ui/tooltip"
import { useCanShareScreen } from "@/core/hooks/use-can-share-screen"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { cn } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import { orpc } from "@/services/orpc/client"
import { joinSessionRoom, leaveSessionRoom, subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	useApplyClientNoShowMutation,
	useApplyEnpNoShowMutation,
	useAppointmentQuery,
	useAppointmentStatusMutation,
	useCancelAppointmentMutation,
	useClientCancelPreviewQuery,
	useIssueJoinTokenMutation,
} from "@/features/appointments/api/appointments.hooks"
import { useRecordAppointmentIenAttestationMutation } from "@/features/appointments/api/ien-attestation.hooks"
import { isInitiatedQsignAttachment } from "@/features/appointments/lib/attachment-signing-project-gate"
import {
	useAppointmentAttachmentsQuery,
	useApproveUnfinishedClientExtensionMutation,
	useCreateClientExtensionRequestMutation,
	useDeleteMeetingRecordingMutation,
	useGrantEnpFaultMeetingExtensionMutation,
	useListMeetingDocumentSignersQuery,
	useSharedNotaryPresencePoll,
	SessionNotaryPresenceProvider,
	useMeetingEnbSigningStatusQuery,
	useMeetingPaymentStatusQuery,
	useMeetingRecordingsQuery,
	usePauseMeetingMutation,
	useRejectClientExtensionRequestMutation,
	useResumeMeetingMutation,
	useSessionChatQuery,
	useSignMeetingEnbEntryMutation,
	useStartMeetingEnbSigningMutation,
	useStartSessionRecordingMutation,
	useSwitchPendingExtensionToEnpFaultMutation,
	useExtendIenSessionDurationMutation,
	useSyncMeetingTimeBlockMutation,
	useUnfinishedExtensionChoiceQuery,
} from "@/features/appointments/api/meeting.hooks"
import { useIssueGuestJoinTokenMutation } from "@/features/appointments/api/session-guest.hooks"
import { useDocumentSigning } from "@/features/appointments/api/use-document-signing"
import { useMeetingPlotting } from "@/features/appointments/api/use-meeting-plotting"
import { canEnpRescheduleRenAppointment } from "@/features/appointments/lib/can-enp-reschedule-ren"
import { enpCancelPaidBookingNotice } from "@/features/appointments/lib/client-appointment-lifecycle-toast"
import { buildEnbSignPageUrl } from "@/features/appointments/lib/enb-sign-page-url"
import {
	clientEnbSignedConfirmation,
	clientPendingEnbBannerCopy,
	ENB_SIGN_ERROR_TOAST,
	enpWaitingForClientEnbMessage,
	shouldPromptClientForPendingEnb,
	shouldPromptClientLeaveForPendingEnb,
	shouldShowEnpWaitingForClientEnb,
} from "@/features/appointments/lib/enb-signing-ux"
import { EXTENSION_CASH_REJECTED_NOTICE } from "@/features/appointments/lib/extension-cash-rejection"
import {
	guestJoinErrorMessage,
	guestJoinFailureOutcome,
	isGuestInviteAccountMismatch,
} from "@/features/appointments/lib/guest-join-failure"
import {
	buildGuestMeetingPath,
	buildGuestSignupPath,
} from "@/features/appointments/lib/guest-session-url"
import { enbSignActionLabel } from "@/features/appointments/lib/labels"
import { QUEUED_ENP_ADMISSION_BANNER } from "@/features/appointments/lib/queued-admission-copy"
import { canCancelRenInSessionAppointment } from "@/features/appointments/lib/ren-in-session-cancel"
import { useRenMeetingTabCoordinator } from "@/features/appointments/lib/ren-meeting-tab-coordinator"
import {
	hasRenLobbyAttestationAck,
	renLobbyAttestationStorageKey,
	renSessionAttestationRequired,
	resolveRenAttestationText,
	roleNeedsRenAttestation,
	writeRenLobbyAttestationAck,
} from "@/features/appointments/lib/ren-session-attestation"
import { useClientNotarizationCompleteToast } from "@/features/appointments/lib/use-client-notarization-complete-toast"
import { useMeetingNotarizedPdfEndSessionGate } from "@/features/appointments/lib/use-meeting-notarized-pdf-end-session-gate"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import { bookAppointmentHref } from "@/features/notary-directory/lib/book-appointment-tabs"
import { useLobbyLocationStatusQuery } from "@/features/sessions/api/location-verification.hooks"
import { useConfirmSignerConnectedMutation } from "@/features/sessions/api/session-signer-queue.hooks"
import { env } from "@/env"

import { useRecordingStart } from "../hooks/use-recording-start"
import { appointmentLobbyPath } from "../lib/appointment-lobby-routes"
import {
	isConsultationEndSessionBlocked,
	sessionEndedPanelContent,
} from "../lib/consultation-meeting-access"
import { consultationMeetingEndsAt } from "../lib/consultation-meeting-ends-at"
import {
	isLobbyLocationStatusReadyForRedirect,
	shouldRedirectMeetingToLobby,
} from "../lib/live-session-lobby-redirect"
import { clearJoinPayload, readJoinPayload, storeJoinPayload } from "../lib/livekit-join-storage"
import { liveKitTokenRefreshDelayMs } from "../lib/livekit-token-expiry"
import {
	buildIenSignHref,
	canAccessMeetingLobby,
	ienInPersonReturnPath,
	isClientNoShowCancellation,
	isEnpNoShowCancellation,
	isInPersonQuicksignAppointment,
	isSessionEndedForReschedule,
	shouldExitLiveMeetingAfterSessionEnded,
	shouldRedirectUnavailablePrincipalSessionRoute,
	viewerIsHybridIenBookingClient,
} from "../lib/meeting-access"
import {
	clientNoShowAppliesToSession,
	clientNoShowUiEligible,
	endSessionConfirmVariant,
	HYBRID_END_SESSION_CONFIRM_COPY,
	notarizationCompleteBlocksCancel,
	STANDARD_END_SESSION_CONFIRM_COPY,
} from "../lib/meeting-client-no-show"
import {
	isLocationVerificationJoinError,
	resolveMeetingConnectionIssue,
} from "../lib/meeting-connection-issue"
import {
	clientPaysExtensionActionLabel,
	enpCoversExtensionActionLabel,
	renExtensionControls,
	resolveExtensionDisplayUnit,
	shouldHideUnfinishedTimerChoice,
	switchToEnpCoversExtensionActionLabel,
	unpaidClientPaysEnpCanCoverHint,
} from "../lib/meeting-extension-copy"
import {
	joinPayloadAfterEnpResume,
	resolveMeetingPausedAtForDisplay,
} from "../lib/meeting-pause-display"
import { CancelAppointmentDialog } from "./cancel-appointment-dialog"
import { ClientJoinPresenceWatcher } from "./meeting/client-join-presence-watcher"
import {
	CompactActionSheet,
	CompactActionStrip,
	CompactDismissButton,
	CompactLowTimeStripOr,
	CompactPanelFrame,
	CompactSheetItem,
	CompactSheetSection,
	CompactTabBar,
	type CompactTabItem,
} from "./meeting/compact-meeting-chrome"
import { LeavePendingEnbDialog } from "./meeting/dialogs/leave-pending-enb-dialog"
import { MeetingEndedByEnpDialog } from "./meeting/dialogs/meeting-ended-by-enp-dialog"
import {
	DocumentSignTurnProvider,
	useDocumentSignTurnRegistry,
} from "./meeting/document/document-sign-turn"
import { EnbPrincipalHandoffPanel } from "./meeting/enb-principal-handoff-panel"
import { EnpJoinPresenceWatcher } from "./meeting/enp-join-presence-watcher"
import {
	CompactPeopleList,
	isCompactDockedPanelTab,
	type CompactPanelState,
} from "./meeting/meeting-compact-stage"
import {
	DynamicEnbSigningModal,
	DynamicMeetingPaymentPanel,
	DynamicNotarialAttestationDialog,
	DynamicPlotConfirmDialog,
	DynamicSessionDocumentsPanel,
	DynamicSessionRecordingsPanel,
} from "./meeting/meeting-dynamic-panels"
import {
	meetingCompactSheetClassName,
	meetingCompactShellClassName,
	meetingCompactStageCardClassName,
	meetingCompactVideoColumnClassName,
	meetingLiveShellClassName,
	meetingLiveStageCardClassName,
	meetingSidebarColumnClassName,
	meetingVideoColumnClassName,
	meetingVideoSidebarGridClassName,
} from "./meeting/meeting-live-shell-layout"
import { MeetingPaymentStatusStrip } from "./meeting/meeting-payment-status-strip"
import {
	clientPaysRenExtension,
	enpReviewsDirectExtensionPayment,
} from "./meeting/meeting-payment-tab"
import {
	MeetingPausedOverlay,
	MeetingRecordingStatusBanner,
} from "./meeting/meeting-recording-status-banner"
import {
	MeetingRenCountdown,
	MeetingTimeWarningBanner,
	useRenExtendOfferOpen,
} from "./meeting/meeting-ren-countdown"
import { MeetingVideoStage } from "./meeting/meeting-video-stage"
import { NotaryPresenceRefetch } from "./meeting/notary-presence-refetch"
import { SessionChatPanel } from "./meeting/session-chat-panel"
import { SessionParticipantsPanel } from "./meeting/session-participants-panel"
import {
	SigningScreenShareGate,
	type SigningScreenShareGateHandle,
} from "./meeting/signing-screen-share-gate"
import { LiveSessionViewportLock } from "./meeting/use-live-session-viewport-lock"
import { useMeetingCompactLayout } from "./meeting/use-meeting-compact-layout"
import { RenRescheduleDialog } from "./ren-reschedule-dialog"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

const LiveKitRoomBoundary = dynamic(
	() => import("./meeting/livekit-room-boundary").then(mod => mod.LiveKitRoomBoundary),
	{ ssr: false }
)

/** The no-show prompts are narrow and the cancel label is long, so stack the buttons full width. */
const NO_SHOW_PROMPT_FOOTER_CLASS = "sm:flex-col-reverse"
const NO_SHOW_CANCEL_ACTION_CLASS =
	"bg-destructive hover:bg-destructive/90 dark:bg-destructive dark:hover:bg-destructive/90 h-auto min-h-8 whitespace-normal text-white"

export function AppointmentMeetingConnectionIssueDialog({
	appointmentsHomeHref,
	lobbyHref,
	error,
	onRetry,
}: {
	appointmentsHomeHref: Route
	lobbyHref?: Route
	error: string
	onRetry: () => void
}) {
	const issue = resolveMeetingConnectionIssue(error)
	const goToLobby = issue.primaryAction === "lobby" && Boolean(lobbyHref)
	const isMediaIssue = issue.kind === "media"

	return (
		<Dialog open>
			<DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-xl" showCloseButton={false}>
				<div className="space-y-5 p-6">
					<DialogHeader className="gap-4">
						<div className="flex items-start gap-4">
							<div className="bg-destructive/10 text-destructive grid size-11 shrink-0 place-items-center rounded-lg">
								<HugeiconsIcon icon={AlertCircleFreeIcons} className="size-5" strokeWidth={2} />
							</div>
							<div className="min-w-0 space-y-2">
								<DialogTitle className="text-xl leading-tight">
									Meeting connection needs attention
								</DialogTitle>
								<DialogDescription className="text-sm leading-6">
									{isMediaIssue
										? "We could not open the encrypted video room. Check that this browser can use your camera and microphone, then try again."
										: goToLobby
											? "We could not open the encrypted video room. Your appointment is still available; finish the required checks in the session lobby, then enter the meeting."
											: "We could not open the encrypted video room. Your appointment is still available; try again, or reopen the session lobby."}
								</DialogDescription>
							</div>
						</div>
					</DialogHeader>

					<div className="border-destructive/20 bg-destructive/5 text-destructive rounded-lg border px-3 py-2 text-sm">
						{issue.message}
					</div>

					{isMediaIssue ? (
						<div className="grid gap-3 sm:grid-cols-3">
							<div className="rounded-lg border p-3">
								<HugeiconsIcon icon={Video01Icon} className="text-primary size-4" strokeWidth={2} />
								<p className="mt-2 text-sm font-medium">Video room</p>
								<p className="text-muted-foreground mt-1 text-xs leading-5">
									Make sure a working camera and microphone are available.
								</p>
							</div>
							<div className="rounded-lg border p-3">
								<HugeiconsIcon icon={RefreshIcon} className="text-primary size-4" strokeWidth={2} />
								<p className="mt-2 text-sm font-medium">Retry</p>
								<p className="text-muted-foreground mt-1 text-xs leading-5">
									Try again after allowing camera and microphone permissions.
								</p>
							</div>
							<div className="rounded-lg border p-3">
								<HugeiconsIcon
									icon={Calendar03FreeIcons}
									className="text-primary size-4"
									strokeWidth={2}
								/>
								<p className="mt-2 text-sm font-medium">Lobby</p>
								<p className="text-muted-foreground mt-1 text-xs leading-5">
									Reopen checks before entering the meeting room.
								</p>
							</div>
						</div>
					) : (
						<div className="grid gap-3 sm:grid-cols-2">
							<div className="rounded-lg border p-3">
								<HugeiconsIcon
									icon={Calendar03FreeIcons}
									className="text-primary size-4"
									strokeWidth={2}
								/>
								<p className="mt-2 text-sm font-medium">Lobby</p>
								<p className="text-muted-foreground mt-1 text-xs leading-5">
									Finish location, identity, and device checks before entering the meeting.
								</p>
							</div>
							<div className="rounded-lg border p-3">
								<HugeiconsIcon icon={RefreshIcon} className="text-primary size-4" strokeWidth={2} />
								<p className="mt-2 text-sm font-medium">
									{goToLobby ? "Return and continue" : "Retry"}
								</p>
								<p className="text-muted-foreground mt-1 text-xs leading-5">
									{goToLobby
										? "Open the lobby to complete the step that blocked this connection."
										: "Try again after checking your connection, then reopen the lobby if it still fails."}
								</p>
							</div>
						</div>
					)}
				</div>

				<DialogFooter className="mx-0 mb-0 w-full flex-row flex-wrap items-center justify-between gap-3 border-t px-6 pt-4 pb-6">
					<Link href={appointmentsHomeHref} className={buttonVariants({ variant: "ghost" })}>
						Back to appointments
					</Link>
					{goToLobby && lobbyHref ? (
						<Link href={lobbyHref} className={buttonVariants()}>
							Go to lobby
						</Link>
					) : (
						<Button type="button" onClick={onRetry}>
							Try again
						</Button>
					)}
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}

export function AppointmentMeetingContent({
	appointmentId,
	guestInviteToken,
}: {
	appointmentId: string
	guestInviteToken?: string | null
}) {
	const router = useRouter()
	const queryClient = useQueryClient()
	const canShareScreen = useCanShareScreen()
	const hasGuestToken = Boolean(guestInviteToken?.trim())
	const { data: session, isPending: sessionPending } = authClient.useSession()
	const [payload, setPayload] = React.useState<JoinTokenPayload | null>(() =>
		readJoinPayload(appointmentId)
	)
	const aptQ = useAppointmentQuery(appointmentId)
	const apt = aptQ.data as Appointment | undefined
	const isLoggedInInvitee = !hasGuestToken && apt?.viewerIsGuestInvitee === true
	const isGuestInvite = hasGuestToken || isLoggedInInvitee
	const isGuestParticipant = isGuestInvite || payload?.participantRole === "guest_signer"
	const issueJoin = useIssueJoinTokenMutation()
	const issueGuestJoin = useIssueGuestJoinTokenMutation()
	const startSession = useAppointmentStatusMutation()
	const meetingLobbyHref = appointmentLobbyPath(appointmentId)
	const meetingIsConsultation = (apt?.appointmentPurpose ?? "notarization") === "consultation"
	const canOpenVideoMeeting = Boolean(
		isGuestInvite || (apt && canAccessMeetingLobby(apt, { viewerUserId: session?.user?.id }))
	)
	const lobbyLocationStatusQ = useLobbyLocationStatusQuery(appointmentId, {
		enabled: !isGuestInvite && !meetingIsConsultation && Boolean(apt && canOpenVideoMeeting),
	})
	const applyClientNoShow = useApplyClientNoShowMutation()
	const applyEnpNoShow = useApplyEnpNoShowMutation()
	const recordingsQ = useMeetingRecordingsQuery(payload?.sessionRoomId ? appointmentId : undefined)
	const deleteRecording = useDeleteMeetingRecordingMutation(appointmentId)
	const startSessionRecording = useStartSessionRecordingMutation()
	const pauseMeeting = usePauseMeetingMutation()
	const resumeMeeting = useResumeMeetingMutation()
	const [serverRecordingActive, setServerRecordingActive] = React.useState(false)
	/** The room's current meeting run, from the start-recording result (null until known). */
	const [liveSessionRun, setLiveSessionRun] = React.useState<number | null>(null)
	const [recordingStartedAt, setRecordingStartedAt] = React.useState<string | null>(null)
	const [recordingStartFailed, setRecordingStartFailed] = React.useState(false)
	const [error, setError] = React.useState<string | null>(null)
	const [, setGuestGeoOk] = React.useState(false)
	const [guestPrejoinReady, setGuestPrejoinReady] = React.useState(() => {
		const cached = readJoinPayload(appointmentId)
		return Boolean(cached?.token?.trim() && cached.livekitUrl?.trim())
	})
	const authRedirectedRef = React.useRef(false)
	const guestPreparedRef = React.useRef(false)
	const endedLocallyRef = React.useRef(false)
	const sessionEndedRef = React.useRef(false)
	const [sessionEndedByEnp, setSessionEndedByEnp] = React.useState(false)
	const [enpEndedAckOpen, setEnpEndedAckOpen] = React.useState(false)
	const [tabTakeoverRequested, setTabTakeoverRequested] = React.useState(false)
	const [endWithoutClientOpen, setEndWithoutClientOpen] = React.useState(false)
	const [endHybridSessionOpen, setEndHybridSessionOpen] = React.useState(false)
	const [endStandardSessionOpen, setEndStandardSessionOpen] = React.useState(false)
	const [clientHasJoinedRoom, setClientHasJoinedRoom] = React.useState(false)
	const [enpHasJoinedRoom, setEnpHasJoinedRoom] = React.useState(false)
	const [clientNoShowPromptOpen, setClientNoShowPromptOpen] = React.useState(false)
	const [clientNoShowConfirmOpen, setClientNoShowConfirmOpen] = React.useState(false)
	const [enpNoShowPromptOpen, setEnpNoShowPromptOpen] = React.useState(false)
	const [enpNoShowConfirmOpen, setEnpNoShowConfirmOpen] = React.useState(false)
	const [renInSessionCancelOpen, setRenInSessionCancelOpen] = React.useState(false)
	const [keepWaitingAfterNoShow, setKeepWaitingAfterNoShow] = React.useState(() =>
		readNoShowKeepWaiting(appointmentId)
	)
	const [keepWaitingAfterEnpNoShow, setKeepWaitingAfterEnpNoShow] = React.useState(() =>
		readEnpNoShowKeepWaiting(appointmentId)
	)
	const [meetingSidebarTab, setMeetingSidebarTab] = React.useState("docs")
	const isCompactLayout = useMeetingCompactLayout()
	const [compactPanelOpen, setCompactPanelOpen] = React.useState(false)
	const [compactPanelExpanded, setCompactPanelExpanded] = React.useState(false)
	// Compact Sign tab / "Sign now" strip: documents whose own Sign Document button is live now.
	const { registry: documentSignTurnRegistry, turns: documentSignTurns } =
		useDocumentSignTurnRegistry()
	const [compactNoticesOpen, setCompactNoticesOpen] = React.useState(false)
	const [compactInfoOpen, setCompactInfoOpen] = React.useState(false)
	const [compactMoreOpen, setCompactMoreOpen] = React.useState(false)
	const [compactExtendOpen, setCompactExtendOpen] = React.useState(false)
	const [compactEnbOpen, setCompactEnbOpen] = React.useState(false)
	const [compactParticipantCount, setCompactParticipantCount] = React.useState(0)
	const [dismissedCompactNotices, setDismissedCompactNotices] = React.useState<ReadonlySet<string>>(
		() => new Set()
	)
	/** Chat messages already seen in the compact panel; `null` until the first load. */
	const [compactChatSeenCount, setCompactChatSeenCount] = React.useState<number | null>(null)
	/** Avoid re-forcing Payment after the client leaves that tab during one extension request. */
	const extensionPaymentTabPromptedRef = React.useRef(false)
	const recordingStart = useRecordingStart(appointmentId, roomId =>
		startSessionRecording.mutateAsync(roomId)
	)
	const noShowPromptShownRef = React.useRef(false)
	const noShowCancelStartedRef = React.useRef(false)
	const enpNoShowPromptShownRef = React.useRef(false)
	const enpNoShowCancelStartedRef = React.useRef(false)

	const isConsultation = (apt?.appointmentPurpose ?? "notarization") === "consultation"
	const isEnp = payload?.participantRole === "enp"
	const isClient = payload?.participantRole === "client"
	const isRenSessionMode = apt?.sessionMode === "remote" || apt?.sessionMode === "hybrid"
	const notarizedPdfEndSessionGate = useMeetingNotarizedPdfEndSessionGate(appointmentId, {
		enabled: Boolean(isEnp && !isConsultation && isRenSessionMode && payload?.sessionRoomId),
	})
	useClientNotarizationCompleteToast(appointmentId, {
		enabled: Boolean(isClient && !isConsultation),
	})
	const isQueuedAdmission = apt?.signerAdmissionMode === "queued_1to1"
	const confirmSignerConnected = useConfirmSignerConnectedMutation()
	const currentUserId = session?.user?.id
	const meetingTabRole = "participant"
	const handleTabTakeover = React.useCallback(() => {
		const roomId = payload?.sessionRoomId
		if (isEnp && roomId) void pauseMeeting.mutateAsync(roomId).catch(() => undefined)
		setTabTakeoverRequested(true)
		clearJoinPayload(appointmentId)
		setPayload(null)
		preparedRef.current = false
		guestPreparedRef.current = false
	}, [appointmentId, isEnp, pauseMeeting, payload?.sessionRoomId])
	const meetingTab = useRenMeetingTabCoordinator({
		appointmentId,
		role: meetingTabRole,
		userId: currentUserId,
		enabled: !sessionPending,
		onTakeoverRequested: handleTabTakeover,
	})

	const syncMeetingTimeBlock = useSyncMeetingTimeBlockMutation()
	const extendIenSessionDuration = useExtendIenSessionDurationMutation(appointmentId)
	const grantEnpFaultExtension = useGrantEnpFaultMeetingExtensionMutation()
	const switchPendingExtensionToEnpFault = useSwitchPendingExtensionToEnpFaultMutation()
	const [liveMeetingEndsAt, setLiveMeetingEndsAt] = React.useState<string | null>(
		() => payload?.meetingEndsAt ?? null
	)
	const [liveMeetingPausedAt, setLiveMeetingPausedAt] = React.useState<string | null>(
		() => payload?.meetingPausedAt ?? null
	)
	const consultationEndsAtFallback = isConsultation
		? consultationMeetingEndsAt(payload?.sessionStartedAt, apt?.durationMinutes)
		: null
	const ienMeetingEndsAtFallback =
		!isConsultation && apt?.sessionMode === "in_person"
			? consultationMeetingEndsAt(payload?.sessionStartedAt, apt?.durationMinutes)
			: null
	const extendOfferOpen = useRenExtendOfferOpen(
		liveMeetingEndsAt ?? payload?.meetingEndsAt ?? consultationEndsAtFallback
	)
	const [timeBlockNotice, setTimeBlockNotice] = React.useState<string | null>(null)
	const [extendPromptOpen, setExtendPromptOpen] = React.useState(false)
	const [enpFaultOpen, setEnpFaultOpen] = React.useState(false)
	const [enpFaultMode, setEnpFaultMode] = React.useState<"grant" | "switch">("grant")
	const [enpFaultReason, setEnpFaultReason] = React.useState("")
	const enpFaultKeyRef = React.useRef<string | null>(null)
	const timeBlockNoticeKeyRef = React.useRef<string | null>(null)
	const promptedEndsAtRef = React.useRef<string | null>(null)
	const timeBlockSyncInFlightRef = React.useRef(false)
	const zeroQuoteRenExtensionRef = React.useRef(false)

	const isMeetingTimeBilling = apt !== undefined && apt.sessionMode !== "in_person"
	const unfinishedChoiceQ = useUnfinishedExtensionChoiceQuery(
		appointmentId,
		(isEnp || isClient) && isMeetingTimeBilling && !isConsultation
	)
	const createClientExtension = useCreateClientExtensionRequestMutation()
	const rejectClientExtension = useRejectClientExtensionRequestMutation()
	const clientRequestKeyRef = React.useRef<string | null>(null)
	const approveUnfinishedExtension = useApproveUnfinishedClientExtensionMutation()
	const unfinishedChoiceRequired = unfinishedChoiceQ.data?.choiceRequired === true
	const unfinishedRequestStatus = unfinishedChoiceQ.data?.requestStatus
	const [hideUnfinishedChoice, setHideUnfinishedChoice] = React.useState(false)
	React.useEffect(() => {
		setHideUnfinishedChoice(false)
	}, [appointmentId])
	React.useEffect(() => {
		if (unfinishedChoiceRequired) setHideUnfinishedChoice(false)
	}, [unfinishedChoiceRequired])
	React.useEffect(() => {
		const status = unfinishedChoiceQ.data?.requestStatus
		if (status && status !== "none") clientRequestKeyRef.current = null
	}, [unfinishedChoiceQ.data?.requestStatus])

	const requireMeetingScreenShare =
		apt !== undefined &&
		requireMeetingScreenShareForParticipant({
			sessionMode: apt.sessionMode,
			appointmentPurpose: apt.appointmentPurpose,
			kind: apt.kind,
			participantRole: payload?.participantRole ?? null,
			clientRecordingRequested: apt.clientRecordingRequested,
			enpRecordingRequested: apt.enpRecordingRequested,
			canShareScreen,
		})

	React.useEffect(() => {
		setLiveMeetingEndsAt(payload?.meetingEndsAt ?? null)
		setLiveMeetingPausedAt(payload?.meetingPausedAt ?? null)
		timeBlockNoticeKeyRef.current = null
	}, [payload?.meetingEndsAt, payload?.meetingPausedAt, appointmentId])

	React.useEffect(() => {
		const roomId = payload?.sessionRoomId
		if (!roomId) return
		const offPaused = subscribeQlegalEvent("session:meeting-paused", event => {
			if (event.sessionRoomId !== roomId) return
			setLiveMeetingPausedAt(event.pausedAt ?? new Date().toISOString())
			if (event.meetingEndsAt) setLiveMeetingEndsAt(event.meetingEndsAt)
		})
		const offResumed = subscribeQlegalEvent("session:meeting-resumed", event => {
			if (event.sessionRoomId !== roomId) return
			setLiveMeetingPausedAt(null)
			if (event.meetingEndsAt) setLiveMeetingEndsAt(event.meetingEndsAt)
		})
		return () => {
			offPaused()
			offResumed()
		}
	}, [payload?.sessionRoomId])

	const showTimeBlockNotice = React.useCallback(
		(input: {
			message: string | null | undefined
			tokensCharged: number
			meetingEndsAt: string | null | undefined
			blocksKey: number
		}) => {
			if (!isEnp || !input.message || input.tokensCharged <= 0) return
			const key = `${input.meetingEndsAt ?? ""}:${input.blocksKey}`
			if (timeBlockNoticeKeyRef.current === key) return
			timeBlockNoticeKeyRef.current = key
			setTimeBlockNotice(input.message)
		},
		[isEnp]
	)

	const syncMeetingTimeBlockAsync = syncMeetingTimeBlock.mutateAsync
	const confirmMeetingTimeExtension = React.useCallback(async () => {
		if (!isEnp || !isMeetingTimeBilling || timeBlockSyncInFlightRef.current) return
		timeBlockSyncInFlightRef.current = true
		try {
			const result = await syncMeetingTimeBlockAsync({
				appointmentId,
				confirmExtension: true,
			})
			if (result.meetingEndsAt) {
				setLiveMeetingEndsAt(result.meetingEndsAt)
			}
			setExtendPromptOpen(false)
			if (result.charged) {
				toast.success(result.message ?? "Meeting time extended.")
			} else if (result.message) {
				toast.message(result.message)
			}
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not extend meeting time."))
		} finally {
			timeBlockSyncInFlightRef.current = false
		}
	}, [appointmentId, isEnp, isMeetingTimeBilling, syncMeetingTimeBlockAsync])
	const onExtendThirtyMinutes = React.useCallback(() => {
		setExtendPromptOpen(true)
	}, [])
	const onExtendIenThirtyMinutes = React.useCallback(async () => {
		if (!isEnp || extendIenSessionDuration.isPending) return
		try {
			const result = await extendIenSessionDuration.mutateAsync({ additionalMinutes: 30 })
			toast.success(`Session extended to ${result.durationMinutes} minutes.`)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not extend session time."))
		}
	}, [extendIenSessionDuration, isEnp])
	const grantEnpFaultAsync = grantEnpFaultExtension.mutateAsync
	const switchPendingExtensionAsync = switchPendingExtensionToEnpFault.mutateAsync
	const enpFaultMutationPending =
		grantEnpFaultExtension.isPending || switchPendingExtensionToEnpFault.isPending
	const confirmEnpFaultExtension = React.useCallback(async () => {
		if (!isEnp || !isMeetingTimeBilling || timeBlockSyncInFlightRef.current) return
		const reason = enpFaultReason.trim()
		if (!reason) {
			toast.error("A reason is required when the ENP covers the extension.")
			return
		}
		const idempotencyKey = enpFaultKeyRef.current ?? crypto.randomUUID()
		enpFaultKeyRef.current = idempotencyKey
		timeBlockSyncInFlightRef.current = true
		try {
			const result =
				enpFaultMode === "switch"
					? await switchPendingExtensionAsync({
							appointmentId,
							reason,
							idempotencyKey,
						})
					: await grantEnpFaultAsync({
							appointmentId,
							reason,
							idempotencyKey,
						})
			if (result.meetingEndsAt) {
				setLiveMeetingEndsAt(result.meetingEndsAt)
			}
			setEnpFaultOpen(false)
			setEnpFaultReason("")
			setEnpFaultMode("grant")
			enpFaultKeyRef.current = null
			if (enpFaultMode === "switch") {
				void queryClient.invalidateQueries({
					queryKey: api.appointment.getMeetingPaymentStatus.key({
						input: { id: appointmentId },
					}),
				})
				void unfinishedChoiceQ.refetch()
			}
			if (result.charged && result.message) {
				toast.success(result.message)
			}
		} catch (e) {
			toast.error(
				getOrpcMutationErrorMessage(
					e,
					enpFaultMode === "switch"
						? "Could not switch to ENP covers."
						: "Could not extend meeting time."
				)
			)
		} finally {
			timeBlockSyncInFlightRef.current = false
		}
	}, [
		appointmentId,
		enpFaultMode,
		enpFaultReason,
		grantEnpFaultAsync,
		isEnp,
		isMeetingTimeBilling,
		queryClient,
		switchPendingExtensionAsync,
		unfinishedChoiceQ,
	])
	const onEnpFaultExtension = React.useCallback(() => {
		enpFaultKeyRef.current ??= crypto.randomUUID()
		setEnpFaultMode("grant")
		setEnpFaultOpen(true)
	}, [])
	const onSwitchPendingExtensionToEnpFault = React.useCallback(() => {
		enpFaultKeyRef.current ??= crypto.randomUUID()
		setEnpFaultMode("switch")
		setEnpFaultOpen(true)
	}, [])
	const approveUnfinishedAsync = approveUnfinishedExtension.mutateAsync
	const chooseUnfinishedExtend = React.useCallback(async () => {
		if (!isEnp || timeBlockSyncInFlightRef.current) return
		timeBlockSyncInFlightRef.current = true
		try {
			const result = await approveUnfinishedAsync(appointmentId)
			setHideUnfinishedChoice(true)
			if (result.meetingEndsAt) setLiveMeetingEndsAt(result.meetingEndsAt)
			if (result.waitingForPayment && result.message) toast.message(result.message)
			else if (result.charged && result.message) toast.success(result.message)
			void unfinishedChoiceQ.refetch()
		} catch (e) {
			const message = getOrpcMutationErrorMessage(e, "Could not extend meeting time.")
			if (/already made/i.test(message)) {
				setHideUnfinishedChoice(true)
				void unfinishedChoiceQ.refetch()
				toast.message("Extension was already chosen. Waiting for client payment if a fee applies.")
			} else {
				toast.error(message)
			}
		} finally {
			timeBlockSyncInFlightRef.current = false
		}
	}, [appointmentId, approveUnfinishedAsync, isEnp, unfinishedChoiceQ])
	const createClientExtensionAsync = createClientExtension.mutateAsync
	const requestClientExtension = React.useCallback(async () => {
		if (!isClient) return
		const idempotencyKey = clientRequestKeyRef.current ?? crypto.randomUUID()
		clientRequestKeyRef.current = idempotencyKey
		try {
			const result = await createClientExtensionAsync({ appointmentId, idempotencyKey })
			if (result.status === "pending") {
				toast.message("Extension requested. Waiting for the notary.")
			}
			void unfinishedChoiceQ.refetch()
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not request more time."))
		}
	}, [appointmentId, createClientExtensionAsync, isClient, unfinishedChoiceQ])
	const rejectClientExtensionAsync = rejectClientExtension.mutateAsync
	const rejectClientRequest = React.useCallback(async () => {
		if (!isEnp) return
		try {
			await rejectClientExtensionAsync(appointmentId)
			setHideUnfinishedChoice(true)
			toast.message("Extension request rejected. No time was added.")
			void unfinishedChoiceQ.refetch()
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not reject the extension request."))
		}
	}, [appointmentId, isEnp, rejectClientExtensionAsync, unfinishedChoiceQ])

	React.useEffect(() => {
		const roomId = payload?.sessionRoomId
		if (!roomId) return
		const off = subscribeQlegalEvent("session:meeting-time-block", event => {
			if (event.sessionRoomId !== roomId && event.appointmentId !== appointmentId) return
			if (event.meetingEndsAt) {
				setLiveMeetingEndsAt(event.meetingEndsAt)
			}
			showTimeBlockNotice({
				message: event.message,
				tokensCharged: event.tokensCharged,
				meetingEndsAt: event.meetingEndsAt,
				blocksKey: event.timeBlocksCharged,
			})
			if (!isEnp && (event.blocksJustCharged ?? 0) > 0) {
				const minutes = event.addedMinutes ?? 30
				if (event.message) {
					toast.message(event.message)
				} else if (event.payer === "enp") {
					toast.message(`Added ${minutes} minutes. The ENP covers this block.`)
				} else if (event.payer === "client" && event.clientFeePhp && event.clientFeePhp > 0) {
					toast.message(`Added ${minutes} minutes. The client pays ₱${event.clientFeePhp}.`)
				} else if (event.payer === "client") {
					toast.message(`Added ${minutes} minutes. The client covers this block.`)
				} else {
					toast.message(`Added ${minutes} minutes.`)
				}
			}
		})
		return off
	}, [appointmentId, isEnp, payload?.sessionRoomId, showTimeBlockNotice])

	React.useEffect(() => {
		setKeepWaitingAfterNoShow(readNoShowKeepWaiting(appointmentId))
		setKeepWaitingAfterEnpNoShow(readEnpNoShowKeepWaiting(appointmentId))
		noShowPromptShownRef.current = false
		enpNoShowPromptShownRef.current = false
		setClientNoShowPromptOpen(false)
		setClientNoShowConfirmOpen(false)
		setEnpNoShowPromptOpen(false)
		setEnpNoShowConfirmOpen(false)
		setClientHasJoinedRoom(false)
		setEnpHasJoinedRoom(false)
	}, [appointmentId])

	const sessionStartedAtMs = React.useMemo(() => {
		const raw = payload?.sessionStartedAt
		if (!raw) return null
		const ms = Date.parse(raw)
		return Number.isFinite(ms) ? ms : null
	}, [payload?.sessionStartedAt])
	const clientNoShowGraceMinutes = payload?.clientNoShowGraceMinutes ?? 10
	const enpNoShowGraceMinutes = payload?.enpNoShowGraceMinutes ?? 10
	/** Only hybrid turns this off; REN / IEN (and not-yet-loaded) keep the client no-show flow. */
	const uploaderRequesterOnly = payload?.uploaderRequesterOnly === true
	const clientNoShowEnabled = clientNoShowAppliesToSession(apt?.sessionMode, uploaderRequesterOnly)
	const cancelAppointment = useCancelAppointmentMutation()
	const renInSessionCancelPreviewQ = useClientCancelPreviewQuery(
		appointmentId,
		Boolean(
			!isGuestParticipant &&
			(isEnp || isClient) &&
			canCancelRenInSessionAppointment(apt) &&
			isClient &&
			renInSessionCancelOpen
		)
	)

	React.useEffect(() => {
		if (!isClient || enpHasJoinedRoom || keepWaitingAfterEnpNoShow || !sessionStartedAtMs) {
			return undefined
		}
		if (apt?.status !== "in_session") return undefined

		const graceMs = enpNoShowGraceMinutes * 60_000
		const openWhenDue = () => {
			if (enpNoShowPromptShownRef.current || readEnpNoShowKeepWaiting(appointmentId)) return
			if (Date.now() < sessionStartedAtMs + graceMs) return
			enpNoShowPromptShownRef.current = true
			setEnpNoShowPromptOpen(true)
		}

		openWhenDue()
		const remaining = sessionStartedAtMs + graceMs - Date.now()
		if (remaining <= 0) return undefined
		const timer = window.setTimeout(openWhenDue, remaining + 50)
		return () => window.clearTimeout(timer)
	}, [
		appointmentId,
		apt?.status,
		enpHasJoinedRoom,
		enpNoShowGraceMinutes,
		isClient,
		keepWaitingAfterEnpNoShow,
		sessionStartedAtMs,
	])

	React.useEffect(() => {
		if (!clientHasJoinedRoom) return
		clearNoShowKeepWaiting(appointmentId)
		setKeepWaitingAfterNoShow(false)
		setClientNoShowPromptOpen(false)
		setClientNoShowConfirmOpen(false)
	}, [appointmentId, clientHasJoinedRoom])

	React.useEffect(() => {
		if (!enpHasJoinedRoom) return
		clearEnpNoShowKeepWaiting(appointmentId)
		setKeepWaitingAfterEnpNoShow(false)
		setEnpNoShowPromptOpen(false)
		setEnpNoShowConfirmOpen(false)
	}, [appointmentId, enpHasJoinedRoom])

	const appointmentsHomeHref = (
		isGuestParticipant
			? "/dashboard"
			: isClient
				? bookAppointmentHref("appointments")
				: "/appointments?tab=sessions"
	) as Route
	const paymentQ = useMeetingPaymentStatusQuery(appointmentId)
	const paymentStatus = paymentQ.data as MeetingPaymentStatus | undefined
	const zeroQuoteRenExtension = paymentStatus?.breakdown?.notarialFeePhp === 0
	zeroQuoteRenExtensionRef.current = zeroQuoteRenExtension
	const extensionUnit = resolveExtensionDisplayUnit({
		extensionBlockMinutes:
			unfinishedChoiceQ.data?.blockMinutes ?? paymentStatus?.extensionBlockMinutes,
		extensionFeePerBlockPhp:
			unfinishedChoiceQ.data?.clientFeePhp ?? paymentStatus?.extensionFeePerBlockPhp,
		extensionFeeOwedPhp: paymentStatus?.extensionFeeOwedPhp,
		durationMinutes: apt?.durationMinutes,
		isConsultation,
	})
	const sessionFeesSatisfied =
		Boolean(apt?.bookingPaymentMethod) || Boolean(paymentStatus?.paid) || !paymentStatus?.required
	const paymentBlocked = Boolean(paymentStatus?.required && !sessionFeesSatisfied)
	const extensionTopUpDue =
		Boolean(apt?.bookingPaymentMethod) &&
		apt?.bookingPaymentMethod !== "cash" &&
		apt?.bookingPaymentMethod !== "billed" &&
		Boolean(paymentStatus && !paymentStatus.paid && (paymentStatus.amountDuePhp ?? 0) > 0)
	const showClientPaymentTab =
		isClient &&
		Boolean(paymentStatus?.required) &&
		(extensionTopUpDue ||
			clientPaysRenExtension(true, paymentStatus) ||
			(!apt?.bookingPaymentMethod && !sessionFeesSatisfied))
	const showPaymentTab =
		showClientPaymentTab || enpReviewsDirectExtensionPayment(isEnp, paymentStatus)
	const extensionPayDue =
		Boolean(paymentStatus?.extensionPaymentPending) || (paymentStatus?.extensionFeeOwedPhp ?? 0) > 0

	React.useEffect(() => {
		if (!extensionPayDue) {
			extensionPaymentTabPromptedRef.current = false
			return
		}
		if (!isClient || !showPaymentTab || extensionPaymentTabPromptedRef.current) return
		extensionPaymentTabPromptedRef.current = true
		setMeetingSidebarTab("payment")
		// Compact layout: the panels live in a bottom sheet, so surface it too.
		setCompactPanelOpen(true)
		toast.message(
			`Settle ${extensionUnit.feeLabel} in the Payment tab to start the extra ${extensionUnit.durationPhrase}.`
		)
	}, [
		extensionPayDue,
		extensionUnit.durationPhrase,
		extensionUnit.feeLabel,
		isClient,
		showPaymentTab,
	])

	const enbSigningQ = useMeetingEnbSigningStatusQuery(appointmentId, {
		enabled: Boolean(payload?.sessionRoomId),
	})
	const startEnbSigning = useStartMeetingEnbSigningMutation(appointmentId)
	const signEnbEntry = useSignMeetingEnbEntryMutation(appointmentId)
	const [enbModalOpen, setEnbModalOpen] = React.useState(false)
	const [leavePendingEnbOpen, setLeavePendingEnbOpen] = React.useState(false)
	const [enbPromptDismissed, setEnbPromptDismissed] = React.useState(false)
	const enbReadyNotifiedRef = React.useRef<string | null>(null)
	const autoCompleteNotarizationRef = React.useRef(false)
	const [rescheduleOpen, setRescheduleOpen] = React.useState(false)
	const [enbHandoffOpen, setEnbHandoffOpen] = React.useState(false)
	const [signingEnbRequestId, setSigningEnbRequestId] = React.useState<string | null>(null)
	const [enpAttestationOpen, setEnpAttestationOpen] = React.useState(false)
	const [enpAttestationAcknowledged, setEnpAttestationAcknowledged] = React.useState(false)
	const [isSubmittingEnpAttestation, setIsSubmittingEnpAttestation] = React.useState(false)
	const [signAttestationOpen, setSignAttestationOpen] = React.useState(false)
	const [signAttestationAcknowledged, setSignAttestationAcknowledged] = React.useState(false)
	const [isSubmittingSignAttestation, setIsSubmittingSignAttestation] = React.useState(false)
	const pendingSignAttestationRef = React.useRef<{
		email: string
		documentId: string
		role: IenAttestationRole
	} | null>(null)
	const [pendingSignAttestation, setPendingSignAttestation] = React.useState<{
		email: string
		documentId: string
		role: IenAttestationRole
	} | null>(null)
	const signAttestationSignersQ = useListMeetingDocumentSignersQuery(
		appointmentId,
		pendingSignAttestation?.documentId
	)
	const recordEnpAttestation = useRecordAppointmentIenAttestationMutation()
	const recordSignAttestation = useRecordAppointmentIenAttestationMutation()
	const attachmentsQ = useAppointmentAttachmentsQuery(appointmentId)
	// Live DocOnChain already records party signatures on the document — ENB pad / modal is only
	// for pre-signed docs (and mixed batches that still have pre-signed pad rows).
	const hasPreSignedMeetingDocuments = (
		(attachmentsQ.data as AppointmentAttachment[] | undefined) ?? []
	).some(a => a.signingMode === "pre_signed")
	// One notary-presence poll per session (PR #1296 Q1): poll one qsign document's signers list
	// and expose its meeting-level notaryPresent to the document cards through context.
	const notaryPresenceDocumentId = (
		(attachmentsQ.data as AppointmentAttachment[] | undefined) ?? []
	).find(isInitiatedQsignAttachment)?.fileObjectId
	const sessionNotaryPresence = useSharedNotaryPresencePoll({
		meetingId: appointmentId,
		documentId: notaryPresenceDocumentId,
		enabled:
			!isEnp &&
			!isConsultation &&
			Boolean(payload?.sessionRoomId) &&
			// In-person sessions have no notary-presence gate (server reports notaryPresent true).
			(apt?.sessionMode === "remote" || apt?.sessionMode === "hybrid"),
	})
	const enbSigningData = enbSigningQ.data as MeetingEnbSigningStatus | undefined
	const enbSigningStatus = enbSigningData?.status ?? apt?.enbSigningStatus ?? "not_started"
	const myEnbPending = enbSigningData?.myPending ?? []
	const pendingEnbDocumentTitle = myEnbPending[0]?.documentTitle ?? null
	const enbPendingCount = enbSigningData?.pendingCount ?? 0
	const clientNoShowEligible = clientNoShowUiEligible({
		sessionMode: apt?.sessionMode,
		status: apt?.status,
		clientHasJoinedRoom,
		appointmentPurpose: apt?.appointmentPurpose,
		enbSigningStatus,
		uploaderRequesterOnly,
	})
	const showNoShowCancelButton = isEnp && clientNoShowEligible && keepWaitingAfterNoShow
	const showEnpNoShowCancelButton =
		isClient && !enpHasJoinedRoom && keepWaitingAfterEnpNoShow && apt?.status === "in_session"
	const showRenInSessionCancelButton =
		!isGuestParticipant &&
		(isEnp || isClient) &&
		Boolean(apt) &&
		canCancelRenInSessionAppointment({
			status: apt!.status,
			sessionMode: apt!.sessionMode,
			appointmentPurpose: apt!.appointmentPurpose,
			enbSigningStatus,
		})
	const notarizationBlocksCancel = notarizationCompleteBlocksCancel({
		appointmentPurpose: apt?.appointmentPurpose,
		enbSigningStatus,
	})

	React.useEffect(() => {
		if (!isEnp || !clientNoShowEligible || keepWaitingAfterNoShow || !sessionStartedAtMs) {
			return undefined
		}

		const graceMs = clientNoShowGraceMinutes * 60_000
		const openWhenDue = () => {
			if (noShowPromptShownRef.current || readNoShowKeepWaiting(appointmentId)) return
			if (Date.now() < sessionStartedAtMs + graceMs) return
			noShowPromptShownRef.current = true
			setClientNoShowPromptOpen(true)
		}

		openWhenDue()
		const remaining = sessionStartedAtMs + graceMs - Date.now()
		if (remaining <= 0) return undefined
		const timer = window.setTimeout(openWhenDue, remaining + 50)
		return () => window.clearTimeout(timer)
	}, [
		appointmentId,
		clientNoShowEligible,
		clientNoShowGraceMinutes,
		isEnp,
		keepWaitingAfterNoShow,
		sessionStartedAtMs,
	])

	React.useEffect(() => {
		if (!notarizationBlocksCancel) return
		setClientNoShowPromptOpen(false)
		setClientNoShowConfirmOpen(false)
		setRenInSessionCancelOpen(false)
		clearNoShowKeepWaiting(appointmentId)
		setKeepWaitingAfterNoShow(false)
	}, [appointmentId, notarizationBlocksCancel])

	/** False "completed" with pad-needed rows still blocks ENB — treat as incomplete. */
	const enbSigningComplete =
		enbSigningStatus === "completed" && myEnbPending.length === 0 && enbPendingCount === 0
	const canEndSession = enbSigningData?.canEndSession ?? false
	const ienLiveUsesDoconchainPrincipalSignature =
		enbSigningData?.ienLiveUsesDoconchainPrincipalSignature === true
	/**
	 * Live DocOnChain rows auto-record on ENP seal. Pre-signed rows (including in a mixed
	 * batch) still need the in-app pad — keep myPending so the client can sign those.
	 */
	const enbModalPending = myEnbPending
	/**
	 * canEndSession is only true once every sealed notarized PDF is stored (View works), so the
	 * ENP cannot end the session while a document still says it has not been published yet.
	 */
	const enbSigningGateBlocked = isEnp ? !canEndSession : !enbSigningComplete
	const waitingForSealedPdfPublish = isEnp && enbSigningComplete && !canEndSession
	const enbSigningBlocked = isConsultationEndSessionBlocked({
		isConsultation,
		enbSigningBlocked: enbSigningGateBlocked,
	})
	const principalEnbUrl = React.useMemo(() => buildEnbSignPageUrl(appointmentId), [appointmentId])
	const recordings = (recordingsQ.data as MeetingRecording[] | undefined) ?? []
	const documentSigning = useDocumentSigning(appointmentId)
	const documentPlotting = useMeetingPlotting(appointmentId)
	const signingScreenShareGateRef = React.useRef<SigningScreenShareGateHandle | null>(null)
	const plotDialogOpen = Boolean(documentPlotting.plotConfirmDocumentId)

	const requireSigningScreenShare = React.useCallback(
		(
			input: Parameters<SigningScreenShareGateHandle["requireScreenShareBeforeSigning"]>[0],
			afterReady: () => Promise<void> | void
		) => {
			if (!canShareScreen || !requireMeetingScreenShare) {
				void afterReady()
				return
			}
			const gate = signingScreenShareGateRef.current
			if (!gate) {
				toast.error("Meeting controls are still loading. Try signing again in a moment.")
				return
			}
			gate.requireScreenShareBeforeSigning(input, afterReady)
		},
		[canShareScreen, requireMeetingScreenShare]
	)

	function handleDeleteRecording(fileObjectId: string) {
		void deleteRecording.mutateAsync({ fileObjectId }).then(
			() => toast.success("Recording deleted."),
			e => toast.error(getOrpcMutationErrorMessage(e, "Could not delete recording."))
		)
	}

	React.useEffect(() => {
		if (!payload?.sessionRoomId) return undefined
		const roomId = payload.sessionRoomId
		void joinSessionRoom(roomId).catch(error => {
			if (env.NODE_ENV === "development") {
				// eslint-disable-next-line no-console
				console.error(
					`[qlegal-ws] Failed to join session room ${roomId}: ${
						error instanceof Error ? error.message : String(error)
					}`
				)
			}
			toast.warning("Live updates may be delayed. Reconnecting…")
		})
		return () => {
			leaveSessionRoom(roomId)
		}
	}, [payload?.sessionRoomId])

	const chatQ = useSessionChatQuery(payload?.sessionRoomId)
	const chatMessageList = chatQ.data as SessionChatMessage[] | undefined
	const chatMessageCount = chatMessageList?.length ?? null
	const compactChatVisible = isCompactLayout && compactPanelOpen && meetingSidebarTab === "chat"

	// Compact Chat tab badge: history present on join is not unread; opening Chat clears it.
	React.useEffect(() => {
		if (chatMessageCount === null) return
		if (compactChatSeenCount === null || compactChatVisible) {
			if (compactChatSeenCount !== chatMessageCount) setCompactChatSeenCount(chatMessageCount)
		}
	}, [chatMessageCount, compactChatSeenCount, compactChatVisible])

	const compactChatUnread =
		chatMessageList && compactChatSeenCount !== null && !compactChatVisible
			? chatMessageList
					.slice(compactChatSeenCount)
					.filter(
						message =>
							message.senderUserId !== session?.user?.id &&
							message.senderName !== payload?.displayName
					).length
			: 0

	// Compact: the thin "Client payment received" line dismisses itself after a few seconds.
	const compactPaymentReceivedShown =
		isCompactLayout &&
		isEnp &&
		Boolean(paymentStatus?.required) &&
		(paymentStatus?.totalFeePhp ?? 0) > 0 &&
		sessionFeesSatisfied
	React.useEffect(() => {
		if (!compactPaymentReceivedShown) return undefined
		const timer = window.setTimeout(() => {
			setDismissedCompactNotices(prev =>
				prev.has("payment-received") ? prev : new Set(prev).add("payment-received")
			)
		}, 8000)
		return () => window.clearTimeout(timer)
	}, [compactPaymentReceivedShown])

	React.useEffect(() => {
		if (!payload?.sessionRoomId) return undefined
		const roomId = payload.sessionRoomId
		const off = subscribeQlegalEvent("session:chat", event => {
			if (event.sessionRoomId !== roomId) return
			void chatQ.refetch()
		})
		return () => off()
	}, [payload?.sessionRoomId, chatQ])

	React.useEffect(() => {
		if (!payload?.sessionRoomId) return undefined
		const off = subscribeQlegalEvent("session:enb-signing", event => {
			if (event.appointmentId !== appointmentId) return
			void enbSigningQ.refetch()
			void aptQ.refetch()
			if (event.status === "completed" && isEnp) {
				toast.success(
					"All signers finished ENB signing. You can end the session once the notarized PDF is ready to view."
				)
			}
			if (
				!isEnp &&
				hasPreSignedMeetingDocuments &&
				event.status === "active" &&
				(event.pendingCount ?? 0) > 0 &&
				enbReadyNotifiedRef.current !==
					`${event.appointmentId}:${event.status}:${event.pendingCount}`
			) {
				const copy = clientPendingEnbBannerCopy({
					notarizationType: apt?.notarizationType ?? "acknowledgment",
					documentTitle: pendingEnbDocumentTitle,
				})
				enbReadyNotifiedRef.current = `${event.appointmentId}:${event.status}:${event.pendingCount}`
				setEnbPromptDismissed(false)
				setEnbModalOpen(true)
				toast.message(copy.requestToast)
			}
		})
		return () => off()
	}, [
		appointmentId,
		apt?.notarizationType,
		aptQ,
		enbSigningQ,
		hasPreSignedMeetingDocuments,
		isEnp,
		pendingEnbDocumentTitle,
		payload?.sessionRoomId,
	])

	React.useEffect(() => {
		setEnbPromptDismissed(false)
	}, [myEnbPending[0]?.id])

	React.useEffect(() => {
		if (isEnp || isConsultation) return
		if (
			!shouldPromptClientForPendingEnb({
				isConsultation,
				pendingForMe: myEnbPending.length,
				enbSigningStatus,
				hasPreSignedDocuments: hasPreSignedMeetingDocuments,
			})
		) {
			return
		}
		if (enbPromptDismissed) return
		setEnbModalOpen(true)
	}, [
		enbPromptDismissed,
		enbSigningStatus,
		hasPreSignedMeetingDocuments,
		isConsultation,
		isEnp,
		myEnbPending.length,
		myEnbPending[0]?.id,
	])

	React.useEffect(() => {
		if (!payload?.sessionRoomId) return undefined
		const off = subscribeQlegalEvent("session:meeting-signing-updated", event => {
			if (event.appointmentId !== appointmentId) return
			void enbSigningQ.refetch()
			void aptQ.refetch()
			void attachmentsQ.refetch()
			if (event.documentFileObjectId) {
				void queryClient.invalidateQueries({
					queryKey: api.session.listMeetingDocumentSigners.key({
						input: { meetingId: appointmentId, documentId: event.documentFileObjectId },
					}),
				})
				void queryClient.invalidateQueries({
					queryKey: api.session.listMeetingDocumentSignerAssignments.key({
						input: { meetingId: appointmentId, documentId: event.documentFileObjectId },
					}),
				})
			} else {
				void queryClient.invalidateQueries({ queryKey: api.session.key() })
			}
			// The compact Sign tab / "Sign now" banner follow each card's Sign Document button, which
			// also depends on the field-placement status (ENP confirmation of secretary-placed fields).
			// oRPC .key() is a partial-matching key, so without a document id this covers every
			// document of this meeting.
			void queryClient.invalidateQueries({
				queryKey: api.qsignSigning.getFieldPlacementStatus.key({
					input: {
						kind: "meeting",
						appointmentId,
						...(event.documentFileObjectId
							? { documentFileObjectId: event.documentFileObjectId }
							: {}),
					},
				}),
			})
		})
		return () => off()
	}, [appointmentId, aptQ, attachmentsQ, enbSigningQ, payload?.sessionRoomId, queryClient])

	const assignedPrincipalCount = enbSigningData?.assignedPrincipalCount ?? 0
	const enbSignedPrincipalCount = enbSigningData?.enbSignedPrincipalCount ?? 0
	const documentSignedPrincipalCount = enbSigningData?.documentSignedPrincipalCount ?? 0
	const canStartEnbSigning = enbSigningData?.canStartEnbSigning ?? false
	const showCompleteNotarization =
		isEnp &&
		!isConsultation &&
		!enbSigningComplete &&
		// Pure live DocOnChain auto-opens ENB; keep the CTA for pre-signed-only and mixed batches.
		(!ienLiveUsesDoconchainPrincipalSignature ||
			enbSigningStatus === "not_started" ||
			myEnbPending.length > 0)
	const completeNotarizationDisabled =
		startEnbSigning.isPending || (enbSigningStatus === "not_started" && !canStartEnbSigning)
	const enbProgressTotal = Math.max(assignedPrincipalCount, 1)
	const enbSignLabel = enbSignActionLabel(apt?.notarizationType ?? "acknowledgment")
	const attestationRequired = apt
		? requiresNotarialAttestation({
				kind: apt.kind,
				sessionMode: apt.sessionMode,
				// ENP meeting ENB / cert path: hybrid IEN parties need attestation.
				appearanceMode: apt.sessionMode === "hybrid" ? "in_person" : undefined,
			})
		: false
	const renMeetingAttestationActive = Boolean(apt && renSessionAttestationRequired(apt))
	const enpAttestationText = React.useMemo(() => {
		if (!apt) return ""
		return (
			notarialAttestationTextFor({
				notarizationType: apt.notarizationType,
				sessionMode: apt.sessionMode,
				role: "enp",
				appearanceMode: apt.sessionMode === "hybrid" ? "in_person" : undefined,
			}) ?? ""
		)
	}, [apt])

	const signAttestationDocumentName = React.useMemo(() => {
		if (!pendingSignAttestation) return null
		const rows = (attachmentsQ.data as AppointmentAttachment[] | undefined) ?? []
		return (
			rows.find(r => r.fileObjectId === pendingSignAttestation.documentId)?.documentName?.trim() ||
			null
		)
	}, [attachmentsQ.data, pendingSignAttestation])

	const signAttestationText = React.useMemo(() => {
		if (!apt || !pendingSignAttestation) return ""
		const rows = (attachmentsQ.data as AppointmentAttachment[] | undefined) ?? []
		const attachment = rows.find(r => r.fileObjectId === pendingSignAttestation.documentId)
		const signingMode = attachment?.signingMode === "pre_signed" ? "pre_signed" : "live"
		const assigned = (signAttestationSignersQ.data as ListMeetingDocumentSignersResult | undefined)
			?.signers
		const assignedAppearance = currentUserId
			? assigned?.find(s => s.userId === currentUserId)?.appearanceMode
			: undefined
		const appearanceMode =
			assignedAppearance === "in_person" || assignedAppearance === "remote"
				? assignedAppearance
				: apt.sessionMode === "hybrid"
					? defaultSignerAppearance({
							sessionMode: "hybrid",
							isAppointmentClient: Boolean(currentUserId && apt.clientId === currentUserId),
							isEnp: Boolean(currentUserId && apt.enpId === currentUserId),
							clientPreferredAppearance: apt.clientAppearanceMode,
						})
					: undefined
		return resolveRenAttestationText({
			notarizationType: apt.notarizationType,
			sessionMode: apt.sessionMode,
			role: pendingSignAttestation.role,
			signingMode,
			appearanceMode,
		})
	}, [apt, attachmentsQ.data, currentUserId, pendingSignAttestation, signAttestationSignersQ.data])

	const gatedDocumentSigning = React.useMemo(
		() => ({
			...documentSigning,
			handleSignClick: (
				email: string,
				documentId: string,
				role: IenAttestationRole = "principal"
			) => {
				void (async () => {
					if (
						!apt ||
						!renMeetingAttestationActive ||
						!roleNeedsRenAttestation({
							role,
							notarizationType: apt.notarizationType,
						})
					) {
						requireSigningScreenShare(
							{
								targetKind: "document",
								targetId: documentId,
								signerRole: role,
							},
							() => documentSigning.handleSignClick(email, documentId, role)
						)
						return
					}

					const lobbyAcked = hasRenLobbyAttestationAck(appointmentId, role)

					if (lobbyAcked) {
						try {
							await recordSignAttestation.mutateAsync({
								id: appointmentId,
								documentFileId: documentId,
								role,
								acknowledged: true,
							})
							requireSigningScreenShare(
								{
									targetKind: "document",
									targetId: documentId,
									signerRole: role,
								},
								() => documentSigning.handleSignClick(email, documentId, role)
							)
							return
						} catch (e) {
							// Local lobby ack without a DB row — force the in-meeting dialog so signing
							// cannot open against a missing `ien_notarial_attestations` record.
							writeRenLobbyAttestationAck(renLobbyAttestationStorageKey(appointmentId, role), false)
							toast.error(
								getOrpcMutationErrorMessage(e, "Could not record your notarial acknowledgment.")
							)
						}
					}

					pendingSignAttestationRef.current = { email, documentId, role }
					setPendingSignAttestation({ email, documentId, role })
					setSignAttestationAcknowledged(false)
					setSignAttestationOpen(true)
				})()
			},
		}),
		[
			appointmentId,
			apt,
			documentSigning,
			recordSignAttestation,
			renMeetingAttestationActive,
			requireSigningScreenShare,
		]
	)

	async function recordEnpAttestationsForDocuments(): Promise<boolean> {
		const documentIds = ((attachmentsQ.data as AppointmentAttachment[] | undefined) ?? [])
			.filter(a => Boolean(a.quicksignProjectId) || a.signingMode === "pre_signed")
			.map(a => a.fileObjectId)
		if (!documentIds.length) {
			toast.error("No session documents found for notarial acknowledgment.")
			return false
		}
		for (const documentFileId of documentIds) {
			await recordEnpAttestation.mutateAsync({
				id: appointmentId,
				documentFileId,
				role: "enp",
				acknowledged: true,
			})
		}
		writeRenLobbyAttestationAck(renLobbyAttestationStorageKey(appointmentId, "enp"), true)
		return true
	}

	const exitMeetingAfterEnpEnded = React.useCallback(() => {
		if (endedLocallyRef.current) {
			endedLocallyRef.current = false
			return
		}
		if (sessionEndedRef.current) return
		sessionEndedRef.current = true
		const roomId = payload?.sessionRoomId
		if (roomId) leaveSessionRoom(roomId)
		clearJoinPayload(appointmentId)
		// Acknowledge in-meeting before redirect (avoids a second dialog on appointments).
		setEnpEndedAckOpen(true)
	}, [appointmentId, payload?.sessionRoomId])

	const confirmEnpEndedAck = React.useCallback(() => {
		setEnpEndedAckOpen(false)
		router.replace(appointmentsHomeHref)
	}, [appointmentsHomeHref, router])

	const exitMeetingAfterReschedule = React.useCallback(() => {
		if (sessionEndedRef.current) return
		sessionEndedRef.current = true
		endedLocallyRef.current = false
		const roomId = payload?.sessionRoomId
		if (roomId) leaveSessionRoom(roomId)
		clearJoinPayload(appointmentId)
		toast.message(
			"Live meeting closed for the new schedule. Start meeting again at the updated signer time."
		)
		const detailHref = (
			isGuestParticipant ? appointmentsHomeHref : (`/appointments/${appointmentId}` as const)
		) as Route
		router.replace(detailHref)
	}, [appointmentId, appointmentsHomeHref, isGuestParticipant, payload?.sessionRoomId, router])

	React.useEffect(() => {
		const off = subscribeQlegalEvent("appointments:updated", p => {
			if (p.appointmentId !== appointmentId) return
			void aptQ.refetch()
			if (p.status !== "ended" && p.status !== "cancelled") {
				void enbSigningQ.refetch()
				void attachmentsQ.refetch()
				void queryClient.invalidateQueries({ queryKey: api.session.key() })
			}
			if (p.status === "cancelled") {
				clearJoinPayload(appointmentId)
				return
			}
			if (p.status !== "ended") return
			if (isEnp) {
				if (endedLocallyRef.current) {
					endedLocallyRef.current = false
					return
				}
				setSessionEndedByEnp(true)
				return
			}
			exitMeetingAfterEnpEnded()
		})
		return () => off()
	}, [appointmentId, aptQ, attachmentsQ, enbSigningQ, exitMeetingAfterEnpEnded, isEnp, queryClient])

	React.useEffect(() => {
		if (!payload?.sessionRoomId) return undefined
		const roomId = payload.sessionRoomId
		const off = subscribeQlegalEvent("session:ended", p => {
			if (p.sessionRoomId !== roomId && p.appointmentId !== appointmentId) return
			if (isSessionEndedForReschedule(p.reason)) {
				exitMeetingAfterReschedule()
				return
			}
			if (isEnp) {
				if (endedLocallyRef.current) {
					endedLocallyRef.current = false
					return
				}
				setSessionEndedByEnp(true)
				return
			}
			exitMeetingAfterEnpEnded()
		})
		return () => off()
	}, [
		appointmentId,
		exitMeetingAfterEnpEnded,
		exitMeetingAfterReschedule,
		isEnp,
		payload?.sessionRoomId,
	])

	React.useEffect(() => {
		if (!apt) return
		if (
			!shouldExitLiveMeetingAfterSessionEnded({
				appointmentStatus: apt.status,
				isEnp: Boolean(isEnp),
			})
		) {
			return
		}
		exitMeetingAfterEnpEnded()
	}, [apt, exitMeetingAfterEnpEnded, isEnp])

	React.useEffect(() => {
		if (isGuestParticipant || !apt) return
		if (!shouldRedirectUnavailablePrincipalSessionRoute(apt, currentUserId)) return
		exitMeetingAfterEnpEnded()
	}, [apt, currentUserId, exitMeetingAfterEnpEnded, isGuestParticipant])

	React.useEffect(() => {
		if (isGuestParticipant || !apt || !currentUserId) return
		if (apt.status === "cancelled") return
		if (!isInPersonQuicksignAppointment(apt)) return
		router.replace(
			ienInPersonReturnPath({
				isEnp: currentUserId === apt.enpId,
				appointmentId: apt.id,
			}) as Route
		)
	}, [apt, currentUserId, isGuestParticipant, router])

	React.useEffect(() => {
		const offPayment = subscribeQlegalEvent("appointments:payment-updated", p => {
			if (p.appointmentId !== appointmentId) return
			void paymentQ.refetch()
			void unfinishedChoiceQ.refetch()
			if (p.status === "succeeded" && payload?.participantRole === "enp") {
				toast.success("Client payment received. You can end the session when ready.")
			}
			if (p.status === "succeeded" && isGuestParticipant) {
				toast.success("Session payment received. Notarized documents are now available.")
			}
			if (p.status === "extension_cash_rejected" && isClient) {
				toast.message(EXTENSION_CASH_REJECTED_NOTICE)
			}
		})
		return () => offPayment()
	}, [
		appointmentId,
		paymentQ,
		unfinishedChoiceQ,
		payload?.participantRole,
		isGuestParticipant,
		isClient,
	])

	React.useEffect(() => {
		if (!isGuestInvite || sessionPending || session?.user?.id) return
		if (authRedirectedRef.current) return
		authRedirectedRef.current = true
		const returnPath = guestInviteToken?.trim()
			? buildGuestMeetingPath(appointmentId, guestInviteToken.trim())
			: (`/appointments/${appointmentId}/lobby` as const)
		savePostLoginRedirect(returnPath)
		router.replace(
			(guestInviteToken?.trim()
				? buildGuestSignupPath(appointmentId, guestInviteToken.trim())
				: `/login?redirect=${encodeURIComponent(returnPath)}`) as Route
		)
	}, [appointmentId, guestInviteToken, isGuestInvite, router, session?.user?.id, sessionPending])

	// Invited principals/witnesses without a lobby-minted join token go to the Session lobby.
	const guestNeedsLobby =
		isGuestInvite &&
		!guestPrejoinReady &&
		!(Boolean(payload?.token?.trim()) && Boolean(payload?.livekitUrl?.trim()))
	React.useEffect(() => {
		if (!guestNeedsLobby || sessionPending || !session?.user?.id) return
		const token = guestInviteToken?.trim()
		router.replace(
			(token
				? `/appointments/${appointmentId}/lobby?guest=${encodeURIComponent(token)}`
				: `/appointments/${appointmentId}/lobby`) as Route
		)
	}, [appointmentId, guestInviteToken, guestNeedsLobby, router, session?.user?.id, sessionPending])
	const preparedRef = React.useRef(false)
	React.useEffect(() => {
		preparedRef.current = false
		guestPreparedRef.current = false
		setMeetingSidebarTab("docs")
	}, [appointmentId])

	async function prepareGuestJoin() {
		if (!isGuestInvite) return
		if (!meetingTab.claim()) return
		setError(null)
		const join = (await issueGuestJoin.mutateAsync({
			appointmentId,
			...(guestInviteToken?.trim() ? { guestInviteToken: guestInviteToken.trim() } : {}),
		})) as JoinTokenPayload
		storeJoinPayload(appointmentId, join)
		setPayload(join)
	}

	function retryMeetingConnection() {
		clearJoinPayload(appointmentId)
		setPayload(null)
		setError(null)

		if (isGuestInvite) {
			guestPreparedRef.current = false
			// Keep geoOk / prejoin shell so Retry does not wipe passed lobby checks.
			void prepareGuestJoin().catch(e => {
				const outcome = guestJoinFailureOutcome(e)
				guestPreparedRef.current = outcome.keepAttemptGuard
				setGuestGeoOk(outcome.geoOk)
				setGuestPrejoinReady(outcome.prejoinReady)
				setError(guestJoinErrorMessage(e, "Could not join the meeting."))
			})
			return
		}

		preparedRef.current = false
		void (async () => {
			try {
				if (!meetingTab.claim()) return
				if (!apt || !canAccessMeetingLobby(apt)) {
					setError("Open the session lobby first, then try entering the meeting again.")
					return
				}
				if (apt.status === "confirmed") {
					await startSession.mutateAsync({ id: appointmentId, status: "in_session" })
				}
				const join = (await issueJoin.mutateAsync(appointmentId)) as JoinTokenPayload
				storeJoinPayload(appointmentId, join)
				setPayload(join)
			} catch (e) {
				setError(
					getOrpcMutationErrorMessage(
						e,
						"Could not prepare the meeting connection. Open the session lobby first, then try again."
					)
				)
			}
		})()
	}

	const locationStatusReady = isLobbyLocationStatusReadyForRedirect(lobbyLocationStatusQ)
	const locationVerified = lobbyLocationStatusQ.data?.verified === true
	const issueJoinLocationFailed = Boolean(error && isLocationVerificationJoinError(error))
	const hasValidJoinPayload = Boolean(payload?.token?.trim() && payload.livekitUrl?.trim())

	React.useEffect(() => {
		if (
			!shouldRedirectMeetingToLobby({
				isGuestInvite,
				isConsultation: meetingIsConsultation,
				canOpenMeeting: Boolean(
					apt && canAccessMeetingLobby(apt, { viewerUserId: session?.user?.id })
				),
				locationStatusReady,
				locationVerified,
				issueJoinLocationFailed,
				hasValidJoinPayload,
			})
		) {
			return
		}
		clearJoinPayload(appointmentId)
		setPayload(null)
		router.replace(meetingLobbyHref)
	}, [
		appointmentId,
		apt,
		hasValidJoinPayload,
		isGuestInvite,
		issueJoinLocationFailed,
		locationStatusReady,
		locationVerified,
		meetingIsConsultation,
		meetingLobbyHref,
		router,
		session?.user?.id,
	])

	React.useEffect(() => {
		let cancelled = false

		const cached = readJoinPayload(appointmentId)
		if (cached) {
			if (!meetingTab.claim()) return undefined
			setPayload(cached)
			return undefined
		}

		if (isGuestInvite) {
			if (sessionPending || !session?.user?.id) return undefined
			if (!guestPrejoinReady) return undefined
			if (guestPreparedRef.current) return undefined
			guestPreparedRef.current = true
			;(async () => {
				try {
					if (!meetingTab.claim()) {
						guestPreparedRef.current = false
						return
					}
					await prepareGuestJoin()
				} catch (e) {
					if (isGuestInviteAccountMismatch(e)) {
						// Wrong account for this invite: never retry; reopen the checks so the
						// account-mismatch screen (from a fresh lobby check) replaces the meeting.
						guestPreparedRef.current = true
						clearJoinPayload(appointmentId)
						if (cancelled) return
						setGuestGeoOk(false)
						setGuestPrejoinReady(false)
						void queryClient.invalidateQueries({ queryKey: api.session.lobbyCheck.key() })
						return
					}
					const outcome = guestJoinFailureOutcome(e)
					// A refused or network join stays put: keep the guard so only a manual retry asks again.
					guestPreparedRef.current = outcome.keepAttemptGuard
					if (cancelled) return
					setGuestGeoOk(outcome.geoOk)
					setGuestPrejoinReady(outcome.prejoinReady)
					setError(
						guestJoinErrorMessage(
							e,
							"Could not join this meeting. Ask the notary to confirm the session is live."
						)
					)
				}
			})()
			return () => {
				cancelled = true
			}
		}

		if (!apt || !canAccessMeetingLobby(apt)) return undefined

		if (preparedRef.current) return undefined
		preparedRef.current = true
		;(async () => {
			try {
				setError(null)
				if (!meetingTab.claim()) {
					preparedRef.current = false
					return
				}
				if (apt.status === "confirmed") {
					await startSession.mutateAsync({ id: appointmentId, status: "in_session" })
				}
				const join = (await issueJoin.mutateAsync(appointmentId)) as JoinTokenPayload
				if (cancelled) return
				storeJoinPayload(appointmentId, join)
				setPayload(join)
			} catch (e) {
				preparedRef.current = false
				if (!cancelled) {
					setError(
						getOrpcMutationErrorMessage(
							e,
							"Could not prepare the meeting connection. Confirm LiveKit env on the API and identity checks, or open the session lobby first."
						)
					)
				}
			}
		})()

		return () => {
			cancelled = true
		}
		// We intentionally key off appointment identity/status only.
		// Mutation objects can be unstable between renders and trigger update loops.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [
		appointmentId,
		apt?.id,
		apt?.status,
		guestInviteToken,
		guestPrejoinReady,
		meetingTab.status,
		isGuestInvite,
		session?.user?.id,
		sessionPending,
	])

	React.useEffect(() => {
		if (!isGuestInvite || !guestPrejoinReady || !session?.user?.id) return
		if (readJoinPayload(appointmentId)) return
		guestPreparedRef.current = false
	}, [appointmentId, guestPrejoinReady, isGuestInvite, session?.user?.id])

	/**
	 * Keep the app-held LiveKit JWT fresh for remounts / retry. LiveKitRoomBoundary
	 * pins the first connect token so this refresh does not call `room.connect()` again.
	 */
	React.useEffect(() => {
		if (!payload?.token || tabTakeoverRequested) return
		const delayMs = liveKitTokenRefreshDelayMs(payload.token)
		if (delayMs === null) return

		let cancelled = false
		const timer = window.setTimeout(() => {
			void (async () => {
				try {
					const join = (
						isGuestInvite || payload?.participantRole === "guest_signer"
							? await issueGuestJoin.mutateAsync({
									appointmentId,
									...(guestInviteToken?.trim()
										? { guestInviteToken: guestInviteToken.trim() }
										: {}),
								})
							: await issueJoin.mutateAsync(appointmentId)
					) as JoinTokenPayload
					if (cancelled || sessionEndedRef.current) return
					storeJoinPayload(appointmentId, join)
					setPayload(join)
				} catch {
					/* Keep the live room; a later remount remints via the join endpoints. */
				}
			})()
		}, delayMs)

		return () => {
			cancelled = true
			window.clearTimeout(timer)
		}
		// Mutation objects are unstable; key off the token and invite identity only.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [appointmentId, guestInviteToken, isGuestInvite, payload?.token, tabTakeoverRequested])

	function onLeave() {
		if (!isGuestParticipant && paymentBlocked && isClient) {
			toast.error("Complete QRPH payment in the Payment tab before leaving the meeting.")
			return
		}
		if (!isGuestParticipant && paymentBlocked && isEnp) {
			toast.error("The client must complete QRPH payment before you can leave the meeting.")
			return
		}
		const hasPreSignedDocuments = (
			(attachmentsQ.data as AppointmentAttachment[] | undefined) ?? []
		).some(a => a.signingMode === "pre_signed")
		if (
			!isEnp &&
			shouldPromptClientLeaveForPendingEnb({
				isConsultation,
				pendingForMe: myEnbPending.length,
				enbSigningStatus,
				hasPreSignedDocuments,
			})
		) {
			setLeavePendingEnbOpen(true)
			return
		}
		const roomId = payload?.sessionRoomId
		const leave = () => {
			clearJoinPayload(appointmentId)
			router.push(appointmentsHomeHref)
		}
		if (isEnp && roomId) {
			void pauseMeeting
				.mutateAsync(roomId)
				.catch(() => undefined)
				.finally(leave)
			return
		}
		leave()
	}

	async function onConfirmRenInSessionCancel(payloadReason: {
		reason: string
		reasonCode: string
	}) {
		try {
			await cancelAppointment.mutateAsync({
				id: appointmentId,
				reason: payloadReason.reason,
				reasonCode: payloadReason.reasonCode,
			})
			toast.success("Session cancelled")
			setRenInSessionCancelOpen(false)
			const roomId = payload?.sessionRoomId
			if (roomId) leaveSessionRoom(roomId)
			clearJoinPayload(appointmentId)
			router.replace(appointmentsHomeHref)
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not cancel session"))
		}
	}

	function onDisconnected() {
		if (sessionEndedRef.current || tabTakeoverRequested) return
		onLeave()
	}

	function startRecordingAfterConnect() {
		if (!payload?.sessionRoomId || !apt) return
		const roomId = payload.sessionRoomId
		if (isQueuedAdmission && !isEnp) {
			void confirmSignerConnected.mutateAsync({ appointmentId }).catch(() => undefined)
		}
		const shouldRecord = shouldAutoStartRenRoomRecording({
			sessionMode: apt.sessionMode,
			appointmentPurpose: apt.appointmentPurpose,
			kind: apt.kind,
			clientRecordingRequested: apt.clientRecordingRequested,
			enpRecordingRequested: apt.enpRecordingRequested,
		})
		void (async () => {
			// Resume before joining the WS room so the gateway does not replay meeting-paused.
			// Do not gate this on recording start — an aborted/null recording result must not
			// leave the ENP stuck on a frozen countdown after rejoin.
			if (isEnp) {
				const resumed = await resumeMeeting.mutateAsync(roomId).catch(() => null)
				setLiveMeetingPausedAt(null)
				if (resumed?.meetingEndsAt) setLiveMeetingEndsAt(resumed.meetingEndsAt)
				setPayload(prev => {
					if (!prev) return prev
					const next = joinPayloadAfterEnpResume(prev, resumed)
					storeJoinPayload(appointmentId, next)
					return next
				})
			}

			if (recordingStart.requestedRef.current) return
			if (!recordingStart.claim()) return
			try {
				await joinSessionRoom(roomId).catch(() => undefined)
				if (!shouldRecord) {
					setServerRecordingActive(false)
					setRecordingStartFailed(false)
					setRecordingStartedAt(null)
					return
				}
				// "finalizing" = the previous recording part is still wrapping up: not a failure.
				// start() waits and asks again (about every 3s, up to 5 tries) before failing, and
				// gives the start slot back on any non-active end so a reconnect can try again.
				const result = await recordingStart.start(roomId)
				if (result === null) return
				setLiveSessionRun(result.sessionRun ?? null)
				if (result.recordingActive) {
					setServerRecordingActive(true)
					setRecordingStartFailed(false)
					setRecordingStartedAt(result.recordingStartedAt ?? new Date().toISOString())
				} else {
					setServerRecordingActive(false)
					setRecordingStartFailed(true)
					const detail = result.message?.trim()
					toast.error(
						detail
							? `Session recording did not start: ${detail}`
							: "Session recording did not start."
					)
				}
			} catch (e) {
				recordingStart.release()
				setRecordingStartFailed(true)
				toast.error(getOrpcMutationErrorMessage(e, "Could not start session recording."))
			}
		})()
	}

	React.useEffect(() => {
		if (!apt || !payload?.sessionRoomId) return
		startRecordingAfterConnect()
		// eslint-disable-next-line react-hooks/exhaustive-deps -- only retry once appointment flags are available after connect
	}, [apt?.id, apt?.clientRecordingRequested, apt?.enpRecordingRequested, payload?.sessionRoomId])

	const wasInLiveSessionRef = React.useRef(false)
	const redirectedToRecordingsRef = React.useRef(false)
	React.useEffect(() => {
		if (apt?.status === "in_session") wasInLiveSessionRef.current = true
	}, [apt?.status])
	React.useEffect(() => {
		if (
			redirectedToRecordingsRef.current ||
			!wasInLiveSessionRef.current ||
			!apt ||
			apt.status !== "ended" ||
			isEnp
		) {
			return
		}
		const recordingSaved = shouldAutoStartRenRoomRecording({
			sessionMode: apt.sessionMode,
			appointmentPurpose: apt.appointmentPurpose,
			kind: apt.kind,
			clientRecordingRequested: apt.clientRecordingRequested,
			enpRecordingRequested: apt.enpRecordingRequested,
		})
		const canOpenLibrary = canAccessRenSessionRecording({
			sessionMode: apt.sessionMode,
			appointmentPurpose: apt.appointmentPurpose,
			kind: apt.kind,
			viewerRole: "client",
			clientRecordingRequested: apt.clientRecordingRequested,
			enpRecordingRequested: apt.enpRecordingRequested,
		})
		if (!recordingSaved || !canOpenLibrary) return
		redirectedToRecordingsRef.current = true
		router.push("/recordings" as Route)
	}, [apt, isEnp, router])

	async function runStartEnbSigning() {
		const wasAlreadyActive = enbSigningStatus === "active"
		const result = await startEnbSigning.mutateAsync()
		const usesDoconchainSignature = result.ienLiveUsesDoconchainPrincipalSignature === true
		if (result.status === "completed") {
			toast.success("ENB signing complete. You may end the session.")
		} else if (wasAlreadyActive) {
			toast.info(
				usesDoconchainSignature
					? "Notarial book is ready. Party Blockchain signatures record automatically when you seal as ENP."
					: "Signing prompts emailed again to participants who have not signed yet."
			)
		} else if (usesDoconchainSignature && (result.myPending?.length ?? 0) > 0) {
			toast.success(
				"Notarization opened. Live DocOnChain entries record automatically; principals still need to sign the notarial book for pre-signed documents."
			)
		} else if (usesDoconchainSignature) {
			toast.success(
				"Notarization opened. Seal as ENP to finish — party Blockchain signatures are recorded on the notarial book automatically."
			)
		} else {
			toast.success(
				"Notarization started. Principals can scan the QR code or use the email link to sign the notarial book."
			)
		}
	}

	async function onCompleteNotarization() {
		if (attestationRequired && enbSigningStatus === "not_started") {
			const lobbyAcked = hasRenLobbyAttestationAck(appointmentId, "enp")
			if (lobbyAcked) {
				setIsSubmittingEnpAttestation(true)
				try {
					if (!(await recordEnpAttestationsForDocuments())) return
					await runStartEnbSigning()
				} catch (e) {
					toast.error(
						getOrpcMutationErrorMessage(
							e,
							"Could not start ENB signing. At least one principal must finish signing the document first."
						)
					)
				} finally {
					setIsSubmittingEnpAttestation(false)
				}
				return
			}
			setEnpAttestationAcknowledged(false)
			setEnpAttestationOpen(true)
			return
		}

		try {
			await runStartEnbSigning()
		} catch (e) {
			toast.error(
				getOrpcMutationErrorMessage(
					e,
					"Could not start ENB signing. At least one principal must finish signing the document first."
				)
			)
		}
	}

	React.useEffect(() => {
		if (!isEnp || isConsultation) return
		if (enbSigningStatus !== "not_started") {
			autoCompleteNotarizationRef.current = false
			return
		}
		if (!canStartEnbSigning) return
		if (!notarizedPdfEndSessionGate.allDocumentsSigned) return
		if (completeNotarizationDisabled || startEnbSigning.isPending) return
		if (autoCompleteNotarizationRef.current) return
		autoCompleteNotarizationRef.current = true
		void onCompleteNotarization()
	}, [
		canStartEnbSigning,
		completeNotarizationDisabled,
		enbSigningStatus,
		isConsultation,
		isEnp,
		notarizedPdfEndSessionGate.allDocumentsSigned,
		startEnbSigning.isPending,
	])

	async function onConfirmEnpAttestation() {
		if (!enpAttestationAcknowledged) return

		setIsSubmittingEnpAttestation(true)
		try {
			if (!(await recordEnpAttestationsForDocuments())) return
			setEnpAttestationOpen(false)
			setEnpAttestationAcknowledged(false)
			await runStartEnbSigning()
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not record your acknowledgment."))
		} finally {
			setIsSubmittingEnpAttestation(false)
		}
	}

	async function onConfirmSignAttestation() {
		const pending = pendingSignAttestationRef.current ?? pendingSignAttestation
		if (!pending || !signAttestationAcknowledged) return

		setIsSubmittingSignAttestation(true)
		try {
			await recordSignAttestation.mutateAsync({
				id: appointmentId,
				documentFileId: pending.documentId,
				role: pending.role,
				acknowledged: true,
			})
			writeRenLobbyAttestationAck(renLobbyAttestationStorageKey(appointmentId, pending.role), true)
			setSignAttestationOpen(false)
			setPendingSignAttestation(null)
			pendingSignAttestationRef.current = null
			setSignAttestationAcknowledged(false)
			requireSigningScreenShare(
				{
					targetKind: "document",
					targetId: pending.documentId,
					signerRole: pending.role,
				},
				() => documentSigning.handleSignClick(pending.email, pending.documentId, pending.role)
			)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not record your acknowledgment."))
		} finally {
			setIsSubmittingSignAttestation(false)
		}
	}

	async function signEnbEntryAfterScreenShare(
		requestId: string,
		acknowledgment: string,
		signatureImageData: string | undefined
	) {
		setSigningEnbRequestId(requestId)
		const documentTitle =
			enbModalPending.find(request => request.id === requestId)?.documentTitle ??
			myEnbPending.find(request => request.id === requestId)?.documentTitle ??
			null
		try {
			const result = await signEnbEntry.mutateAsync({
				requestId,
				signatureAcknowledgment: acknowledgment,
				signatureImageData,
			})
			if (result.status.pendingCount === 0) {
				setEnbModalOpen(false)
				setEnbPromptDismissed(false)
				toast.success(
					clientEnbSignedConfirmation({
						notarizationType: apt?.notarizationType ?? "acknowledgment",
						remainingPendingCount: 0,
						documentTitle,
					})
				)
			} else {
				toast.success(
					clientEnbSignedConfirmation({
						notarizationType: apt?.notarizationType ?? "acknowledgment",
						remainingPendingCount: result.status.pendingCount,
						documentTitle,
					})
				)
			}
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, ENB_SIGN_ERROR_TOAST))
		} finally {
			setSigningEnbRequestId(null)
		}
	}

	function onSignEnbEntry(
		requestId: string,
		acknowledgment: string,
		signatureImageData: string | undefined
	) {
		const pendingRequest = enbModalPending.find(request => request.id === requestId)
		requireSigningScreenShare(
			{
				targetKind: "enb_entry",
				targetId: requestId,
				signerRole: pendingRequest?.signerRole === "witness" ? "witness" : "principal",
			},
			() => signEnbEntryAfterScreenShare(requestId, acknowledgment, signatureImageData)
		)
	}

	async function onEndSessionForEnp() {
		if (paymentBlocked) {
			toast.error("The client must complete QRPH payment before you can end the session.")
			return
		}
		if (
			isConsultationEndSessionBlocked({ isConsultation, enbSigningBlocked: enbSigningGateBlocked })
		) {
			if (waitingForSealedPdfPublish) {
				toast.message(
					"Please wait, your document is still processing. Open it with View, then end the session once it is ready."
				)
			} else if (enbSigningStatus === "active" && enbPendingCount > 0) {
				toast.error(
					enpWaitingForClientEnbMessage({
						notarizationType: apt?.notarizationType ?? "acknowledgment",
					})
				)
			} else {
				const padStillPending = enbPendingCount > 0 || myEnbPending.length > 0
				toast.error(
					enbSigningStatus === "active" || padStillPending
						? "All signers must finish document and notarial book signing before you can end the session."
						: ienLiveUsesDoconchainPrincipalSignature
							? "Wait for all document signatures (including your ENP seal) to finish before ending the session."
							: "Use Complete notarization to open notarial book signing before ending the session."
				)
			}
			return
		}
		if (notarizedPdfEndSessionGate.blocked) {
			toast.message(notarizedPdfEndSessionGate.message)
			return
		}
		const confirmVariant = endSessionConfirmVariant({
			sessionMode: apt?.sessionMode,
			clientHasJoinedRoom,
			uploaderRequesterOnly,
		})
		if (confirmVariant === "hybrid") {
			setEndHybridSessionOpen(true)
			return
		}
		if (confirmVariant === "without_client") {
			setEndWithoutClientOpen(true)
			return
		}
		setEndStandardSessionOpen(true)
	}

	async function confirmEndSessionForEnp() {
		setEndWithoutClientOpen(false)
		setEndHybridSessionOpen(false)
		setEndStandardSessionOpen(false)
		endedLocallyRef.current = true
		sessionEndedRef.current = true
		try {
			await startSession.mutateAsync({ id: appointmentId, status: "ended" })
			clearJoinPayload(appointmentId)
			const recordingSaved =
				Boolean(apt) &&
				shouldAutoStartRenRoomRecording({
					sessionMode: apt!.sessionMode,
					appointmentPurpose: apt!.appointmentPurpose,
					kind: apt!.kind,
					clientRecordingRequested: apt!.clientRecordingRequested,
					enpRecordingRequested: apt!.enpRecordingRequested,
				})
			if (recordingSaved) {
				toast.success("Meeting ended. The session recordings are in Session Recordings.")
				router.push("/recordings" as Route)
				return
			}
			toast.success(
				isConsultation
					? "Consultation meeting ended."
					: "Meeting ended. Fully signed instruments are added to your notarial registry in signing order, with notarized PDFs from Blockchain when available."
			)
			setSessionEndedByEnp(true)
		} catch (e) {
			endedLocallyRef.current = false
			sessionEndedRef.current = false
			toast.error(getOrpcMutationErrorMessage(e, "Could not end the meeting."))
		}
	}

	function onKeepWaitingForClient() {
		writeNoShowKeepWaiting(appointmentId)
		setKeepWaitingAfterNoShow(true)
		setClientNoShowPromptOpen(false)
		toast.message("Still waiting for the client. Use Cancel appointment when you are ready.")
	}

	async function confirmClientNoShowCancel() {
		noShowCancelStartedRef.current = true
		try {
			await applyClientNoShow.mutateAsync({ id: appointmentId })
			clearNoShowKeepWaiting(appointmentId)
			clearJoinPayload(appointmentId)
			setClientNoShowPromptOpen(false)
			setClientNoShowConfirmOpen(false)
			toast.success("Appointment cancelled as client no-show.")
			await aptQ.refetch()
		} catch (e) {
			noShowCancelStartedRef.current = false
			toast.error(getOrpcMutationErrorMessage(e, "Could not cancel as client no-show."))
		}
	}

	function onKeepWaitingForEnp() {
		writeEnpNoShowKeepWaiting(appointmentId)
		setKeepWaitingAfterEnpNoShow(true)
		setEnpNoShowPromptOpen(false)
		toast.message("Still waiting for the notary. Use Cancel appointment when you are ready.")
	}

	async function confirmEnpNoShowCancel() {
		enpNoShowCancelStartedRef.current = true
		try {
			await applyEnpNoShow.mutateAsync({ id: appointmentId })
			clearEnpNoShowKeepWaiting(appointmentId)
			clearJoinPayload(appointmentId)
			setEnpNoShowPromptOpen(false)
			setEnpNoShowConfirmOpen(false)
			toast.success("Appointment cancelled as notary no-show. Any held payment was refunded.")
			await aptQ.refetch()
		} catch (e) {
			enpNoShowCancelStartedRef.current = false
			toast.error(getOrpcMutationErrorMessage(e, "Could not cancel as notary no-show."))
		}
	}

	if (isGuestInvite && sessionPending) {
		return <p className="text-muted-foreground text-sm">Checking sign-in…</p>
	}

	if (isGuestInvite && !session?.user?.id) {
		return <p className="text-muted-foreground text-sm">Redirecting to sign in…</p>
	}
	if (tabTakeoverRequested) {
		return (
			<div className="flex min-h-dvh items-center justify-center px-4 py-10 text-center">
				<div className="space-y-2">
					<h2 className="text-lg font-semibold">Meeting moved to another tab</h2>
					<p className="text-muted-foreground max-w-md text-sm">
						This meeting is now active in the newer tab. You can safely close this tab.
					</p>
				</div>
			</div>
		)
	}
	if (meetingTab.status === "conflict" || meetingTab.status === "taking-over") {
		return (
			<div className="flex min-h-dvh items-center justify-center px-4 py-10">
				<Dialog open>
					<DialogContent showCloseButton={false}>
						<DialogHeader>
							<DialogTitle>You are already in another session</DialogTitle>
							<DialogDescription>
								You are already in another active session. Switching here will leave that session.
							</DialogDescription>
						</DialogHeader>
						<DialogFooter>
							<Button
								variant="outline"
								disabled={meetingTab.status === "taking-over"}
								onClick={() => router.push(appointmentsHomeHref)}
							>
								Cancel
							</Button>
							<Button
								disabled={meetingTab.status === "taking-over"}
								onClick={() => {
									clearJoinPayload(appointmentId)
									setPayload(null)
									preparedRef.current = false
									guestPreparedRef.current = false
									meetingTab.takeOver()
								}}
							>
								{meetingTab.status === "taking-over" ? "Switching…" : "Switch to this tab"}
							</Button>
						</DialogFooter>
					</DialogContent>
				</Dialog>
			</div>
		)
	}

	if (enpEndedAckOpen) {
		return (
			<main className="bg-muted/20 flex min-h-dvh items-center justify-center px-4 py-10">
				<p className="text-muted-foreground text-sm">Session ended…</p>
				<MeetingEndedByEnpDialog
					open
					isGuestParticipant={isGuestParticipant}
					onConfirm={confirmEnpEndedAck}
				/>
			</main>
		)
	}

	// Invited principals/witnesses use the same Session lobby as the booking client.
	// Without a join token minted by that lobby, send them there (keeping ?guest=).
	const hasCachedGuestJoin = Boolean(payload?.token?.trim()) && Boolean(payload?.livekitUrl?.trim())
	if (isGuestInvite && !guestPrejoinReady && !hasCachedGuestJoin) {
		return (
			<main className="bg-muted/20 flex min-h-dvh items-center justify-center px-4 py-10">
				<p className="text-muted-foreground text-sm">Opening session lobby…</p>
			</main>
		)
	}

	if (!isGuestParticipant && aptQ.isLoading) {
		return <p className="text-muted-foreground text-sm">Loading meeting…</p>
	}
	if (!isGuestParticipant && (aptQ.isError || !apt)) {
		return (
			<div className="space-y-4">
				<p className="text-destructive text-sm">We could not load this appointment.</p>
				<Link href={appointmentsHomeHref} className={buttonVariants({ variant: "outline" })}>
					Back
				</Link>
			</div>
		)
	}
	if (sessionEndedByEnp || (isEnp && apt?.status === "ended")) {
		return (
			<EnpSessionEndedPanel
				sessionTitle={apt?.title ?? (isConsultation ? "Consultation" : "Notarization session")}
				appointmentsHref={appointmentsHomeHref}
				isConsultation={isConsultation}
			/>
		)
	}
	if (apt && isClientNoShowCancellation(apt)) {
		const viewerIsEnp =
			Boolean(isEnp) || Boolean(session?.user?.id && session.user.id === apt.enpId)
		return (
			<ClientNoShowEndedPanel
				sessionTitle={apt.title}
				clientName={apt.clientName}
				isEnp={viewerIsEnp}
				appointmentsHref={appointmentsHomeHref}
			/>
		)
	}
	if (apt && isEnpNoShowCancellation(apt)) {
		const viewerIsClient =
			Boolean(isClient) || Boolean(session?.user?.id && session.user.id === apt.clientId)
		return (
			<EnpNoShowEndedPanel
				sessionTitle={apt.title}
				enpName={apt.enpName}
				isClient={viewerIsClient}
				appointmentsHref={appointmentsHomeHref}
			/>
		)
	}
	if (
		!isGuestParticipant &&
		apt &&
		shouldRedirectUnavailablePrincipalSessionRoute(apt, currentUserId)
	) {
		return <p className="text-muted-foreground px-4 py-8 text-sm">Redirecting…</p>
	}
	if (!isGuestParticipant && apt && viewerIsHybridIenBookingClient(apt, currentUserId)) {
		return (
			<div className="space-y-4">
				<p className="text-muted-foreground text-sm">
					You chose to appear in person (IEN), so you do not join the video meeting.
				</p>
				<Link
					href={buildIenSignHref({ appointmentId: apt.id, role: "principal" }) as Route}
					className={buttonVariants()}
				>
					Open signing link
				</Link>
			</div>
		)
	}
	if (
		!isGuestParticipant &&
		apt &&
		isInPersonQuicksignAppointment(apt) &&
		apt.status !== "cancelled"
	) {
		return <p className="text-muted-foreground px-4 py-8 text-sm">Redirecting…</p>
	}
	if (!isGuestParticipant && apt && !canAccessMeetingLobby(apt)) {
		return (
			<MeetingLobbyUnavailablePanel
				reason={apt.status === "cancelled" ? "cancelled" : "inactive"}
				sessionTitle={apt.title}
				appointmentsHref={appointmentsHomeHref}
			/>
		)
	}
	const redirectingToLobby = shouldRedirectMeetingToLobby({
		isGuestInvite,
		isConsultation: meetingIsConsultation,
		canOpenMeeting: Boolean(apt && canAccessMeetingLobby(apt, { viewerUserId: session?.user?.id })),
		locationStatusReady,
		locationVerified,
		issueJoinLocationFailed,
		hasValidJoinPayload,
	})
	const waitingForLobbyLocation =
		!isGuestInvite &&
		!meetingIsConsultation &&
		Boolean(apt && canAccessMeetingLobby(apt, { viewerUserId: session?.user?.id })) &&
		!hasValidJoinPayload &&
		!locationStatusReady &&
		!locationVerified
	if (
		(!payload?.token || !payload.livekitUrl?.trim()) &&
		(issueJoin.isPending ||
			issueGuestJoin.isPending ||
			startSession.isPending ||
			waitingForLobbyLocation ||
			redirectingToLobby)
	) {
		return (
			<p className="text-muted-foreground px-4 py-8 text-sm">
				{isGuestInvite
					? "Joining meeting…"
					: redirectingToLobby
						? "Opening the session lobby…"
						: "Connecting…"}
			</p>
		)
	}
	if (error || !payload?.token || !payload.livekitUrl?.trim()) {
		const connectionError =
			error ??
			(isGuestInvite
				? "Could not join the meeting. Ask the notary for a new invite link."
				: "Missing join credentials. Open the session lobby first.")

		return (
			<div className="bg-muted/20 flex min-h-dvh items-center justify-center px-4 py-10">
				<div className="mx-auto max-w-md text-center">
					<div className="border-border/70 bg-muted/30 mx-auto grid aspect-video w-full max-w-sm place-items-center rounded-lg border">
						<div className="space-y-3">
							<div className="bg-background mx-auto grid size-12 place-items-center rounded-lg border shadow-sm">
								<HugeiconsIcon icon={Video01Icon} className="text-muted-foreground size-6" />
							</div>
							<p className="text-muted-foreground text-sm">
								Waiting for a stable meeting connection
							</p>
						</div>
					</div>
				</div>
				<AppointmentMeetingConnectionIssueDialog
					appointmentsHomeHref={appointmentsHomeHref}
					lobbyHref={isGuestInvite ? undefined : meetingLobbyHref}
					error={connectionError}
					onRetry={retryMeetingConnection}
				/>
			</div>
		)
	}

	const roleLabel =
		payload.participantRole === "enp"
			? "ENP"
			: payload.participantRole === "guest_signer"
				? "Guest"
				: "Principal"

	// NOTE: `meetingEndsAt` is a newer backend field; keep the UI tolerant during package rebuilds.
	// Consultations prefer the server end time; fall back to session start + booked duration.
	const meetingEndsAt =
		liveMeetingEndsAt ??
		(payload as JoinTokenPayload & { meetingEndsAt?: string | null }).meetingEndsAt ??
		consultationEndsAtFallback ??
		ienMeetingEndsAtFallback
	// Live pause only — never fall back to join payload (stale meetingPausedAt after resume
	// would keep the badge on "Paused" until a full refresh remints the token).
	const meetingPausedAt = resolveMeetingPausedAtForDisplay(liveMeetingPausedAt)
	const meetingTimerVariant = isConsultation ? "consultation" : "ren"
	const meetingWillRecord =
		Boolean(apt) &&
		shouldAutoStartRenRoomRecording({
			sessionMode: apt!.sessionMode,
			appointmentPurpose: apt!.appointmentPurpose,
			kind: apt!.kind,
			clientRecordingRequested: apt!.clientRecordingRequested,
			enpRecordingRequested: apt!.enpRecordingRequested,
		})
	const showRecordingsTab =
		!isConsultation &&
		meetingWillRecord &&
		canAccessRenSessionRecording({
			sessionMode: apt!.sessionMode,
			appointmentPurpose: apt!.appointmentPurpose,
			kind: apt!.kind,
			viewerRole: isEnp ? "enp" : isClient ? "client" : "guest",
			clientRecordingRequested: apt!.clientRecordingRequested,
			enpRecordingRequested: apt!.enpRecordingRequested,
		})
	const showRecordingStatusBanner = Boolean(payload.sessionRoomId) && meetingWillRecord
	// Mixed live+pre-signed: myPending can remain after a false "completed" — still show the pad.
	const showEnbSignAction = shouldPromptClientForPendingEnb({
		isConsultation,
		pendingForMe: myEnbPending.length,
		enbSigningStatus,
		hasPreSignedDocuments: hasPreSignedMeetingDocuments,
	})
	const clientEnbBanner = showEnbSignAction
		? clientPendingEnbBannerCopy({
				notarizationType: apt?.notarizationType ?? "acknowledgment",
				documentTitle: pendingEnbDocumentTitle,
			})
		: null
	const showEnpWaitingForClientEnbBanner = shouldShowEnpWaitingForClientEnb({
		isEnp,
		isConsultation,
		endSessionBlockedByEnb: enbSigningBlocked,
		waitingForSealedPdfPublish,
		enbSigningStatus,
		pendingCount: enbPendingCount,
		hasPreSignedDocuments: hasPreSignedMeetingDocuments,
	})
	const showEnbHandoffAction =
		isEnp &&
		!isConsultation &&
		hasPreSignedMeetingDocuments &&
		enbSigningStatus === "active" &&
		!enbSigningComplete &&
		(enbSigningData?.pendingCount ?? 0) > 0
	const showExtendIenSessionAction =
		isEnp &&
		!isConsultation &&
		apt?.sessionMode === "in_person" &&
		(apt.status === "confirmed" || apt.status === "in_session")
	const showExtendSessionAction =
		isEnp &&
		!isConsultation &&
		isMeetingTimeBilling &&
		extendOfferOpen &&
		!paymentStatus?.extensionPaymentPending
	const showEnpFaultExtension = showExtendSessionAction
	const showSwitchPendingExtensionToEnpFault =
		isEnp &&
		!isConsultation &&
		isMeetingTimeBilling &&
		paymentStatus?.extensionPaymentPending === true
	const switchToEnpCoversLabel = switchToEnpCoversExtensionActionLabel()
	const extensionControls = renExtensionControls({
		isClient,
		isEnp,
		canRequest: unfinishedChoiceQ.data?.canRequest === true,
		canDecide: unfinishedChoiceQ.data?.canDecide === true,
		choiceRequired: unfinishedChoiceRequired,
	})
	const hideUnfinishedTimerChoice = shouldHideUnfinishedTimerChoice({
		choiceRequired: unfinishedChoiceRequired,
		requestStatus: unfinishedRequestStatus,
		forceHidden: hideUnfinishedChoice,
	})
	const clientPaysExtensionLabel = clientPaysExtensionActionLabel({
		shortLabel: extensionUnit.shortLabel,
		clientFeePhp: extensionUnit.feePhp,
	})
	const enpCoversExtensionLabel = enpCoversExtensionActionLabel(extensionUnit.shortLabel)
	const showRescheduleAction =
		!HIDE_SCHEDULE_TIMES &&
		isEnp &&
		!isConsultation &&
		Boolean(apt) &&
		canEnpRescheduleRenAppointment(apt!, {
			allDocumentsSigned: notarizedPdfEndSessionGate.allDocumentsSigned,
		})
	const showEndSessionAction = isEnp
	const endSessionDisabled =
		startSession.isPending ||
		paymentBlocked ||
		enbSigningBlocked ||
		notarizedPdfEndSessionGate.blocked
	const showNotarizedPdfEndSessionBanner =
		showEndSessionAction &&
		!isConsultation &&
		isRenSessionMode &&
		!paymentBlocked &&
		!enbSigningBlocked &&
		notarizedPdfEndSessionGate.blocked
	const endSessionTitle = paymentBlocked
		? "Client must complete QRPH payment before ending the session"
		: enbSigningBlocked
			? waitingForSealedPdfPublish
				? "Please wait until the notarized document finishes processing, then open View before ending the session"
				: showEnpWaitingForClientEnbBanner
					? enpWaitingForClientEnbMessage({
							notarizationType: apt?.notarizationType ?? "acknowledgment",
						})
					: enbSigningStatus === "active" || enbPendingCount > 0 || myEnbPending.length > 0
						? "All signers — including you — must finish document and notarial book signing"
						: ienLiveUsesDoconchainPrincipalSignature
							? "Wait for all document signatures (including your ENP seal) to finish before ending the session"
							: "Use Complete notarization to open notarial book signing before ending the session"
			: notarizedPdfEndSessionGate.blocked
				? notarizedPdfEndSessionGate.message
				: "End the meeting for everyone and register completed acts"
	const hasSigningActions = showEnbSignAction || showCompleteNotarization || showEnbHandoffAction
	const hasExtensionOrRescheduleActions =
		showExtendSessionAction ||
		showExtendIenSessionAction ||
		showEnpFaultExtension ||
		showSwitchPendingExtensionToEnpFault ||
		extensionControls.showRequest ||
		extensionControls.showApprove ||
		showRescheduleAction
	const hasDestructiveActions =
		showEndSessionAction ||
		showNoShowCancelButton ||
		showEnpNoShowCancelButton ||
		showRenInSessionCancelButton
	const leaveBlockedByPendingEnb =
		!isEnp &&
		shouldPromptClientLeaveForPendingEnb({
			isConsultation,
			pendingForMe: myEnbPending.length,
			enbSigningStatus,
			hasPreSignedDocuments: hasPreSignedMeetingDocuments,
		})
	const leaveMeetingTitle =
		!isGuestParticipant && paymentBlocked && (isClient || isEnp)
			? "Complete QRPH payment before leaving"
			: leaveBlockedByPendingEnb
				? "Sign the notarial book before leaving"
				: "Leave and clear join credentials"
	const showExtensionPendingStatus = isClient && unfinishedChoiceQ.data?.requestStatus === "pending"
	const showExtensionRejectedStatus =
		isClient &&
		unfinishedChoiceQ.data?.requestStatus === "rejected" &&
		unfinishedChoiceQ.data.canRequest

	const meetingActionsMenuItems = (
		<>
			{showEnbSignAction ? (
				<DropdownMenuItem
					onClick={() => {
						setEnbPromptDismissed(false)
						setEnbModalOpen(true)
					}}
				>
					{enbSignLabel}
					{myEnbPending.length > 1 ? ` (${myEnbPending.length})` : ""}
				</DropdownMenuItem>
			) : null}
			{showCompleteNotarization ? (
				<DropdownMenuItem
					disabled={completeNotarizationDisabled}
					onClick={() => void onCompleteNotarization()}
				>
					{startEnbSigning.isPending
						? "Starting…"
						: enbSigningStatus === "active"
							? `ENB signing (${enbSignedPrincipalCount}/${enbProgressTotal})`
							: documentSignedPrincipalCount > 0
								? `Complete notarization (${documentSignedPrincipalCount}/${enbProgressTotal} doc signed)`
								: "Complete notarization"}
				</DropdownMenuItem>
			) : null}
			{showEnbHandoffAction ? (
				<DropdownMenuItem onClick={() => setEnbHandoffOpen(true)}>
					QR / signing link
				</DropdownMenuItem>
			) : null}
			{hasSigningActions && (hasExtensionOrRescheduleActions || hasDestructiveActions) ? (
				<DropdownMenuSeparator />
			) : null}
			{showExtendIenSessionAction ? (
				<DropdownMenuItem
					disabled={extendIenSessionDuration.isPending}
					onClick={() => void onExtendIenThirtyMinutes()}
				>
					{extendIenSessionDuration.isPending ? "Extending…" : "Extend 30 min"}
				</DropdownMenuItem>
			) : null}
			{showExtendSessionAction ? (
				<DropdownMenuItem
					disabled={syncMeetingTimeBlock.isPending || enpFaultMutationPending}
					onClick={onExtendThirtyMinutes}
				>
					{syncMeetingTimeBlock.isPending ? "Extending…" : clientPaysExtensionLabel}
				</DropdownMenuItem>
			) : null}
			{showEnpFaultExtension ? (
				<DropdownMenuItem
					disabled={syncMeetingTimeBlock.isPending || enpFaultMutationPending}
					onClick={onEnpFaultExtension}
				>
					{grantEnpFaultExtension.isPending ? "Extending…" : enpCoversExtensionLabel}
				</DropdownMenuItem>
			) : null}
			{showSwitchPendingExtensionToEnpFault ? (
				<DropdownMenuItem
					disabled={enpFaultMutationPending}
					onClick={onSwitchPendingExtensionToEnpFault}
				>
					{switchPendingExtensionToEnpFault.isPending ? "Switching…" : switchToEnpCoversLabel}
				</DropdownMenuItem>
			) : null}
			{extensionControls.showRequest ? (
				<DropdownMenuItem
					disabled={createClientExtension.isPending}
					onClick={() => void requestClientExtension()}
				>
					{createClientExtension.isPending
						? "Requesting…"
						: `Request ${extensionUnit.shortLabel} (${
								(unfinishedChoiceQ.data?.clientFeePhp ?? 0) > 0
									? extensionUnit.feeLabel
									: "no client fee"
							})`}
				</DropdownMenuItem>
			) : null}
			{extensionControls.showApprove ? (
				<>
					<DropdownMenuItem
						disabled={approveUnfinishedExtension.isPending}
						onClick={() => void chooseUnfinishedExtend()}
					>
						Approve extension
					</DropdownMenuItem>
					<DropdownMenuItem
						disabled={rejectClientExtension.isPending}
						onClick={() => void rejectClientRequest()}
					>
						Reject extension
					</DropdownMenuItem>
				</>
			) : null}
			{showRescheduleAction ? (
				<DropdownMenuItem onClick={() => setRescheduleOpen(true)}>Reschedule</DropdownMenuItem>
			) : null}
			{hasExtensionOrRescheduleActions && hasDestructiveActions ? <DropdownMenuSeparator /> : null}
			{showEndSessionAction ? (
				<TooltipProvider delay={200}>
					<Tooltip>
						<TooltipTrigger render={<span className="block" />}>
							<DropdownMenuItem
								variant="destructive"
								disabled={endSessionDisabled}
								title={endSessionTitle}
								onClick={() => void onEndSessionForEnp()}
							>
								End session
							</DropdownMenuItem>
						</TooltipTrigger>
						<TooltipContent side="left" className="max-w-72">
							{endSessionDisabled ? endSessionTitle : "End the meeting for everyone"}
						</TooltipContent>
					</Tooltip>
				</TooltipProvider>
			) : null}
			{showNoShowCancelButton ? (
				<DropdownMenuItem
					variant="destructive"
					disabled={applyClientNoShow.isPending}
					onClick={() => setClientNoShowConfirmOpen(true)}
				>
					Cancel appointment
				</DropdownMenuItem>
			) : null}
			{showEnpNoShowCancelButton ? (
				<DropdownMenuItem
					variant="destructive"
					disabled={applyEnpNoShow.isPending}
					onClick={() => setEnpNoShowConfirmOpen(true)}
				>
					Cancel appointment
				</DropdownMenuItem>
			) : null}
			{showRenInSessionCancelButton ? (
				<DropdownMenuItem
					variant="destructive"
					disabled={cancelAppointment.isPending}
					onClick={() => setRenInSessionCancelOpen(true)}
				>
					Cancel session
				</DropdownMenuItem>
			) : null}
			{hasSigningActions || hasExtensionOrRescheduleActions || hasDestructiveActions ? (
				<DropdownMenuSeparator />
			) : null}
			<DropdownMenuItem title={leaveMeetingTitle} onClick={onLeave}>
				Leave meeting
			</DropdownMenuItem>
		</>
	)

	const sessionNotices = (
		<>
			{isEnp && paymentStatus?.required && paymentStatus.totalFeePhp > 0 ? (
				<div className="shrink-0">
					<MeetingPaymentStatusStrip paymentStatus={paymentStatus} role="enp" />
				</div>
			) : null}

			{extensionControls.showApprove ? (
				<div className="flex shrink-0 flex-col gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs leading-snug text-amber-950 sm:flex-row sm:items-center sm:justify-between sm:py-2.5 sm:leading-relaxed dark:text-amber-100">
					<div className="min-w-0">
						<p className="font-medium">Client requested more time</p>
						<p className="mt-0.5 opacity-90">
							They asked for {extensionUnit.shortLabel}. No time has been added yet
							{(unfinishedChoiceQ.data?.clientFeePhp ?? extensionUnit.feePhp) > 0
								? ` — client pays ${extensionUnit.feeLabel} if approved`
								: ""}
							.
						</p>
					</div>
					<div className="flex shrink-0 items-center gap-2">
						<Button
							type="button"
							size="sm"
							variant="outline"
							className="h-8"
							disabled={rejectClientExtension.isPending || approveUnfinishedExtension.isPending}
							onClick={() => void rejectClientRequest()}
						>
							{rejectClientExtension.isPending ? "Rejecting…" : "Reject"}
						</Button>
						<Button
							type="button"
							size="sm"
							className="h-8"
							disabled={approveUnfinishedExtension.isPending || rejectClientExtension.isPending}
							onClick={() => void chooseUnfinishedExtend()}
						>
							{approveUnfinishedExtension.isPending ? "Approving…" : "Approve"}
						</Button>
					</div>
				</div>
			) : null}

			{showNotarizedPdfEndSessionBanner ? (
				<div className="shrink-0 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs leading-snug text-amber-950 sm:py-2 sm:leading-relaxed dark:text-amber-100">
					<span className="font-medium">End session can&apos;t be clicked yet.</span> Wait until
					each notarized document has finished fetching and View is available in Documents
					{notarizedPdfEndSessionGate.awaitingCount > 1
						? ` (${notarizedPdfEndSessionGate.awaitingCount} still preparing)`
						: ""}
					.
				</div>
			) : null}

			{showEnpWaitingForClientEnbBanner ? (
				<div className="shrink-0 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs leading-snug text-amber-950 sm:py-2 sm:leading-relaxed dark:text-amber-100">
					<span className="font-medium">
						{enpWaitingForClientEnbMessage({
							notarizationType: apt?.notarizationType ?? "acknowledgment",
						})}
					</span>{" "}
					Ask the client to use{" "}
					<span className="font-medium">
						{enbSignActionLabel(apt?.notarizationType ?? "acknowledgment")}
					</span>{" "}
					in their meeting header. End session stays unavailable until that signature is done.
				</div>
			) : null}

			{clientEnbBanner ? (
				<div className="flex shrink-0 flex-col gap-2 rounded-md border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs leading-snug text-sky-950 sm:flex-row sm:items-center sm:justify-between sm:py-2.5 sm:leading-relaxed dark:text-sky-100">
					<div className="min-w-0">
						<p className="font-medium">{clientEnbBanner.title}</p>
						<p className="mt-0.5 opacity-90">{clientEnbBanner.body}</p>
					</div>
					<Button
						type="button"
						size="sm"
						className="h-8 shrink-0"
						onClick={() => {
							setEnbPromptDismissed(false)
							setEnbModalOpen(true)
						}}
					>
						{clientEnbBanner.actionLabel}
					</Button>
				</div>
			) : null}

			{isEnp && isQueuedAdmission ? (
				<div className="shrink-0 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs leading-snug text-emerald-950 sm:py-2 sm:leading-relaxed dark:text-emerald-100">
					<span className="font-medium">Queued signer admission is on.</span>{" "}
					{QUEUED_ENP_ADMISSION_BANNER}
				</div>
			) : null}

			{isEnp && clientNoShowEligible && !isQueuedAdmission ? (
				<div className="shrink-0 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs leading-snug text-amber-950 sm:py-2 sm:leading-relaxed dark:text-amber-100">
					<span className="font-medium">Waiting for the client.</span>{" "}
					{keepWaitingAfterNoShow ? (
						<>
							Use <span className="font-medium">Cancel appointment</span> when you are ready to
							cancel as a no-show. Any held online payment stays with you.
						</>
					) : (
						<>
							After {clientNoShowGraceMinutes} minute
							{clientNoShowGraceMinutes === 1 ? "" : "s"}, you can choose to keep waiting or cancel
							immediately as a no-show.
						</>
					)}
				</div>
			) : null}

			{isClient && !enpHasJoinedRoom ? (
				<div className="shrink-0 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs leading-snug text-amber-950 sm:py-2 sm:leading-relaxed dark:text-amber-100">
					<span className="font-medium">Waiting for the notary.</span>{" "}
					{keepWaitingAfterEnpNoShow ? (
						<>
							Use <span className="font-medium">Cancel appointment</span> when you are ready to
							cancel as a notary no-show. Any held online payment is not returned.
						</>
					) : (
						<>
							After {enpNoShowGraceMinutes} minute
							{enpNoShowGraceMinutes === 1 ? "" : "s"}, you can choose to keep waiting or cancel as
							a notary no-show (full refund).
						</>
					)}
				</div>
			) : null}
		</>
	)

	const meetingNetworkNote = (
		<div className="border-border/60 bg-muted/40 text-muted-foreground shrink-0 rounded-md border px-2.5 py-1.5 text-xs leading-snug sm:px-3 sm:py-2 sm:leading-relaxed">
			<span className="text-foreground font-medium">Note:</span> A stable internet speed of at least{" "}
			<span className="text-foreground font-medium">2 Mbps</span> and{" "}
			<span className="text-foreground font-medium">HD (1280×720) video</span> is recommended for a
			smooth session and video recording.
		</div>
	)

	const meetingSidebarTabs = (
		<Tabs
			value={meetingSidebarTab}
			onValueChange={setMeetingSidebarTab}
			className="flex min-h-0 flex-1 flex-col gap-2"
		>
			<TabsList
				className={cn(
					"grid h-auto w-full shrink-0 gap-1 p-1",
					isCompactLayout && "hidden",
					isGuestParticipant
						? showRecordingsTab
							? "grid-cols-4"
							: "grid-cols-3"
						: isClient
							? showRecordingsTab
								? "grid-cols-5"
								: "grid-cols-4"
							: isEnp
								? showRecordingsTab
									? "grid-cols-5"
									: "grid-cols-4"
								: showRecordingsTab
									? "grid-cols-4"
									: "grid-cols-3"
				)}
			>
				<TabsTrigger value="participants" className="text-xs">
					Participants
				</TabsTrigger>
				<TabsTrigger value="chat" className="text-xs">
					Chat
				</TabsTrigger>
				<TabsTrigger value="docs" className="text-xs">
					<span className="inline-flex items-center gap-1">
						Docs
						{isEnp && paymentStatus?.required && paymentStatus.totalFeePhp > 0 ? (
							<span
								className={cn(
									"size-1.5 shrink-0 rounded-full",
									sessionFeesSatisfied ? "bg-emerald-500" : "bg-amber-500"
								)}
								title={
									sessionFeesSatisfied
										? apt?.bookingPaymentMethod === "cash"
											? "Client will pay cash in person"
											: apt?.bookingPaymentMethod === "billed"
												? "Billing arrangement — settled outside the platform"
												: apt?.bookingPaymentMethod === "waived"
													? "Pro bono / waived — quote fees locked"
													: "Client payment received"
										: "Awaiting client payment"
								}
								aria-hidden
							/>
						) : null}
					</span>
				</TabsTrigger>
				{showPaymentTab ? (
					<TabsTrigger value="payment" className="text-xs">
						Payment
					</TabsTrigger>
				) : null}
				{showRecordingsTab ? (
					<TabsTrigger value="recordings" className="text-xs">
						Recordings
					</TabsTrigger>
				) : null}
			</TabsList>
			<TabsContent
				value="participants"
				className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-1 pt-0.5 pb-2"
			>
				<div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain">
					{isCompactLayout ? (
						<CompactPeopleList enpUserId={apt?.enpId} selfDisplayName={payload.displayName} />
					) : (
						<SessionParticipantsPanel selfDisplayName={payload.displayName} />
					)}
				</div>
			</TabsContent>
			<TabsContent
				value="chat"
				keepMounted
				className={
					isCompactLayout
						? "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-1 pt-0.5 pb-2 [&>[data-slot=card]]:min-h-0"
						: "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-1 pt-0.5 pb-2"
				}
			>
				<SessionChatPanel
					sessionRoomId={payload.sessionRoomId}
					selfDisplayHint={payload.displayName}
					messages={(chatQ.data as SessionChatMessage[] | undefined) ?? []}
					isLoading={chatQ.isLoading}
					active={meetingSidebarTab === "chat" && (!isCompactLayout || compactPanelOpen)}
				/>
			</TabsContent>
			<TabsContent
				value="docs"
				keepMounted={isCompactLayout}
				className={
					isCompactLayout
						? "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-0 pt-0 pb-0"
						: "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-1.5 pt-0.5 pb-2 sm:px-3"
				}
			>
				<DynamicSessionDocumentsPanel
					appointmentId={appointmentId}
					isEnp={isEnp}
					isClient={isClient}
					isGuestParticipant={isGuestParticipant}
					paymentStatus={paymentStatus}
					documentSigning={gatedDocumentSigning}
					documentPlotting={documentPlotting}
					onOpenPaymentTab={showPaymentTab ? () => setMeetingSidebarTab("payment") : undefined}
					compact={isCompactLayout}
					compactHeaderActive={isCompactLayout && compactPanelOpen && meetingSidebarTab === "docs"}
				/>
			</TabsContent>
			{showPaymentTab ? (
				<TabsContent
					value="payment"
					className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-1 pt-0.5 pb-2"
				>
					<div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain">
						<DynamicMeetingPaymentPanel
							isConsultation={isConsultation}
							appointmentId={appointmentId}
							isClient={isClient}
							isEnp={isEnp}
						/>
					</div>
				</TabsContent>
			) : null}
			{showRecordingsTab ? (
				<TabsContent
					value="recordings"
					className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-1 pt-0.5 pb-2"
				>
					<div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain">
						<DynamicSessionRecordingsPanel
							recordings={recordings}
							live={serverRecordingActive ? { run: liveSessionRun } : null}
							getRecordingHref={fileObjectId =>
								`${env.NEXT_PUBLIC_API_BASE_URL.replace(
									/\/$/,
									""
								)}/v1/files/${encodeURIComponent(fileObjectId)}`
							}
							onDeleteRecording={isEnp ? handleDeleteRecording : undefined}
							isDeletingRecording={fileObjectId =>
								deleteRecording.isPending &&
								deleteRecording.variables?.fileObjectId === fileObjectId
							}
						/>
					</div>
				</TabsContent>
			) : null}
		</Tabs>
	)

	function openCompactPanel(tab: string, expanded = false) {
		setMeetingSidebarTab(tab)
		setCompactPanelExpanded(expanded)
		setCompactPanelOpen(true)
	}

	/** Bottom tab: open that panel (docked, or peek for More panels), or close it when it is showing. */
	function toggleCompactPanel(tab: string) {
		if (compactPanelOpen && meetingSidebarTab === tab) {
			setCompactPanelOpen(false)
			return
		}
		if (!compactPanelOpen) setCompactPanelExpanded(false)
		setMeetingSidebarTab(tab)
		setCompactPanelOpen(true)
	}

	const showSessionFeeStatus =
		isEnp && Boolean(paymentStatus?.required) && (paymentStatus?.totalFeePhp ?? 0) > 0
	const compactNotices: {
		key: string
		label: string
		tone: "amber" | "emerald" | "sky" | "muted"
	}[] = [
		...(showSessionFeeStatus
			? [
					{
						key: "payment",
						label: sessionFeesSatisfied ? "Client payment received" : "Awaiting client payment",
						tone: sessionFeesSatisfied ? ("emerald" as const) : ("amber" as const),
					},
				]
			: []),
		...(extensionControls.showApprove
			? [{ key: "extension", label: "Client requested more time", tone: "amber" as const }]
			: []),
		...(showNotarizedPdfEndSessionBanner
			? [{ key: "end-gate", label: "End session can't be clicked yet", tone: "amber" as const }]
			: []),
		...(showEnpWaitingForClientEnbBanner
			? [
					{
						key: "enb-wait",
						label: enpWaitingForClientEnbMessage({
							notarizationType: apt?.notarizationType ?? "acknowledgment",
						}),
						tone: "amber" as const,
					},
				]
			: []),
		...(clientEnbBanner
			? [{ key: "enb", label: clientEnbBanner.title, tone: "sky" as const }]
			: []),
		...(isEnp && isQueuedAdmission
			? [{ key: "queued", label: "Queued signer admission is on", tone: "emerald" as const }]
			: []),
		...(isEnp && clientNoShowEligible && !isQueuedAdmission
			? [{ key: "client-wait", label: "Waiting for the client", tone: "amber" as const }]
			: []),
		...(isClient && !enpHasJoinedRoom
			? [{ key: "enp-wait", label: "Waiting for the notary", tone: "amber" as const }]
			: []),
		...(showExtensionPendingStatus
			? [
					{
						key: "ext-pending",
						label: "Waiting for the notary. No time has been added.",
						tone: "muted" as const,
					},
				]
			: []),
		...(showExtensionRejectedStatus
			? [
					{
						key: "ext-rejected",
						label: "The notary rejected the extension. No time was added.",
						tone: "muted" as const,
					},
				]
			: []),
	]
	const compactNoticeToneClassName = {
		amber: "border-amber-500/40 bg-amber-500/10 text-amber-950 dark:text-amber-100",
		emerald: "border-emerald-500/40 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100",
		sky: "border-sky-500/40 bg-sky-500/10 text-sky-950 dark:text-sky-100",
		muted: "border-border/60 bg-muted/40 text-muted-foreground",
	} as const
	const compactPaymentReceivedDismissed = dismissedCompactNotices.has("payment-received")
	const visibleCompactNotices = compactNotices.filter(
		notice =>
			!(notice.key === "payment" && notice.tone === "emerald" && compactPaymentReceivedDismissed)
	)
	const firstCompactNotice = visibleCompactNotices[0]
	const firstCompactNoticeIsPaymentReceived =
		firstCompactNotice?.key === "payment" && firstCompactNotice.tone === "emerald"
	// Short landscape + Documents: skip a leading payment-received notice and show the next one.
	const skipLeadingPaymentReceivedInDocs =
		firstCompactNoticeIsPaymentReceived &&
		compactPanelOpen &&
		meetingSidebarTab === "docs"
	const nextCompactNoticeAfterPaymentReceived = skipLeadingPaymentReceivedInDocs
		? visibleCompactNotices[1]
		: undefined

	const compactHeader = (
		<div className="flex shrink-0 items-center gap-1.5">
			<Link
				href={appointmentsHomeHref}
				className={cn(
					buttonVariants({ variant: "ghost", size: "icon" }),
					"-ms-1 size-11 shrink-0 short-landscape:size-9"
				)}
				aria-label={isGuestParticipant ? "Return to dashboard" : "Return to appointments list"}
				title={isGuestParticipant ? "Return to dashboard" : "Return to appointments list"}
			>
				<HugeiconsIcon icon={ArrowLeft01Icon} className="size-5" />
			</Link>
			<div className="min-w-0 flex-1">
				<div className="flex min-w-0 items-center gap-1.5">
					<h1 className="truncate text-sm font-semibold">Live session</h1>
					<Badge variant="secondary" className="shrink-0">
						{roleLabel}
					</Badge>
					{isConsultation ? (
						<Badge variant="outline" className="shrink-0">
							Consultation
						</Badge>
					) : null}
				</div>
				<p className="text-muted-foreground truncate text-xs" title={payload?.displayName}>
					{apt?.title ?? "Live session"}
				</p>
			</div>
			{showRecordingStatusBanner && payload?.sessionRoomId ? (
				<div className="max-w-[40%] min-w-0 shrink overflow-hidden">
					<MeetingRecordingStatusBanner
						sessionRoomId={payload.sessionRoomId}
						recordingActive={serverRecordingActive}
						recordingStartedAt={recordingStartedAt}
						recordingFailed={recordingStartFailed}
					/>
				</div>
			) : null}
		</div>
	)

	const compactNoticeLine = firstCompactNotice ? (
		<>
			<div
				data-slot="meeting-compact-notice"
				className={cn(
					"flex min-h-11 w-full shrink-0 items-center gap-1 rounded-md border pr-1 pl-3 text-xs leading-snug short-landscape:min-h-8",
					compactNoticeToneClassName[firstCompactNotice.tone],
					skipLeadingPaymentReceivedInDocs && "short-landscape:hidden"
				)}
			>
				<button
					type="button"
					onClick={() =>
						firstCompactNoticeIsPaymentReceived
							? openCompactPanel("docs")
							: setCompactNoticesOpen(true)
					}
					aria-label={
						firstCompactNoticeIsPaymentReceived
							? `${firstCompactNotice.label}. View documents and payment.`
							: `Session notices (${visibleCompactNotices.length}). Tap to view.`
					}
					className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-none short-landscape:min-h-8"
				>
					<span className="min-w-0 flex-1 truncate font-medium">{firstCompactNotice.label}</span>
					{visibleCompactNotices.length > 1 ? (
						<span className="shrink-0 opacity-80">+{visibleCompactNotices.length - 1} more</span>
					) : null}
					<span className="shrink-0 underline underline-offset-2">View</span>
				</button>
				{firstCompactNoticeIsPaymentReceived ? (
					<CompactDismissButton
						label="Dismiss"
						onClick={() => setDismissedCompactNotices(prev => new Set(prev).add("payment-received"))}
					/>
				) : null}
			</div>
			{nextCompactNoticeAfterPaymentReceived ? (
				<div
					data-slot="meeting-compact-notice"
					className={cn(
						"hidden min-h-11 w-full shrink-0 items-center gap-1 rounded-md border pr-1 pl-3 text-xs leading-snug short-landscape:flex short-landscape:min-h-8",
						compactNoticeToneClassName[nextCompactNoticeAfterPaymentReceived.tone]
					)}
				>
					<button
						type="button"
						onClick={() => setCompactNoticesOpen(true)}
						aria-label={`Session notices (${visibleCompactNotices.length - 1}). Tap to view.`}
						className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-none short-landscape:min-h-8"
					>
						<span className="min-w-0 flex-1 truncate font-medium">
							{nextCompactNoticeAfterPaymentReceived.label}
						</span>
						{visibleCompactNotices.length > 2 ? (
							<span className="shrink-0 opacity-80">
								+{visibleCompactNotices.length - 2} more
							</span>
						) : null}
						<span className="shrink-0 underline underline-offset-2">View</span>
					</button>
				</div>
			) : null}
		</>
	) : null

	const compactControlsEnd = (
		<>
			{showEndSessionAction ? (
				<Button
					type="button"
					variant="destructive"
					className="h-11 shrink-0 rounded-full bg-red-600 px-5 text-white hover:bg-red-700 disabled:opacity-60 short-landscape:h-9"
					disabled={endSessionDisabled}
					aria-label="End session"
					title={endSessionDisabled ? endSessionTitle : "End the meeting for everyone"}
					onClick={() => void onEndSessionForEnp()}
				>
					End
				</Button>
			) : (
				<Button
					type="button"
					variant="destructive"
					className="h-11 shrink-0 rounded-full bg-red-600 px-5 text-white hover:bg-red-700 disabled:opacity-60 short-landscape:h-9"
					aria-label="Leave meeting"
					title={leaveMeetingTitle}
					onClick={onLeave}
				>
					Leave
				</Button>
			)}
		</>
	)

	// ---- Compact (below lg) tab bar, docked panel, action strip and action sheets.
	// Documents, Chat and People share one fixed height (no expand button). Payment and
	// Recordings keep the peek and expand behaviour.
	const compactPanelState: CompactPanelState = !compactPanelOpen
		? "closed"
		: isCompactDockedPanelTab(meetingSidebarTab)
			? "docked"
			: compactPanelExpanded
				? "expanded"
				: "peek"
	const compactDocsBadge = showSessionFeeStatus
		? ({ kind: "dot", tone: sessionFeesSatisfied ? "emerald" : "amber" } as const)
		: !isEnp && showPaymentTab
			? ({ kind: "dot", tone: "amber" } as const)
			: undefined
	const compactChatBadge =
		compactChatUnread > 0 ? ({ kind: "count", value: compactChatUnread } as const) : undefined
	const compactPeopleBadge =
		compactParticipantCount > 0
			? ({ kind: "count", value: compactParticipantCount, tone: "navy" } as const)
			: undefined
	const compactEnbProgressLabel = `${enbSignedPrincipalCount}/${enbProgressTotal}`
	/**
	 * The ENB tab is gone on compact (it lives in More > Signing, like desktop). The action strip
	 * stands in for it, but only while the ENB needs the ENP: in progress (including waiting for the
	 * client) or not started yet and ready to start. Hidden once complete, and before it can start.
	 */
	const compactEnbNeedsAction =
		isEnp &&
		!isConsultation &&
		!enbSigningComplete &&
		!waitingForSealedPdfPublish &&
		((enbSigningStatus === "active" && (enbPendingCount > 0 || myEnbPending.length > 0)) ||
			(enbSigningStatus === "not_started" &&
				showCompleteNotarization &&
				!completeNotarizationDisabled))
	const compactEnbStripDescription = showEnpWaitingForClientEnbBanner
		? enpWaitingForClientEnbMessage({
				notarizationType: apt?.notarizationType ?? "acknowledgment",
			})
		: enbSigningStatus === "active"
			? "Finish notarial book signing to end the session."
			: "Complete notarization to start notarial book signing."
	const completeNotarizationLabel = startEnbSigning.isPending
		? "Starting…"
		: enbSigningStatus === "active"
			? `ENB signing (${enbSignedPrincipalCount}/${enbProgressTotal})`
			: documentSignedPrincipalCount > 0
				? `Complete notarization (${documentSignedPrincipalCount}/${enbProgressTotal} doc signed)`
				: "Complete notarization"
	const openClientEnbSigning = () => {
		setEnbPromptDismissed(false)
		setEnbModalOpen(true)
	}
	/** Extend sheet has something to offer (same gating as the menu items). */
	const compactExtendAvailable =
		showExtendSessionAction ||
		showExtendIenSessionAction ||
		showEnpFaultExtension ||
		showRescheduleAction
	const compactExtendOffered =
		showExtendSessionAction || showExtendIenSessionAction || showEnpFaultExtension

	// Documents first (same rule as each card's Sign Document button), then the ENB.
	const compactDocumentSignTurn = isEnp ? undefined : documentSignTurns[0]
	const compactCanSign = Boolean(compactDocumentSignTurn) || showEnbSignAction

	const compactTabItems: CompactTabItem[] = [
		{
			key: "docs",
			label: "Docs",
			icon: File02Icon,
			badge: compactDocsBadge,
			active: compactPanelOpen && meetingSidebarTab === "docs",
			onSelect: () => toggleCompactPanel("docs"),
		},
		{
			key: "chat",
			label: "Chat",
			icon: Message01Icon,
			badge: compactChatBadge,
			active: compactPanelOpen && meetingSidebarTab === "chat",
			onSelect: () => toggleCompactPanel("chat"),
		},
		{
			key: "participants",
			label: "People",
			icon: UserGroupIcon,
			badge: compactPeopleBadge,
			active: compactPanelOpen && meetingSidebarTab === "participants",
			onSelect: () => toggleCompactPanel("participants"),
		},
		// Clients get a Sign tab. The ENP has no ENB tab: ENB signing is in More > Signing and, while
		// it needs action, in the action strip (same as desktop, where it lives in the overflow menu).
		...(isConsultation || isEnp
			? []
			: [
					{
						key: "sign",
						label: "Sign",
						icon: PenTool01Icon,
						badge: compactCanSign
							? ({
									kind: "count",
									value:
										documentSignTurns.length +
										(showEnbSignAction ? Math.max(1, myEnbPending.length) : 0),
									tone: "amber",
								} as const)
							: undefined,
						disabled: !compactCanSign,
						title: compactDocumentSignTurn
							? "Sign document"
							: showEnbSignAction
								? enbSignLabel
								: "Nothing to sign right now",
						onSelect: compactDocumentSignTurn
							? compactDocumentSignTurn.startSigning
							: openClientEnbSigning,
					} satisfies CompactTabItem,
				]),
		{
			key: "more",
			label: "More",
			icon: MoreHorizontalIcon,
			active: compactMoreOpen,
			title: "More options",
			onSelect: () => setCompactMoreOpen(true),
		},
	]

	// The bottom tab bar is the only switcher: the panel just names what it is showing.
	const compactPanelTitle =
		meetingSidebarTab === "payment"
			? "Payment"
			: meetingSidebarTab === "recordings"
				? "Recordings"
				: meetingSidebarTab === "chat"
					? "Chat"
					: meetingSidebarTab === "participants"
						? "People"
						: "Documents"
	const compactPanelIcon =
		meetingSidebarTab === "chat"
			? Message01Icon
			: meetingSidebarTab === "participants"
				? UserGroupIcon
				: meetingSidebarTab === "docs"
					? File02Icon
					: undefined
	const compactPanel = isCompactLayout ? (
		<CompactPanelFrame
			title={compactPanelTitle}
			icon={compactPanelIcon}
			state={compactPanelState}
			onToggleExpanded={() => setCompactPanelExpanded(value => !value)}
			onClose={() => setCompactPanelOpen(false)}
		>
			<DocumentSignTurnProvider registry={documentSignTurnRegistry}>
				{meetingSidebarTabs}
			</DocumentSignTurnProvider>
		</CompactPanelFrame>
	) : undefined

	const compactEnbStrip = compactDocumentSignTurn ? (
		<CompactActionStrip
			tone="navy"
			icon={PenTool01Icon}
			title="Your turn to sign"
			description={
				compactDocumentSignTurn.documentName
					? `${compactDocumentSignTurn.documentName}${documentSignTurns.length > 1 ? ` · ${documentSignTurns.length} documents` : ""}`
					: null
			}
			actionLabel="Sign now"
			actionTitle="Sign document"
			onAction={compactDocumentSignTurn.startSigning}
		/>
	) : !isEnp && showEnbSignAction ? (
		<CompactActionStrip
			tone="navy"
			icon={PenTool01Icon}
			title={clientEnbBanner?.title ?? enbSignLabel}
			description={
				pendingEnbDocumentTitle
					? `${pendingEnbDocumentTitle}${myEnbPending.length > 1 ? ` · ${myEnbPending.length} pending` : ""}`
					: null
			}
			actionLabel="Sign now"
			actionTitle={clientEnbBanner?.actionLabel ?? enbSignLabel}
			onAction={openClientEnbSigning}
		/>
	) : compactEnbNeedsAction ? (
		<CompactActionStrip
			tone="gold"
			icon={Book02Icon}
			title={`ENB ${compactEnbProgressLabel}`}
			description={compactEnbStripDescription}
			actionLabel="Open"
			actionTitle="Open notarial book (ENB) signing"
			onAction={() => setCompactEnbOpen(true)}
		/>
	) : null
	const compactActionStrip = (
		<CompactLowTimeStripOr
			enabled={isEnp && compactExtendOffered}
			meetingEndsAt={meetingEndsAt}
			meetingPausedAt={meetingPausedAt}
			onExtend={() => setCompactExtendOpen(true)}
			fallback={compactEnbStrip}
		/>
	)

	/** Run a sheet action after closing the sheet, so dialogs it opens get focus cleanly. */
	function fromCompactSheet(close: (open: boolean) => void, action: () => void) {
		close(false)
		action()
	}

	const compactExtendItems = (close: (open: boolean) => void) => (
		<>
			{showExtendIenSessionAction ? (
				<CompactSheetItem
					icon={Clock01Icon}
					label={extendIenSessionDuration.isPending ? "Extending…" : "Extend 30 min"}
					disabled={extendIenSessionDuration.isPending}
					onClick={() => fromCompactSheet(close, () => void onExtendIenThirtyMinutes())}
				/>
			) : null}
			{showExtendSessionAction ? (
				<CompactSheetItem
					icon={Clock01Icon}
					label={syncMeetingTimeBlock.isPending ? "Extending…" : clientPaysExtensionLabel}
					disabled={syncMeetingTimeBlock.isPending || grantEnpFaultExtension.isPending}
					onClick={() => fromCompactSheet(close, onExtendThirtyMinutes)}
				/>
			) : null}
			{showEnpFaultExtension ? (
				<CompactSheetItem
					icon={Clock01Icon}
					label={grantEnpFaultExtension.isPending ? "Extending…" : enpCoversExtensionLabel}
					disabled={syncMeetingTimeBlock.isPending || grantEnpFaultExtension.isPending}
					onClick={() => fromCompactSheet(close, onEnpFaultExtension)}
				/>
			) : null}
			{extensionControls.showRequest ? (
				<CompactSheetItem
					icon={Clock01Icon}
					label={
						createClientExtension.isPending
							? "Requesting…"
							: `Request ${extensionUnit.shortLabel} (${
									(unfinishedChoiceQ.data?.clientFeePhp ?? 0) > 0
										? extensionUnit.feeLabel
										: "no client fee"
								})`
					}
					disabled={createClientExtension.isPending}
					onClick={() => fromCompactSheet(close, () => void requestClientExtension())}
				/>
			) : null}
			{extensionControls.showApprove ? (
				<>
					<CompactSheetItem
						icon={CheckmarkCircle02Icon}
						label="Approve extension"
						disabled={approveUnfinishedExtension.isPending}
						onClick={() => fromCompactSheet(close, () => void chooseUnfinishedExtend())}
					/>
					<CompactSheetItem
						icon={Cancel01Icon}
						label="Reject extension"
						disabled={rejectClientExtension.isPending}
						onClick={() => fromCompactSheet(close, () => void rejectClientRequest())}
					/>
				</>
			) : null}
			{showRescheduleAction ? (
				<CompactSheetItem
					icon={Calendar03FreeIcons}
					label="Reschedule"
					onClick={() => fromCompactSheet(close, () => setRescheduleOpen(true))}
				/>
			) : null}
		</>
	)
	const compactHasSessionTimeItems =
		showExtendSessionAction ||
		showEnpFaultExtension ||
		extensionControls.showRequest ||
		extensionControls.showApprove ||
		showRescheduleAction
	const compactHasSigningItems =
		showEnbSignAction || showCompleteNotarization || showEnbHandoffAction
	const compactHasCancelItems =
		showNoShowCancelButton || showEnpNoShowCancelButton || showRenInSessionCancelButton

	const compactExtraSheets = (
		<>
			<CompactActionSheet
				open={compactMoreOpen}
				onOpenChange={setCompactMoreOpen}
				title="More options"
				hideTitle
			>
				{compactHasSessionTimeItems ? (
					<CompactSheetSection title="Session time">
						{compactExtendItems(setCompactMoreOpen)}
					</CompactSheetSection>
				) : null}
				{compactHasSigningItems ? (
					<CompactSheetSection title="Signing">
						{showEnbSignAction ? (
							<CompactSheetItem
								icon={PenTool01Icon}
								label={`${enbSignLabel}${myEnbPending.length > 1 ? ` (${myEnbPending.length})` : ""}`}
								onClick={() => fromCompactSheet(setCompactMoreOpen, openClientEnbSigning)}
							/>
						) : null}
						{showCompleteNotarization ? (
							<CompactSheetItem
								icon={Book02Icon}
								label={completeNotarizationLabel}
								disabled={completeNotarizationDisabled}
								onClick={() =>
									fromCompactSheet(setCompactMoreOpen, () => void onCompleteNotarization())
								}
							/>
						) : null}
						{showEnbHandoffAction ? (
							<CompactSheetItem
								icon={QrCodeIcon}
								label="QR / signing link"
								onClick={() => fromCompactSheet(setCompactMoreOpen, () => setEnbHandoffOpen(true))}
							/>
						) : null}
					</CompactSheetSection>
				) : null}
				<CompactSheetSection title="Session">
					{showPaymentTab ? (
						<CompactSheetItem
							icon={CreditCardIcon}
							label={isEnp ? "Payment" : "Payment & receipt"}
							onClick={() =>
								fromCompactSheet(setCompactMoreOpen, () => openCompactPanel("payment", true))
							}
						/>
					) : null}
					{showRecordingsTab ? (
						<CompactSheetItem
							icon={Video01Icon}
							label="Recordings"
							onClick={() =>
								fromCompactSheet(setCompactMoreOpen, () => openCompactPanel("recordings", true))
							}
						/>
					) : null}
					<CompactSheetItem
						icon={InformationCircleIcon}
						label="Meeting info"
						onClick={() => fromCompactSheet(setCompactMoreOpen, () => setCompactInfoOpen(true))}
					/>
					{compactNotices.length > 0 ? (
						<CompactSheetItem
							icon={AlertCircleFreeIcons}
							label={`Session notices (${compactNotices.length})`}
							onClick={() =>
								fromCompactSheet(setCompactMoreOpen, () => setCompactNoticesOpen(true))
							}
						/>
					) : null}
					{isEnp ? (
						<CompactSheetItem
							icon={Logout01Icon}
							label="Leave meeting"
							description="End stays on the red button"
							title={leaveMeetingTitle}
							onClick={() => fromCompactSheet(setCompactMoreOpen, onLeave)}
						/>
					) : null}
				</CompactSheetSection>
				{!isEnp || compactHasCancelItems ? (
					<CompactSheetSection title={isEnp ? "Danger zone" : "Leave"} tone="danger">
						{!isEnp ? (
							<CompactSheetItem
								icon={Logout01Icon}
								label="Leave meeting"
								description={leaveMeetingTitle}
								destructive
								title={leaveMeetingTitle}
								onClick={() => fromCompactSheet(setCompactMoreOpen, onLeave)}
							/>
						) : null}
						{showNoShowCancelButton ? (
							<CompactSheetItem
								icon={Cancel01Icon}
								label="Cancel appointment"
								destructive
								disabled={applyClientNoShow.isPending}
								onClick={() =>
									fromCompactSheet(setCompactMoreOpen, () => setClientNoShowConfirmOpen(true))
								}
							/>
						) : null}
						{showEnpNoShowCancelButton ? (
							<CompactSheetItem
								icon={Cancel01Icon}
								label="Cancel appointment"
								destructive
								disabled={applyEnpNoShow.isPending}
								onClick={() =>
									fromCompactSheet(setCompactMoreOpen, () => setEnpNoShowConfirmOpen(true))
								}
							/>
						) : null}
						{showRenInSessionCancelButton ? (
							<CompactSheetItem
								icon={Cancel01Icon}
								label="Cancel session"
								description="Asks you to confirm first"
								destructive
								disabled={cancelAppointment.isPending}
								onClick={() =>
									fromCompactSheet(setCompactMoreOpen, () => setRenInSessionCancelOpen(true))
								}
							/>
						) : null}
					</CompactSheetSection>
				) : null}
			</CompactActionSheet>
			<CompactActionSheet
				open={compactExtendOpen}
				onOpenChange={setCompactExtendOpen}
				title="Session time"
				description="Add time before the session ends, or reschedule. The call keeps running."
			>
				{compactExtendItems(setCompactExtendOpen)}
				{compactExtendAvailable ? null : (
					<p className="text-muted-foreground px-2 py-2 text-xs">
						No time options are available right now.
					</p>
				)}
				<Button
					type="button"
					variant="secondary"
					className="mt-2 h-11"
					onClick={() => setCompactExtendOpen(false)}
				>
					Not now
				</Button>
			</CompactActionSheet>
			{isEnp ? (
				<CompactActionSheet
					open={compactEnbOpen}
					onOpenChange={setCompactEnbOpen}
					title="Notarial book (ENB)"
					description={
						enbSigningComplete
							? "ENB signing is complete."
							: enbSigningStatus === "active"
								? `${compactEnbProgressLabel} principals signed.`
								: "ENB signing has not started yet."
					}
				>
					{showEnpWaitingForClientEnbBanner ? (
						<p className="mx-1 mb-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
							{enpWaitingForClientEnbMessage({
								notarizationType: apt?.notarizationType ?? "acknowledgment",
							})}
						</p>
					) : null}
					{showCompleteNotarization ? (
						<CompactSheetItem
							icon={Book02Icon}
							label={completeNotarizationLabel}
							disabled={completeNotarizationDisabled}
							bordered
							onClick={() =>
								fromCompactSheet(setCompactEnbOpen, () => void onCompleteNotarization())
							}
						/>
					) : null}
					{showEnbHandoffAction ? (
						<CompactSheetItem
							icon={QrCodeIcon}
							label="QR / signing link"
							onClick={() => fromCompactSheet(setCompactEnbOpen, () => setEnbHandoffOpen(true))}
						/>
					) : null}
					<CompactSheetItem
						icon={File02Icon}
						label="Open documents"
						onClick={() => fromCompactSheet(setCompactEnbOpen, () => openCompactPanel("docs"))}
					/>
				</CompactActionSheet>
			) : null}
		</>
	)

	const compactSheets = (
		<>
			{compactExtraSheets}
			<Sheet
				open={compactNoticesOpen}
				onOpenChange={setCompactNoticesOpen}
				disablePointerDismissal={false}
			>
				<SheetContent side="bottom" className={meetingCompactSheetClassName}>
					<SheetTitle className="text-sm">Session notices</SheetTitle>
					<div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-y-contain">
						{sessionNotices}
						{compactNotices
							.filter(notice => notice.key === "ext-pending" || notice.key === "ext-rejected")
							.map(notice => (
								<div
									key={notice.key}
									className={cn(
										"shrink-0 rounded-md border px-3 py-1.5 text-xs leading-snug",
										compactNoticeToneClassName[notice.tone]
									)}
								>
									{notice.label}
								</div>
							))}
					</div>
				</SheetContent>
			</Sheet>
			<Sheet
				open={compactInfoOpen}
				onOpenChange={setCompactInfoOpen}
				disablePointerDismissal={false}
			>
				<SheetContent
					side="bottom"
					className="gap-3 rounded-t-2xl px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
				>
					<SheetTitle className="text-sm">Meeting info</SheetTitle>
					<dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs">
						<dt className="text-muted-foreground">Session</dt>
						<dd className="min-w-0 truncate">{apt?.title ?? "Live session"}</dd>
						<dt className="text-muted-foreground">Your role</dt>
						<dd>{roleLabel}</dd>
						<dt className="text-muted-foreground">You</dt>
						<dd className="min-w-0 truncate">{payload?.displayName}</dd>
					</dl>
					{meetingNetworkNote}
				</SheetContent>
			</Sheet>
		</>
	)

	return (
		<SessionNotaryPresenceProvider value={sessionNotaryPresence}>
		<div className={isCompactLayout ? meetingCompactShellClassName : meetingLiveShellClassName}>
			<div
				className={
					isCompactLayout
						? "flex min-h-0 flex-1 flex-col gap-2 short-landscape:gap-1"
						: "flex min-h-0 flex-1 flex-col gap-2 sm:gap-4"
				}
			>
				{isCompactLayout ? (
					compactHeader
				) : (
					<div className="flex shrink-0 flex-col gap-2 border-b pt-0.5 pb-2 sm:gap-3 sm:pb-4 md:flex-row md:items-center md:justify-between">
						<div className="flex min-w-0 flex-wrap items-center gap-2.5 md:gap-3">
							<Link
								href={appointmentsHomeHref}
								className={cn(
									buttonVariants({ variant: "ghost", size: "sm" }),
									"-ms-2 inline-flex shrink-0"
								)}
								title={isGuestParticipant ? "Return to dashboard" : "Return to appointments list"}
							>
								{isGuestParticipant ? "← Dashboard" : "← Appointments"}
							</Link>
							<div className="min-w-0">
								<h1 className="truncate text-sm font-semibold">Live session</h1>
								<p className="text-muted-foreground truncate text-xs">
									{apt?.title ?? "Live session"}
								</p>
							</div>
							<Badge variant="secondary">{roleLabel}</Badge>
							{isConsultation ? <Badge variant="outline">Consultation</Badge> : null}
							{showRecordingStatusBanner ? (
								<MeetingRecordingStatusBanner
									sessionRoomId={payload.sessionRoomId!}
									recordingActive={serverRecordingActive}
									recordingStartedAt={recordingStartedAt}
									recordingFailed={recordingStartFailed}
								/>
							) : null}
							<span className="text-muted-foreground truncate text-xs" title={payload.displayName}>
								{payload.displayName}
							</span>
						</div>
						<div className="flex shrink-0 items-center justify-end gap-2">
							{showExtensionPendingStatus ? (
								<span className="text-muted-foreground max-w-[12rem] truncate text-xs sm:max-w-none">
									Waiting for the notary. No time has been added.
								</span>
							) : null}
							{extensionControls.showApprove ? (
								<span className="max-w-[12rem] truncate text-xs font-medium text-amber-800 sm:max-w-none dark:text-amber-200">
									Client requested more time.
								</span>
							) : null}
							{showExtensionRejectedStatus ? (
								<span className="text-muted-foreground max-w-[12rem] truncate text-xs sm:max-w-none">
									The notary rejected the extension. No time was added.
								</span>
							) : null}
							{showEnbSignAction ? (
								<Button
									type="button"
									size="sm"
									className="shrink-0"
									onClick={() => {
										setEnbPromptDismissed(false)
										setEnbModalOpen(true)
									}}
								>
									{clientEnbBanner?.actionLabel ?? enbSignLabel}
									{myEnbPending.length > 1 ? ` (${myEnbPending.length})` : ""}
								</Button>
							) : null}
							<DropdownMenu>
								<DropdownMenuTrigger
									render={<Button variant="outline" size="icon" aria-label="Meeting actions" />}
								>
									<HugeiconsIcon icon={MoreHorizontalIcon} className="size-4" />
								</DropdownMenuTrigger>
								<DropdownMenuContent align="end" className="w-[min(18rem,calc(100vw-2rem))]">
									{meetingActionsMenuItems}
								</DropdownMenuContent>
							</DropdownMenu>
						</div>
					</div>
				)}

				{/* <p className="text-muted-foreground text-xs">
					Camera/mic/screen and in-room controls use the LiveKit bar (tooltips appear on hover).
					Session chat below is persisted on the server.
					{isEnp ? (
						<>
							{" "}
							As the notary, use <span className="text-foreground font-medium">
								Record meeting
							</span>{" "}
							above to capture the session — the video file saves to your device for your notarial
							record.
						</>
					) : null}
				</p> */}

				{isCompactLayout ? (
					compactNoticeLine
				) : (
					<>
						{sessionNotices}

						{meetingNetworkNote}
					</>
				)}

				<div
					className={
						isCompactLayout ? meetingCompactStageCardClassName : meetingLiveStageCardClassName
					}
				>
					<LiveKitRoomBoundary
						serverUrl={payload.livekitUrl}
						token={payload.token}
						connect={!tabTakeoverRequested}
						onConnected={startRecordingAfterConnect}
						onDisconnected={onDisconnected}
						onError={e => {
							clearJoinPayload(appointmentId)
							setPayload(null)
							preparedRef.current = false
							guestPreparedRef.current = false
							setError(getOrpcMutationErrorMessage(e, "Meeting connection error."))
						}}
						className="flex h-full min-h-0 min-w-0 flex-col [&_.lk-connection-state]:z-50"
					>
						<SigningScreenShareGate ref={signingScreenShareGateRef} appointmentId={appointmentId} />
						{isEnp ? (
							<ClientJoinPresenceWatcher
								enabled={!clientHasJoinedRoom && !uploaderRequesterOnly}
								clientUserId={apt?.clientId}
								onClientJoined={() => setClientHasJoinedRoom(true)}
							/>
						) : null}
						{isClient ? (
							<EnpJoinPresenceWatcher
								enabled={!enpHasJoinedRoom}
								enpUserId={apt?.enpId}
								onEnpJoined={() => setEnpHasJoinedRoom(true)}
							/>
						) : null}
						{!isEnp ? (
							<NotaryPresenceRefetch meetingId={appointmentId} enpUserId={apt?.enpId} />
						) : null}
						<div
							className={
								isCompactLayout
									? "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
									: meetingVideoSidebarGridClassName
							}
						>
							<div
								data-lk-theme="default"
								className={
									isCompactLayout ? meetingCompactVideoColumnClassName : meetingVideoColumnClassName
								}
							>
								{isCompactLayout ? null : (
									<div className="pointer-events-none absolute inset-x-3 top-2 z-[1] flex gap-2 text-[0.625rem] text-white/70">
										<span title="Camera and screen share in a single grid">Conference view</span>
									</div>
								)}
								<div
									className={
										isCompactLayout
											? "pointer-events-none absolute inset-x-0 top-12 z-[5] flex justify-center px-3"
											: "pointer-events-none absolute inset-x-0 top-10 z-[2] flex justify-center px-3"
									}
								>
									<MeetingTimeWarningBanner
										meetingEndsAt={meetingEndsAt}
										meetingPausedAt={meetingPausedAt}
										variant={meetingTimerVariant}
									/>
								</div>
								<div
									className={
										isCompactLayout ? "absolute top-0 left-2 z-[5]" : "absolute top-2 right-3 z-[1]"
									}
								>
									<ConditionalCompactTimerButton
										enabled={isCompactLayout}
										disabled={!(isEnp && compactExtendAvailable)}
										onClick={() => setCompactExtendOpen(true)}
									>
										<MeetingRenCountdown
											meetingEndsAt={meetingEndsAt}
											meetingPausedAt={meetingPausedAt}
											variant={meetingTimerVariant}
											onBlockExpired={
												isEnp && isMeetingTimeBilling
													? () => {
															const endsAt = liveMeetingEndsAt ?? payload.meetingEndsAt
															if (!endsAt || promptedEndsAtRef.current === endsAt) return
															promptedEndsAtRef.current = endsAt
															setExtendPromptOpen(true)
														}
													: undefined
											}
										/>
									</ConditionalCompactTimerButton>
								</div>
								{payload.sessionRoomId ? (
									<MeetingPausedOverlay
										sessionRoomId={payload.sessionRoomId}
										hiddenForEnp={isEnp}
									/>
								) : null}
								<MeetingVideoStage
									requireCamera={
										!(
											env.NODE_ENV === "development" &&
											env.NEXT_PUBLIC_SESSION_DEV_RELAX_CAMERA === "true"
										) &&
										apt !== undefined &&
										apt.kind !== "commission_hearing" &&
										apt.sessionMode !== "in_person"
									}
									requireScreenShare={requireMeetingScreenShare}
									layout={isCompactLayout ? "compact" : "default"}
									enpUserId={apt?.enpId}
									compactControlsEnd={isCompactLayout ? compactControlsEnd : undefined}
									reserveOverlayTop={!isCompactLayout}
									compactPanel={compactPanel}
									compactPanelState={compactPanelState}
									onCompactPanelClose={() => setCompactPanelOpen(false)}
									compactActionStrip={isCompactLayout ? compactActionStrip : undefined}
									onCompactParticipantCountChange={setCompactParticipantCount}
								/>
							</div>
							{isCompactLayout ? null : (
								<div className={meetingSidebarColumnClassName}>{meetingSidebarTabs}</div>
							)}
						</div>
					</LiveKitRoomBoundary>
				</div>
				{isCompactLayout ? (
					<CompactTabBar items={compactTabItems} joined={compactPanelOpen} />
				) : null}
			</div>
			{isCompactLayout ? (
				<>
					<LiveSessionViewportLock />
					{compactSheets}
				</>
			) : null}

			<DynamicPlotConfirmDialog
				open={plotDialogOpen}
				onOpenChange={open => {
					if (!open && !documentPlotting.isConfirmingPlot) {
						documentPlotting.setPlotConfirmDocumentId(null)
					}
				}}
				documentName={documentPlotting.plotConfirmDocumentName}
				isConfirming={documentPlotting.isConfirmingPlot}
				onConfirm={() => void documentPlotting.handleConfirmPlotDone()}
				onDecline={() => void documentPlotting.handleDeclinePlotDone()}
			/>

			<DynamicNotarialAttestationDialog
				open={enpAttestationOpen}
				onOpenChange={open => {
					if (!open && !isSubmittingEnpAttestation) {
						setEnpAttestationOpen(false)
						setEnpAttestationAcknowledged(false)
					}
				}}
				role="enp"
				notarizationType={apt?.notarizationType ?? "acknowledgment"}
				attestationText={enpAttestationText}
				documentName={null}
				acknowledged={enpAttestationAcknowledged}
				onAcknowledgedChange={setEnpAttestationAcknowledged}
				isSubmitting={isSubmittingEnpAttestation}
				confirmLabel="Complete notarization"
				description="After at least one principal has signed the document, confirm the legal statement below to open notarial book signing. Party Blockchain signatures are recorded on the book automatically when you seal as ENP."
				onConfirm={() => void onConfirmEnpAttestation()}
			/>

			<DynamicNotarialAttestationDialog
				open={signAttestationOpen}
				onOpenChange={open => {
					if (!open && !isSubmittingSignAttestation) {
						setSignAttestationOpen(false)
						setPendingSignAttestation(null)
						pendingSignAttestationRef.current = null
						setSignAttestationAcknowledged(false)
					}
				}}
				role={pendingSignAttestation?.role ?? "principal"}
				notarizationType={apt?.notarizationType ?? "acknowledgment"}
				attestationText={signAttestationText}
				documentName={signAttestationDocumentName}
				acknowledged={signAttestationAcknowledged}
				onAcknowledgedChange={setSignAttestationAcknowledged}
				isSubmitting={isSubmittingSignAttestation}
				confirmLabel="Continue to sign"
				onConfirm={() => void onConfirmSignAttestation()}
			/>

			{hasPreSignedMeetingDocuments ? (
				<Dialog open={enbHandoffOpen} onOpenChange={setEnbHandoffOpen}>
					<DialogContent className="sm:max-w-xl">
						<DialogHeader className="pr-8">
							<DialogTitle>Principal acknowledgement signing</DialogTitle>
							<DialogDescription>
								Share this with principals for pre-signed documents — no need to open email.
							</DialogDescription>
						</DialogHeader>
						<EnbPrincipalHandoffPanel signUrl={principalEnbUrl} principalLabel="the principal" />
					</DialogContent>
				</Dialog>
			) : null}

			{apt ? (
				<RenRescheduleDialog
					open={rescheduleOpen}
					onOpenChange={setRescheduleOpen}
					appointment={apt}
				/>
			) : null}

			{!isEnp ? (
				<LeavePendingEnbDialog
					open={leavePendingEnbOpen}
					onOpenChange={setLeavePendingEnbOpen}
					onSignEnb={() => {
						setLeavePendingEnbOpen(false)
						setEnbPromptDismissed(false)
						setEnbModalOpen(true)
					}}
				/>
			) : null}

			<DynamicEnbSigningModal
				open={enbModalOpen && enbModalPending.length > 0}
				onOpenChange={open => {
					setEnbModalOpen(open)
					if (!open && enbModalPending.length > 0) setEnbPromptDismissed(true)
				}}
				pending={enbModalPending}
				signingRequestId={signingEnbRequestId}
				attestationRequired={attestationRequired}
				notarizationType={apt?.notarizationType ?? "acknowledgment"}
				sessionMode={apt?.sessionMode ?? "remote"}
				useDoconchainPrincipalSignature={false}
				autoSignSavedSignature={Boolean(
					apt?.sessionMode === "in_person" &&
					enbModalPending[0]?.signerRole === "principal" &&
					enbModalPending[0]?.preSignedForSigner
				)}
				onSign={(requestId, acknowledgment, signatureImageData) =>
					void onSignEnbEntry(requestId, acknowledgment, signatureImageData)
				}
			/>

			{extensionControls.showTimerChoice && !hideUnfinishedTimerChoice ? (
				<AlertDialog
					open
					onOpenChange={open => {
						if (!open) setHideUnfinishedChoice(true)
					}}
				>
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle>Time is up</AlertDialogTitle>
							<AlertDialogDescription>
								{unfinishedChoiceQ.data?.clientFeePhp
									? `A document is still not notarized. Extend waits for the client to pay ₱${unfinishedChoiceQ.data.clientFeePhp} before the extra time starts. End session uses the same end action as usual.`
									: "A document is still not notarized. Extend adds the time now and does not charge the client. End session uses the same end action as usual."}
							</AlertDialogDescription>
						</AlertDialogHeader>
						<AlertDialogFooter>
							<Button
								type="button"
								variant="outline"
								disabled={approveUnfinishedExtension.isPending || rejectClientExtension.isPending}
								onClick={() => void rejectClientRequest()}
							>
								Reject
							</Button>
							<Button
								type="button"
								variant="outline"
								disabled={approveUnfinishedExtension.isPending}
								onClick={() => void onEndSessionForEnp()}
							>
								End session
							</Button>
							<AlertDialogAction
								disabled={approveUnfinishedExtension.isPending}
								onClick={event => {
									event.preventDefault()
									void chooseUnfinishedExtend()
								}}
							>
								{approveUnfinishedExtension.isPending ? "Extending…" : "Extend"}
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
			) : null}

			{showEnpFaultExtension || showSwitchPendingExtensionToEnpFault || enpFaultOpen ? (
				<AlertDialog
					open={enpFaultOpen}
					onOpenChange={open => {
						setEnpFaultOpen(open)
						if (!open && !enpFaultMutationPending) {
							setEnpFaultReason("")
							setEnpFaultMode("grant")
							enpFaultKeyRef.current = null
						}
					}}
				>
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle>
								{enpFaultMode === "switch"
									? "Switch unpaid Client-pays to ENP covers?"
									: `Extend ${extensionUnit.durationPhrase} (ENP covers fee)?`}
							</AlertDialogTitle>
							<AlertDialogDescription>
								{enpFaultMode === "switch"
									? "This cancels the unpaid Client-pays wait and adds the block now. The client is not charged. One Qredit is used. This cannot be undone."
									: "The client is not charged. One Qredit is used when the time is added. A reason is required."}
							</AlertDialogDescription>
						</AlertDialogHeader>
						<label className="grid gap-1.5 text-sm">
							<span className="font-medium">Reason</span>
							<textarea
								value={enpFaultReason}
								onChange={event => setEnpFaultReason(event.target.value)}
								maxLength={500}
								rows={3}
								className="border-input bg-background w-full rounded-md border px-3 py-2 text-sm"
								placeholder="Why the ENP is covering this block"
							/>
						</label>
						<AlertDialogFooter>
							<AlertDialogCancel disabled={enpFaultMutationPending}>Not now</AlertDialogCancel>
							<AlertDialogAction
								disabled={enpFaultMutationPending || enpFaultReason.trim().length === 0}
								onClick={event => {
									event.preventDefault()
									void confirmEnpFaultExtension()
								}}
							>
								{enpFaultMutationPending
									? enpFaultMode === "switch"
										? "Switching…"
										: "Extending…"
									: enpFaultMode === "switch"
										? "Switch to ENP covers"
										: "Add time"}
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
			) : null}

			{isEnp && isMeetingTimeBilling ? (
				<AlertDialog open={extendPromptOpen} onOpenChange={setExtendPromptOpen}>
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle>Add another {extensionUnit.durationPhrase}?</AlertDialogTitle>
							<AlertDialogDescription>
								{zeroQuoteRenExtension
									? `Another ${extensionUnit.durationPhrase} will be added now, and Qredits are charged for that block.`
									: `Request another ${extensionUnit.durationPhrase}. The clock starts only after the ${extensionUnit.feeLabel} is confirmed on the Payment tab.`}
							</AlertDialogDescription>
						</AlertDialogHeader>
						<div className="text-muted-foreground space-y-2 text-sm">
							{zeroQuoteRenExtension ? (
								<div>This quote is ₱0, so the extra time stays on your Qredit balance.</div>
							) : (
								<div>
									Ask the client to settle {extensionUnit.feeLabel} (cash or direct transfer) in the
									Payment tab. The extra {extensionUnit.durationPhrase} and Qredit charge apply when
									that payment is confirmed.
								</div>
							)}
						</div>
						<AlertDialogFooter>
							<AlertDialogCancel disabled={syncMeetingTimeBlock.isPending}>
								Not now
							</AlertDialogCancel>
							<AlertDialogAction
								disabled={syncMeetingTimeBlock.isPending}
								onClick={event => {
									event.preventDefault()
									void confirmMeetingTimeExtension()
								}}
							>
								{syncMeetingTimeBlock.isPending
									? "Requesting…"
									: zeroQuoteRenExtension
										? `Add ${extensionUnit.shortLabel}`
										: `Request ${extensionUnit.shortLabel}`}
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
			) : null}

			{isEnp ? (
				<AlertDialog
					open={Boolean(timeBlockNotice)}
					onOpenChange={open => {
						if (!open) setTimeBlockNotice(null)
					}}
				>
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle>Meeting time token</AlertDialogTitle>
							<AlertDialogDescription>
								{timeBlockNotice ??
									`The next ${extensionUnit.durationPhrase} will charge Qredits. Your meeting time has been extended.`}
							</AlertDialogDescription>
						</AlertDialogHeader>
						<AlertDialogFooter>
							<AlertDialogAction onClick={() => setTimeBlockNotice(null)}>
								Continue
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
			) : null}

			{isEnp ? (
				<AlertDialog open={endWithoutClientOpen} onOpenChange={setEndWithoutClientOpen}>
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle>End session without the client?</AlertDialogTitle>
							<AlertDialogDescription>
								{apt?.clientName ? (
									<>
										<strong>{apt.clientName}</strong> has not joined this meeting yet.
									</>
								) : (
									"The client has not joined this meeting yet."
								)}
							</AlertDialogDescription>
						</AlertDialogHeader>
						<div className="text-muted-foreground space-y-2 text-sm">
							<div>
								Ending now closes the session as completed. It does <strong>not</strong> apply the
								client no-show fee.
							</div>
							<div>
								To cancel as a no-show, wait for the grace prompt or use{" "}
								<span className="text-foreground font-medium">Cancel appointment</span> after
								choosing Keep waiting.
							</div>
						</div>
						<AlertDialogFooter>
							<AlertDialogCancel disabled={startSession.isPending}>Keep waiting</AlertDialogCancel>
							<AlertDialogAction
								variant="destructive"
								disabled={startSession.isPending}
								onClick={() => void confirmEndSessionForEnp()}
							>
								{startSession.isPending ? "Ending…" : "End session anyway"}
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
			) : null}

			{isEnp && !clientNoShowEnabled ? (
				<AlertDialog open={endHybridSessionOpen} onOpenChange={setEndHybridSessionOpen}>
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle>{HYBRID_END_SESSION_CONFIRM_COPY.title}</AlertDialogTitle>
							<AlertDialogDescription>
								{HYBRID_END_SESSION_CONFIRM_COPY.description}
							</AlertDialogDescription>
						</AlertDialogHeader>
						<div className="text-muted-foreground text-sm">
							{HYBRID_END_SESSION_CONFIRM_COPY.body}
						</div>
						<AlertDialogFooter>
							<AlertDialogCancel disabled={startSession.isPending}>
								{HYBRID_END_SESSION_CONFIRM_COPY.cancelLabel}
							</AlertDialogCancel>
							<AlertDialogAction
								variant="destructive"
								disabled={startSession.isPending}
								onClick={() => void confirmEndSessionForEnp()}
							>
								{startSession.isPending ? "Ending…" : HYBRID_END_SESSION_CONFIRM_COPY.confirmLabel}
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
			) : null}

			{isEnp ? (
				<AlertDialog open={endStandardSessionOpen} onOpenChange={setEndStandardSessionOpen}>
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle>{STANDARD_END_SESSION_CONFIRM_COPY.title}</AlertDialogTitle>
							<AlertDialogDescription>
								{STANDARD_END_SESSION_CONFIRM_COPY.description}
							</AlertDialogDescription>
						</AlertDialogHeader>
						<AlertDialogFooter>
							<AlertDialogCancel disabled={startSession.isPending}>
								{STANDARD_END_SESSION_CONFIRM_COPY.cancelLabel}
							</AlertDialogCancel>
							<AlertDialogAction
								variant="destructive"
								disabled={startSession.isPending}
								onClick={() => void confirmEndSessionForEnp()}
							>
								{startSession.isPending
									? "Ending…"
									: STANDARD_END_SESSION_CONFIRM_COPY.confirmLabel}
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
			) : null}

			{isEnp && clientNoShowEnabled ? (
				<AlertDialog
					open={clientNoShowPromptOpen}
					onOpenChange={open => {
						if (open) {
							setClientNoShowPromptOpen(true)
							return
						}
						setClientNoShowPromptOpen(false)
						if (
							!noShowCancelStartedRef.current &&
							!applyClientNoShow.isPending &&
							!keepWaitingAfterNoShow &&
							clientNoShowEligible
						) {
							onKeepWaitingForClient()
						}
					}}
				>
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle>Client still has not joined</AlertDialogTitle>
							<AlertDialogDescription>
								{apt?.clientName ? (
									<>
										<strong>{apt.clientName}</strong> did not join within the{" "}
										{clientNoShowGraceMinutes}-minute grace period.
									</>
								) : (
									<>
										The client did not join within the {clientNoShowGraceMinutes}-minute grace
										period.
									</>
								)}
							</AlertDialogDescription>
						</AlertDialogHeader>
						<div className="text-muted-foreground space-y-2 text-sm">
							<div>
								<strong>Keep waiting</strong> leaves the meeting open and shows a{" "}
								<span className="text-foreground font-medium">Cancel appointment</span> button so
								you can cancel as a no-show later.
							</div>
							<div>
								<strong>Cancel appointment immediately</strong> applies the no-show cancel now. No
								client cancellation fee is charged. Any held online payment stays with you.
							</div>
						</div>
						<AlertDialogFooter className={NO_SHOW_PROMPT_FOOTER_CLASS}>
							<AlertDialogCancel disabled={applyClientNoShow.isPending}>
								Keep waiting
							</AlertDialogCancel>
							<AlertDialogAction
								variant="destructive"
								className={NO_SHOW_CANCEL_ACTION_CLASS}
								disabled={applyClientNoShow.isPending}
								onClick={event => {
									event.preventDefault()
									void confirmClientNoShowCancel()
								}}
							>
								{applyClientNoShow.isPending ? "Cancelling…" : "Cancel appointment immediately"}
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
			) : null}

			{isEnp && clientNoShowEnabled ? (
				<AlertDialog open={clientNoShowConfirmOpen} onOpenChange={setClientNoShowConfirmOpen}>
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle>Cancel as client no-show?</AlertDialogTitle>
							<AlertDialogDescription>
								This cancels the appointment because the client never joined.
							</AlertDialogDescription>
						</AlertDialogHeader>
						<div className="text-muted-foreground text-sm">
							No client cancellation fee is charged. Any held online payment stays with you.
						</div>
						<AlertDialogFooter>
							<AlertDialogCancel disabled={applyClientNoShow.isPending}>
								Keep waiting
							</AlertDialogCancel>
							<AlertDialogAction
								variant="destructive"
								disabled={applyClientNoShow.isPending}
								onClick={event => {
									event.preventDefault()
									void confirmClientNoShowCancel()
								}}
							>
								{applyClientNoShow.isPending ? "Cancelling…" : "Cancel appointment"}
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
			) : null}

			{showRenInSessionCancelButton ? (
				<CancelAppointmentDialog
					open={renInSessionCancelOpen}
					onOpenChange={setRenInSessionCancelOpen}
					appointmentTitle={apt?.title}
					actor={isEnp ? "enp" : "client"}
					inSessionRen
					isPending={
						cancelAppointment.isPending || (isClient && renInSessionCancelPreviewQ.isLoading)
					}
					creditToTokenPhp={renInSessionCancelPreviewQ.data?.creditToTokenPhp ?? 0}
					creditToTokenTokens={renInSessionCancelPreviewQ.data?.creditToTokenTokens ?? 0}
					enpPaidBookingNotice={
						isEnp && typeof apt?.quoteTotalPhp === "number" && apt.quoteTotalPhp > 0
							? enpCancelPaidBookingNotice({
									amountPhp: apt.quoteTotalPhp,
									isConsultation: (apt.appointmentPurpose ?? "notarization") === "consultation",
								})
							: null
					}
					onReschedule={
						showRescheduleAction
							? () => {
									setRenInSessionCancelOpen(false)
									setRescheduleOpen(true)
								}
							: undefined
					}
					onConfirm={onConfirmRenInSessionCancel}
				/>
			) : null}

			{isClient ? (
				<AlertDialog
					open={enpNoShowPromptOpen}
					onOpenChange={open => {
						if (open) {
							setEnpNoShowPromptOpen(true)
							return
						}
						setEnpNoShowPromptOpen(false)
						if (
							!enpNoShowCancelStartedRef.current &&
							!applyEnpNoShow.isPending &&
							!keepWaitingAfterEnpNoShow &&
							!enpHasJoinedRoom &&
							apt?.status === "in_session"
						) {
							onKeepWaitingForEnp()
						}
					}}
				>
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle>Notary still has not joined</AlertDialogTitle>
							<AlertDialogDescription>
								{apt?.enpName ? (
									<>
										<strong>{apt.enpName}</strong> did not join within the {enpNoShowGraceMinutes}
										-minute grace period.
									</>
								) : (
									<>
										The notary did not join within the {enpNoShowGraceMinutes}-minute grace period.
									</>
								)}
							</AlertDialogDescription>
						</AlertDialogHeader>
						<div className="text-muted-foreground space-y-2 text-sm">
							<div>
								<strong>Keep waiting</strong> leaves the meeting open and shows a{" "}
								<span className="text-foreground font-medium">Cancel appointment</span> button so
								you can cancel as a notary no-show later.
							</div>
							<div>
								<strong>Cancel appointment immediately</strong> ends the booking now. The platform
								fee and Electronic Documentary Stamp Tax (EDST) are non-refundable. Any refund of
								the notarial act fee is between you and the ENP or lawyer. The platform does not
								decide or issue that refund. You may reschedule with this or another notary. After
								payment, a client reschedule costs 1 Qredit (PHP 50). Your ENP or lawyer is not
								charged.
							</div>
						</div>
						<AlertDialogFooter className={NO_SHOW_PROMPT_FOOTER_CLASS}>
							<AlertDialogCancel disabled={applyEnpNoShow.isPending}>
								Keep waiting
							</AlertDialogCancel>
							<AlertDialogAction
								variant="destructive"
								className={NO_SHOW_CANCEL_ACTION_CLASS}
								disabled={applyEnpNoShow.isPending}
								onClick={event => {
									event.preventDefault()
									void confirmEnpNoShowCancel()
								}}
							>
								{applyEnpNoShow.isPending ? "Cancelling…" : "Cancel appointment immediately"}
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
			) : null}

			{isClient ? (
				<AlertDialog open={enpNoShowConfirmOpen} onOpenChange={setEnpNoShowConfirmOpen}>
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle>Cancel as notary no-show?</AlertDialogTitle>
							<AlertDialogDescription>
								This cancels the appointment because the notary never joined.
							</AlertDialogDescription>
						</AlertDialogHeader>
						<div className="text-muted-foreground text-sm">
							Any held online payment is not returned. No client cancellation fee applies.
						</div>
						<AlertDialogFooter>
							<AlertDialogCancel disabled={applyEnpNoShow.isPending}>
								Keep waiting
							</AlertDialogCancel>
							<AlertDialogAction
								variant="destructive"
								disabled={applyEnpNoShow.isPending}
								onClick={event => {
									event.preventDefault()
									void confirmEnpNoShowCancel()
								}}
							>
								{applyEnpNoShow.isPending ? "Cancelling…" : "Cancel appointment"}
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
			) : null}
		</div>
	</SessionNotaryPresenceProvider>
	)
}

function MeetingLobbyUnavailablePanel({
	reason,
	sessionTitle,
	appointmentsHref,
}: {
	reason: "cancelled" | "inactive"
	sessionTitle?: string | null
	appointmentsHref: Route
}) {
	const cancelled = reason === "cancelled"
	const title = cancelled ? "Meeting unavailable" : "Meeting link not active"
	const description = cancelled
		? "This appointment was cancelled, so the video meeting is no longer available."
		: "This meeting link is not active for the current time window. Open it again from your appointments when the session is ready."

	return (
		<main className="bg-muted/20 relative isolate flex min-h-dvh items-center justify-center overflow-hidden px-4 py-12 sm:px-6">
			<section className="bg-card ring-border/70 w-full max-w-lg overflow-hidden rounded-3xl shadow-xl ring-1">
				<div className="px-6 py-10 text-center sm:px-10 sm:py-12">
					<div className="bg-muted/40 mx-auto mb-5 grid size-14 place-items-center rounded-2xl border">
						<HugeiconsIcon
							icon={cancelled ? AlertCircleFreeIcons : Calendar03FreeIcons}
							className="text-muted-foreground size-7"
						/>
					</div>
					<Badge
						variant="outline"
						className={
							cancelled
								? "border-destructive/30 bg-destructive/10 text-destructive"
								: "border-amber-500/30 bg-amber-500/10 text-amber-800"
						}
					>
						{cancelled ? "Cancelled" : "Outside time window"}
					</Badge>
					<h1 className="text-foreground mt-4 text-2xl font-semibold tracking-tight">{title}</h1>
					<p className="text-muted-foreground mx-auto mt-3 max-w-md text-sm leading-6">
						{sessionTitle ? (
							<>
								<span className="text-foreground font-medium">{sessionTitle}</span>
								{" — "}
							</>
						) : null}
						{description}
					</p>
				</div>

				<div className="space-y-5 border-t px-6 py-7 sm:px-10 sm:py-8">
					<div className="bg-muted/50 rounded-2xl border p-5 text-left">
						<h2 className="text-foreground text-sm font-semibold">What you can do</h2>
						<ul className="text-muted-foreground mt-3 space-y-3 text-sm leading-5">
							<li className="flex gap-3">
								<span className="bg-primary mt-2 size-1.5 shrink-0 rounded-full" />
								<span>
									{cancelled
										? "Return to appointments to review the booking or schedule a new session."
										: "Check the scheduled start time, then rejoin from Appointments when the session window opens."}
								</span>
							</li>
							<li className="flex gap-3">
								<span className="bg-primary mt-2 size-1.5 shrink-0 rounded-full" />
								<span>
									{cancelled
										? "If this looks wrong, contact your notary or support with the appointment title."
										: "If the notary already started the session, refresh this page or open Join from the appointment details."}
								</span>
							</li>
						</ul>
					</div>

					<div className="flex justify-center">
						<Link
							href={appointmentsHref}
							className={buttonVariants({ variant: "outline", size: "lg" })}
						>
							<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" strokeWidth={2} />
							Back to appointments
						</Link>
					</div>
				</div>
			</section>
		</main>
	)
}

function ClientNoShowEndedPanel({
	sessionTitle,
	clientName,
	isEnp,
	appointmentsHref,
}: {
	sessionTitle: string
	clientName: string
	isEnp: boolean
	appointmentsHref: Route
}) {
	return (
		<main className="bg-muted/20 relative isolate flex min-h-dvh items-center justify-center overflow-hidden px-4 py-12 sm:px-6">
			<section className="bg-card ring-border/70 w-full max-w-lg overflow-hidden rounded-3xl shadow-xl ring-1">
				<div className="px-6 py-10 text-center sm:px-10 sm:py-12">
					<Badge variant="outline" className="border-amber-500/30 bg-amber-500/10 text-amber-800">
						Client no-show
					</Badge>
					<h1 className="text-foreground mt-4 text-2xl font-semibold tracking-tight">
						Appointment cancelled
					</h1>
					<p className="text-muted-foreground mx-auto mt-3 max-w-md text-sm leading-6">
						<span className="text-foreground font-medium">{sessionTitle}</span> was cancelled
						because {isEnp ? clientName || "the client" : "you"} did not join within the grace
						period after the notary started the meeting.
					</p>
				</div>

				<div className="space-y-5 border-t px-6 py-7 sm:px-10 sm:py-8">
					<div className="bg-muted/50 rounded-2xl border p-5 text-left">
						<h2 className="text-foreground text-sm font-semibold">What this means</h2>
						<ul className="text-muted-foreground mt-3 space-y-3 text-sm leading-5">
							<li className="flex gap-3">
								<span className="bg-primary mt-2 size-1.5 shrink-0 rounded-full" />
								<span>
									No client no-show fee is charged. Any held online payment from this booking stays
									with the notary.
								</span>
							</li>
							{isEnp ? (
								<li className="flex gap-3">
									<span className="bg-primary mt-2 size-1.5 shrink-0 rounded-full" />
									<span>
										No-show cancel is confirmed by the notary after the grace period (Keep waiting
										or Cancel appointment), not applied automatically.
									</span>
								</li>
							) : null}
						</ul>
					</div>

					<div className="flex justify-center">
						<Link
							href={appointmentsHref}
							className={buttonVariants({ variant: "outline", size: "lg" })}
						>
							<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" strokeWidth={2} />
							Back to appointments
						</Link>
					</div>
				</div>
			</section>
		</main>
	)
}

function EnpNoShowEndedPanel({
	sessionTitle,
	enpName,
	isClient,
	appointmentsHref,
}: {
	sessionTitle: string
	enpName: string
	isClient: boolean
	appointmentsHref: Route
}) {
	return (
		<main className="bg-muted/20 relative isolate flex min-h-dvh items-center justify-center overflow-hidden px-4 py-12 sm:px-6">
			<section className="bg-card ring-border/70 w-full max-w-lg overflow-hidden rounded-3xl shadow-xl ring-1">
				<div className="px-6 py-10 text-center sm:px-10 sm:py-12">
					<Badge variant="outline" className="border-amber-500/30 bg-amber-500/10 text-amber-800">
						Notary no-show
					</Badge>
					<h1 className="text-foreground mt-4 text-2xl font-semibold tracking-tight">
						Appointment cancelled
					</h1>
					<p className="text-muted-foreground mx-auto mt-3 max-w-md text-sm leading-6">
						<span className="text-foreground font-medium">{sessionTitle}</span> was cancelled
						because {isClient ? enpName || "the notary" : "you"} did not join within the grace
						period after the session started.
					</p>
				</div>

				<div className="space-y-5 border-t px-6 py-7 sm:px-10 sm:py-8">
					<div className="bg-muted/50 rounded-2xl border p-5 text-left">
						<h2 className="text-foreground text-sm font-semibold">What this means</h2>
						<ul className="text-muted-foreground mt-3 space-y-3 text-sm leading-5">
							<li className="flex gap-3">
								<span className="bg-primary mt-2 size-1.5 shrink-0 rounded-full" />
								<span>
									The platform fee and EDST are non-refundable. Any refund of the notarial act fee
									is between the client and the ENP. No client cancellation fee applies.
								</span>
							</li>
							<li className="flex gap-3">
								<span className="bg-primary mt-2 size-1.5 shrink-0 rounded-full" />
								<span>
									The client may reschedule with this or another notary without a cancellation fee
									for this missed session.
								</span>
							</li>
							{isClient ? (
								<li className="flex gap-3">
									<span className="bg-primary mt-2 size-1.5 shrink-0 rounded-full" />
									<span>
										Notary no-show cancel is confirmed by you after the grace period (Keep waiting
										or Cancel appointment), not applied automatically.
									</span>
								</li>
							) : null}
						</ul>
					</div>

					<div className="flex justify-center">
						<Link
							href={appointmentsHref}
							className={buttonVariants({ variant: "outline", size: "lg" })}
						>
							<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" strokeWidth={2} />
							Back to appointments
						</Link>
					</div>
				</div>
			</section>
		</main>
	)
}

function EnpSessionEndedPanel({
	sessionTitle,
	appointmentsHref,
	isConsultation = false,
}: {
	sessionTitle: string
	appointmentsHref: Route
	isConsultation?: boolean
}) {
	const { nextSteps, showNotarialBookCta } = sessionEndedPanelContent(isConsultation)

	return (
		<main className="bg-muted/20 relative isolate flex min-h-dvh items-center justify-center overflow-hidden px-4 py-12 sm:px-6">
			<div
				aria-hidden="true"
				className="bg-primary/10 absolute top-[-10rem] left-1/2 -z-10 size-80 -translate-x-1/2 rounded-full blur-3xl"
			/>
			<div
				aria-hidden="true"
				className="absolute right-[-8rem] bottom-[-10rem] -z-10 size-72 rounded-full bg-emerald-500/10 blur-3xl"
			/>

			<section className="bg-card ring-border/70 w-full max-w-2xl overflow-hidden rounded-3xl shadow-xl ring-1">
				<div className="from-primary/10 via-background relative bg-linear-to-br to-emerald-500/10 px-6 py-10 text-center sm:px-10 sm:py-12">
					<div className="bg-background ring-primary/15 mx-auto mb-5 flex size-16 items-center justify-center rounded-2xl shadow-sm ring-1">
						<HugeiconsIcon
							icon={CheckmarkCircle02Icon}
							className="size-9 text-emerald-600 dark:text-emerald-400"
							strokeWidth={1.8}
						/>
					</div>
					<Badge
						variant="outline"
						className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
					>
						Session complete
					</Badge>
					<h1 className="text-foreground mt-4 text-2xl font-semibold tracking-tight sm:text-3xl">
						The meeting has ended
					</h1>
					<p className="text-muted-foreground mx-auto mt-3 max-w-lg text-sm leading-6 sm:text-base">
						<span className="text-foreground font-medium">{sessionTitle}</span> was closed
						successfully for everyone in the session.
					</p>
				</div>

				<div className="space-y-6 px-6 py-7 sm:px-10 sm:py-8">
					<div className="bg-muted/50 rounded-2xl border p-5">
						<h2 className="text-foreground text-sm font-semibold">What happens next</h2>
						<ul className="text-muted-foreground mt-3 space-y-3 text-sm leading-5">
							{nextSteps.map(step => (
								<li key={step} className="flex gap-3">
									<span className="bg-primary mt-2 size-1.5 shrink-0 rounded-full" />
									<span>{step}</span>
								</li>
							))}
						</ul>
					</div>

					<div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-center">
						<Link
							href={appointmentsHref}
							className={buttonVariants({ variant: "outline", size: "lg" })}
						>
							<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" strokeWidth={2} />
							Back to appointments
						</Link>
						{showNotarialBookCta ? (
							<Link href={"/registry" as Route} className={buttonVariants({ size: "lg" })}>
								Open notarial book
							</Link>
						) : null}
					</div>
				</div>
			</section>
		</main>
	)
}

const NO_SHOW_KEEP_WAITING_PREFIX = "qlegal-noshow-keep-waiting:"
const ENP_NO_SHOW_KEEP_WAITING_PREFIX = "qlegal-enp-noshow-keep-waiting:"

function noShowKeepWaitingKey(appointmentId: string): string {
	return `${NO_SHOW_KEEP_WAITING_PREFIX}${appointmentId}`
}

function enpNoShowKeepWaitingKey(appointmentId: string): string {
	return `${ENP_NO_SHOW_KEEP_WAITING_PREFIX}${appointmentId}`
}

function readNoShowKeepWaiting(appointmentId: string): boolean {
	try {
		return sessionStorage.getItem(noShowKeepWaitingKey(appointmentId)) === "1"
	} catch {
		return false
	}
}

function writeNoShowKeepWaiting(appointmentId: string): void {
	try {
		sessionStorage.setItem(noShowKeepWaitingKey(appointmentId), "1")
	} catch {
		/* ignore quota / private mode */
	}
}

function clearNoShowKeepWaiting(appointmentId: string): void {
	try {
		sessionStorage.removeItem(noShowKeepWaitingKey(appointmentId))
	} catch {
		/* ignore */
	}
}

function readEnpNoShowKeepWaiting(appointmentId: string): boolean {
	try {
		return sessionStorage.getItem(enpNoShowKeepWaitingKey(appointmentId)) === "1"
	} catch {
		return false
	}
}

function writeEnpNoShowKeepWaiting(appointmentId: string): void {
	try {
		sessionStorage.setItem(enpNoShowKeepWaitingKey(appointmentId), "1")
	} catch {
		/* ignore quota / private mode */
	}
}

function clearEnpNoShowKeepWaiting(appointmentId: string): void {
	try {
		sessionStorage.removeItem(enpNoShowKeepWaitingKey(appointmentId))
	} catch {
		/* ignore */
	}
}

/**
 * Compact layout: the session timer doubles as the Extend shortcut. Always wraps (even when
 * disabled) so the countdown never remounts when extend availability changes.
 */
function ConditionalCompactTimerButton({
	enabled,
	disabled,
	onClick,
	children,
}: {
	enabled: boolean
	disabled: boolean
	onClick: () => void
	children: React.ReactNode
}) {
	if (!enabled) return <>{children}</>
	return (
		<button
			type="button"
			disabled={disabled}
			onClick={onClick}
			aria-label={disabled ? "Session time" : "Session time. Tap to extend or reschedule."}
			className="flex min-h-11 items-center rounded-full focus-visible:ring-2 focus-visible:ring-white/80 focus-visible:outline-none disabled:cursor-default"
		>
			{children}
		</button>
	)
}
