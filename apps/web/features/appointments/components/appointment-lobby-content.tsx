"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Alert02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"

import {
	defaultSignerAppearance,
	type Appointment,
	type IenAttestationRole,
	type JoinTokenPayload,
	type ListMeetingDocumentSignersResult,
	type LobbyCheckResult,
	type UserProfile,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@/core/components/ui/tooltip"
import { useMobileKeyboardOpen } from "@/core/hooks/use-mobile-keyboard-open"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import { orpc, orpcClient } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	useAppointmentQuery,
	useAppointmentStatusMutation,
	useIssueJoinTokenMutation,
} from "@/features/appointments/api/appointments.hooks"
import {
	asAttestationTemplateList,
	asAttestationTemplateReadiness,
	useIenAttestationTemplateReadinessQuery,
	useIenAttestationTemplatesQuery,
	usePreviewAppointmentIenAttestationQuery,
	useRecordAppointmentIenAttestationMutation,
} from "@/features/appointments/api/ien-attestation.hooks"
import {
	useAppointmentAttachmentsQuery,
	useListMeetingDocumentSignersQuery,
} from "@/features/appointments/api/meeting.hooks"
import {
	useHybridSignerSetupQuery,
	useIssueGuestJoinTokenMutation,
} from "@/features/appointments/api/session-guest.hooks"
import { SignerQueueWaitingCard } from "@/features/appointments/components/meeting/signer-queue-waiting-card"
import { useMeetingCompactLayout } from "@/features/appointments/components/meeting/use-meeting-compact-layout"
import { attestationSignerCountFromSigners } from "@/features/appointments/lib/attestation-signer-count"
import { findAttestationTemplate } from "@/features/appointments/lib/attestation-template-readiness"
import { useAppointmentRequesterOnly } from "@/features/appointments/lib/use-appointment-requester-only"
import { REQUESTER_ONLY_CLIENT_INSTRUCTION } from "@/features/document-review/lib/uploader-requester-only"
import {
	buildGuestSignupPath,
} from "@/features/appointments/lib/guest-session-url"
import {
	renLobbyAttestationStorageKey,
	renSessionAttestationRequired,
	roleNeedsRenAttestation,
	writeRenLobbyAttestationAck,
} from "@/features/appointments/lib/ren-session-attestation"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { EnpCommissionBlockedDialog } from "@/features/dashboard/components/enp-commission-blocked-dialog"
import { isEnpCommissionBlocked } from "@/features/dashboard/lib/enp-commission-gate"
import { useSessionStartBlockedByEdst } from "@/features/edst/api/edst.hooks"
import { EDST_SESSION_START_BLOCKED_TITLE } from "@/features/edst/lib/edst-session-start-gate"
import { ProfileKycRequiredCard } from "@/features/kyc/components/profile-kyc-required-card"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"
import {
	useJoinSignerWaitingMutation,
	useSessionSignerQueueQuery,
} from "@/features/sessions/api/session-signer-queue.hooks"
import { LobbyCheckRow } from "@/features/sessions/components/lobby-check-row"
import { LobbyLocationBlocker } from "@/features/sessions/components/lobby-location-blocker"
import { LobbyMediaCheck } from "@/features/sessions/components/lobby-media-check"
import { AppointmentQreditEstimate } from "@/features/tokens/components/enp-session-qredit-estimate"

import {
	appointmentDetailPath,
	appointmentLobbyPath,
	usesAdminAppointmentShell,
} from "../lib/appointment-lobby-routes"
import { sessionModeDisplayLabel } from "../lib/labels"
import { guestJoinErrorMessage } from "../lib/guest-join-failure"
import { storeJoinPayload } from "../lib/livekit-join-storage"
import {
	buildIenSignHref,
	canAccessMeetingLobby,
	isClientNoShowCancellation,
	isInPersonQuicksignAppointment,
	MEETING_ENDED_BY_NOTARY_STORAGE_KEY,
	resolveIenSignPathFromLobby,
	shouldRedirectEndedPrincipalLobby,
	viewerIsHybridIenBookingClient,
} from "../lib/meeting-access"
import { AttestationTemplateReadinessCard } from "./attestation-templates/attestation-template-readiness-card"
import { DailyLivenessSessionGate } from "./daily-liveness-session-gate"
import { GuestMeetingPrejoinChecks } from "./guest-meeting-prejoin-checks"
import {
	RenSessionAttestationPanel,
	useRenLobbyAttestationState,
} from "./ren-session-attestation-panel"

const GUEST_LOBBY_POLL_MS = 20_000
const QUEUED_SCHEDULE_RETRY_MS = 15_000
/** Matches backend `APPOINTMENT_SESSION_LEAD_MINUTES` default. */
const SESSION_LEAD_MINUTES = 15

function formatLobbyDateTime(iso: string | null | undefined): string | null {
	if (!iso) return null
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return null
	return date.toLocaleString(undefined, { dateStyle: "full", timeStyle: "short" })
}

function isQueuedScheduleGateMessage(message: string): boolean {
	return /Available at |joining window ended|not your signing time|turn is not open|Wait for the notary to call you/i.test(
		message
	)
}

function turnOpensAtFromScheduled(scheduledAt: string | null | undefined): string | null {
	if (!scheduledAt) return null
	const date = new Date(scheduledAt)
	if (Number.isNaN(date.getTime())) return null
	return new Date(date.getTime() - SESSION_LEAD_MINUTES * 60_000).toISOString()
}

function GuestAwaitingSessionCard({
	scheduledAt,
	opensAt,
	meetingLive,
}: {
	scheduledAt?: string | null
	opensAt?: string | null
	/** Meeting is already running with other signers; only this signer's slot is closed. */
	meetingLive: boolean
}) {
	const scheduledLabel = formatLobbyDateTime(scheduledAt)
	const opensLabel = formatLobbyDateTime(opensAt)
	return (
		<Card className="mx-auto max-w-xl">
			<CardHeader>
				<CardTitle>
					{meetingLive ? "It's not your signing time yet" : "Your session has not started yet"}
				</CardTitle>
				<CardDescription>
					{meetingLive
						? "Other signers are signing this document first. Keep this page open. It refreshes automatically and the button activates at your scheduled time."
						: "Keep this page open. It refreshes automatically and the button activates once the notary starts the meeting."}
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4 text-sm">
				{scheduledLabel ? (
					<div className="bg-muted/40 rounded-lg border p-3">
						<p className="text-muted-foreground text-xs">Your scheduled signing time</p>
						<p className="text-foreground font-medium">{scheduledLabel}</p>
						{opensLabel && opensLabel !== scheduledLabel ? (
							<p className="text-muted-foreground mt-1 text-xs">
								{meetingLive
									? `You can join from ${opensLabel}.`
									: `The notary can open the meeting from ${opensLabel}.`}
							</p>
						) : null}
					</div>
				) : null}
				<Button type="button" disabled className="w-full">
					Join REN
				</Button>
			</CardContent>
		</Card>
	)
}

function useIsClient() {
	return React.useSyncExternalStore(
		() => () => {},
		() => true,
		() => false
	)
}

function LobbyReadinessStep({ label, done }: { label: string; done: boolean }) {
	return (
		<div
			className={cn(
				"flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 sm:w-auto",
				done ? "border-emerald-500/30 bg-emerald-500/5" : "bg-background/70"
			)}
		>
			<span
				className={cn(
					"size-2 shrink-0 rounded-full",
					done ? "bg-emerald-500" : "bg-muted-foreground/35"
				)}
				aria-hidden
			/>
			<span className="text-xs font-medium whitespace-nowrap">{label}</span>
		</div>
	)
}

/**
 * Compact lobby only: pins the existing Start/Enter button to the bottom of the screen with
 * its blocked reason spelled out above it (desktop shows that reason as a tooltip). A
 * spacer of the bar's measured height keeps the last card scrollable above it. It hides
 * while the on-screen keyboard is open, so it does not crowd a field the person is typing in
 * (the ENP's statement), and comes back unchanged afterwards. In a short landscape phone it
 * shrinks to one row: reason on the left, button on the right.
 */
function LobbyStickyEnterBar({
	reason,
	reasonId,
	children,
}: {
	reason: string | null
	reasonId: string
	children: React.ReactNode
}) {
	const barRef = React.useRef<HTMLDivElement>(null)
	const [barHeight, setBarHeight] = React.useState<number | null>(null)
	const keyboardOpen = useMobileKeyboardOpen(true)

	React.useLayoutEffect(() => {
		const bar = barRef.current
		if (!bar) return
		// While the keyboard is open the bar is `hidden`, so its height reads 0. Keep the last
		// measured height, so the spacer still clears the bar once it is shown again.
		const update = () => {
			if (bar.offsetHeight > 0) setBarHeight(bar.offsetHeight)
		}
		update()
		if (typeof ResizeObserver === "undefined") return
		const observer = new ResizeObserver(update)
		observer.observe(bar)
		return () => observer.disconnect()
	}, [])

	return (
		<>
			<div
				aria-hidden
				className={cn("h-36 shrink-0", keyboardOpen && "hidden")}
				style={barHeight === null ? undefined : { height: barHeight }}
			/>
			{/*
			  The bottom padding adds `env(safe-area-inset-bottom)`. That is 0 until the viewport meta
			  has `viewport-fit=cover` (`layout.tsx` is unchanged on purpose). Without it iOS already
			  keeps a fixed bottom bar above the home indicator, so nothing is clipped. The term only
			  starts to apply once `viewportFit: "cover"` is set.
			*/}
			<div
				ref={barRef}
				data-testid="lobby-sticky-enter-bar"
				className={cn(
					"bg-background/95 border-border fixed inset-x-0 bottom-0 z-40 border-t px-4 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))] shadow-[0_-4px_16px_rgb(16_24_40/0.06)] backdrop-blur-sm",
					"short-landscape:pt-2 short-landscape:pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]",
					keyboardOpen && "hidden"
				)}
			>
				<div className="mx-auto w-full max-w-5xl short-landscape:flex short-landscape:items-center short-landscape:gap-3">
					{reason ? (
						<p
							id={reasonId}
							className="text-foreground mb-2 text-[13px] leading-snug font-bold short-landscape:mb-0 short-landscape:min-w-0 short-landscape:flex-1 short-landscape:text-xs"
						>
							{reason}
						</p>
					) : null}
					{children}
				</div>
			</div>
		</>
	)
}

export function AppointmentLobbySkeleton() {
	return (
		<div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
			<header className="space-y-2">
				<Skeleton className="h-8 w-28 rounded-md" />
				<Skeleton className="h-6 w-40" />
				<Skeleton className="h-4 w-full max-w-2xl" />
				<Skeleton className="h-4 w-4/5 max-w-xl" />
			</header>

			<div className="grid auto-rows-min gap-4 md:grid-cols-2 lg:grid-cols-12">
				<Card className="h-full lg:col-span-4">
					<CardHeader>
						<Skeleton className="h-5 w-16" />
						<Skeleton className="h-4 w-36" />
					</CardHeader>
					<CardContent>
						<Skeleton className="h-5 w-48 max-w-full" />
					</CardContent>
				</Card>

				<Card className="h-full lg:col-span-8">
					<CardHeader>
						<Skeleton className="h-5 w-24" />
						<Skeleton className="h-4 w-44" />
					</CardHeader>
					<CardContent className="grid gap-3 sm:grid-cols-2">
						<Skeleton className="h-20 rounded-lg" />
						<Skeleton className="h-20 rounded-lg" />
					</CardContent>
				</Card>

				<Card className="h-full lg:col-span-6">
					<CardHeader>
						<Skeleton className="h-5 w-36" />
						<Skeleton className="h-4 w-64 max-w-full" />
					</CardHeader>
					<CardContent className="space-y-3">
						<Skeleton className="h-10 w-full rounded-lg" />
						<Skeleton className="h-9 w-36 rounded-md" />
					</CardContent>
				</Card>

				<Card className="h-full lg:col-span-6">
					<CardHeader>
						<Skeleton className="h-5 w-36" />
						<Skeleton className="h-4 w-64 max-w-full" />
					</CardHeader>
					<CardContent className="space-y-3">
						<Skeleton className="h-10 w-full rounded-lg" />
						<Skeleton className="h-9 w-36 rounded-md" />
					</CardContent>
				</Card>

				<Card className="bg-muted/20 lg:col-span-12">
					<CardHeader className="border-b">
						<Skeleton className="h-5 w-28" />
						<Skeleton className="h-4 w-80 max-w-full" />
					</CardHeader>
					<CardContent className="space-y-4 pt-4">
						<div className="grid gap-2 sm:grid-cols-3">
							<Skeleton className="h-11 rounded-lg" />
							<Skeleton className="h-11 rounded-lg" />
							<Skeleton className="h-11 rounded-lg" />
						</div>
						<Skeleton className="h-16 w-full rounded-lg" />
						<Skeleton className="h-11 w-48 rounded-md" />
					</CardContent>
				</Card>
			</div>
		</div>
	)
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap vs contract router
const api = orpc as any

export function AppointmentLobbyContent({
	appointmentId,
	guestInviteToken,
	adminShell = false,
	cameFromDetails = false,
}: {
	appointmentId: string
	guestInviteToken?: string | null
	adminShell?: boolean
	/** True when the person arrived from the appointment detail page. */
	cameFromDetails?: boolean
}) {
	const hasGuestToken = Boolean(guestInviteToken?.trim())
	const queryClient = useQueryClient()
	const router = useRouter()
	const { data: session, isPending: sessionPending } = authClient.useSession()
	/** Always load — tokenless Transactions invitees need viewerIsGuestInvitee. */
	const q = useAppointmentQuery(appointmentId)
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const kycVerified = isProfileKycVerified(profile?.identityStatus)
	/** Below `lg`: v3 mobile lobby (summary card, one checks card, sticky Start bar). */
	const compactLobby = useMeetingCompactLayout()
	const startSession = useAppointmentStatusMutation()
	const issueJoin = useIssueJoinTokenMutation()
	const issueGuestJoin = useIssueGuestJoinTokenMutation()
	const joinSignerWaiting = useJoinSignerWaitingMutation()
	const [queueWaiting, setQueueWaiting] = React.useState(false)
	const [geoOk, setGeoOk] = React.useState(false)
	const [identityOk, setIdentityOk] = React.useState(false)
	const [mediaOk, setMediaOk] = React.useState(false)
	const [guestPrejoinReady, setGuestPrejoinReady] = React.useState(false)
	const [meetErr, setMeetErr] = React.useState<string | null>(null)
	const [commissionGateOpen, setCommissionGateOpen] = React.useState(false)
	const [lobbyCheck, setLobbyCheck] = React.useState<LobbyCheckResult | null>(null)
	const [lobbyCheckPending, setLobbyCheckPending] = React.useState(hasGuestToken)
	const [lobbyCheckErr, setLobbyCheckErr] = React.useState<string | null>(null)
	const authRedirectedRef = React.useRef(false)
	const enterInFlightRef = React.useRef(false)
	const isClient = useIsClient()
	const recordAttestation = useRecordAppointmentIenAttestationMutation()
	const attachmentsQ = useAppointmentAttachmentsQuery(appointmentId)
	const ienLobbyAttachments = (attachmentsQ.data as { fileObjectId?: string }[] | undefined) ?? []
	const ienLobbyDocumentFileId =
		ienLobbyAttachments.find(a => a.fileObjectId?.trim())?.fileObjectId?.trim() ?? null

	const aptHint = q.data as Appointment | undefined
	const isLoggedInInvitee = !hasGuestToken && aptHint?.viewerIsGuestInvitee === true
	const isGuestInvite = hasGuestToken || isLoggedInInvitee
	const currentUserIdHint = session?.user?.id
	const isEnpHint = Boolean(
		!isGuestInvite && aptHint && currentUserIdHint && aptHint.enpId === currentUserIdHint
	)

	React.useEffect(() => {
		if (!isLoggedInInvitee) return
		setLobbyCheckPending(true)
	}, [isLoggedInInvitee])

	const edstBlocksStartRen = useSessionStartBlockedByEdst(
		"appointment",
		appointmentId,
		Boolean(
			isEnpHint &&
			aptHint &&
			(aptHint.status === "confirmed" || aptHint.status === "in_session") &&
			(aptHint.appointmentPurpose ?? "notarization") !== "consultation"
		)
	)
	const queueQ = useSessionSignerQueueQuery(
		appointmentId,
		!isEnpHint && (queueWaiting || isGuestInvite || aptHint?.signerAdmissionMode === "queued_1to1")
	)
	const enterMeetingRef = React.useRef<() => Promise<void>>(async () => undefined)

	React.useEffect(() => {
		if (!queueWaiting || isEnpHint) return
		return subscribeQlegalEvent("session:signer-queue-updated", payload => {
			if (payload.appointmentId !== appointmentId) return
			void queueQ.refetch()
		})
	}, [appointmentId, isEnpHint, queueQ, queueWaiting])

	React.useEffect(() => {
		if (!queueWaiting || isEnpHint || enterInFlightRef.current) return
		const status = queueQ.data?.entries.find(e => e.signerUserId === currentUserIdHint)?.status
		if (status === "connecting" || status === "in_notarization") {
			enterInFlightRef.current = true
			void enterMeetingRef.current().finally(() => {
				enterInFlightRef.current = false
			})
		}
	}, [queueQ.data, queueWaiting, currentUserIdHint, isEnpHint])

	React.useEffect(() => {
		if (!queueWaiting || isEnpHint) return
		return subscribeQlegalEvent("session:signer-notarization-ready", payload => {
			if (payload.appointmentId !== appointmentId) return
			if (currentUserIdHint && payload.signerUserId !== currentUserIdHint) return
			if (enterInFlightRef.current) return
			enterInFlightRef.current = true
			void enterMeetingRef.current().finally(() => {
				enterInFlightRef.current = false
			})
		})
	}, [appointmentId, currentUserIdHint, isEnpHint, queueWaiting])

	/** Retry join when the schedule window opens without requiring a full page refresh. */
	React.useEffect(() => {
		if (!queueWaiting || isEnpHint) return
		const id = window.setInterval(() => {
			if (enterInFlightRef.current) return
			enterInFlightRef.current = true
			void enterMeetingRef.current().finally(() => {
				enterInFlightRef.current = false
			})
		}, QUEUED_SCHEDULE_RETRY_MS)
		return () => window.clearInterval(id)
	}, [queueWaiting, isEnpHint])

	const lobbyAttestationRole: IenAttestationRole = React.useMemo(() => {
		if (isGuestInvite) {
			const intended = lobbyCheck?.kind === "ok" ? lobbyCheck.guestIntendedRole : null
			return intended === "principal" ? "principal" : "witness"
		}
		if (aptHint && currentUserIdHint && aptHint.enpId === currentUserIdHint) return "enp"
		return "principal"
	}, [aptHint, currentUserIdHint, isGuestInvite, lobbyCheck])

	const lobbyAttestationNeeded = Boolean(
		aptHint && renSessionAttestationRequired(aptHint)
	)
	const documentSigningMode = React.useMemo(() => {
		const rows = (attachmentsQ.data as { signingMode?: string }[] | undefined) ?? []
		if (rows.some(r => r.signingMode === "pre_signed")) return "pre_signed" as const
		return "live" as const
	}, [attachmentsQ.data])
	const lobbyMeetingSignersQ = useListMeetingDocumentSignersQuery(
		appointmentId,
		ienLobbyDocumentFileId || undefined,
		{ pollWhileSigning: false }
	)
	const lobbyMeetingSigners = lobbyMeetingSignersQ.data as
		| ListMeetingDocumentSignersResult
		| undefined
	const lobbyAttestationSignerCount = attestationSignerCountFromSigners(
		lobbyMeetingSigners?.signers
	)
	const { acknowledged: attestationAcknowledged, onAcknowledgedChange: onAttestationChange } =
		useRenLobbyAttestationState(appointmentId, lobbyAttestationRole, lobbyAttestationNeeded)
	const attestationPreviewQ = usePreviewAppointmentIenAttestationQuery(
		appointmentId,
		ienLobbyDocumentFileId,
		lobbyAttestationRole,
		{
			enabled: lobbyAttestationNeeded && !lobbyMeetingSignersQ.isPending,
			signingMode: documentSigningMode,
			signerCount: lobbyAttestationSignerCount,
		}
	)
	const attestationPreviewText = (attestationPreviewQ.data as { content?: string } | undefined)
		?.content
	const [attestationDraft, setAttestationDraft] = React.useState("")

	React.useEffect(() => {
		if (attestationPreviewText?.trim()) setAttestationDraft(attestationPreviewText)
	}, [attestationPreviewText])

	const isEnpLobbyHint = Boolean(
		!isGuestInvite && aptHint && currentUserIdHint && aptHint.enpId === currentUserIdHint
	)
	const lobbyTemplateKeys = React.useMemo(() => {
		if (!aptHint) return []
		const roles: IenAttestationRole[] = ["enp", "principal"]
		return roles.map(role => ({
			notarizationType: aptHint.notarizationType,
			sessionMode: aptHint.sessionMode,
			signingMode: documentSigningMode,
			role,
			signerCount: lobbyAttestationSignerCount,
			principalCapacity: "individual" as const,
		}))
	}, [aptHint, documentSigningMode, lobbyAttestationSignerCount])
	const templateReadinessQ = useIenAttestationTemplateReadinessQuery(
		{
			selected: lobbyTemplateKeys,
		},
		{ enabled: isEnpLobbyHint && lobbyTemplateKeys.length > 0 }
	)
	const templateReadiness = asAttestationTemplateReadiness(templateReadinessQ.data)
	const templatesQ = useIenAttestationTemplatesQuery({ enabled: isEnpLobbyHint })
	const templates = asAttestationTemplateList(templatesQ.data).templates
	const resolvedLobbyAttestationText = React.useMemo(() => {
		if (!aptHint) return undefined
		const match = findAttestationTemplate(templates, {
			notarizationType: aptHint.notarizationType,
			role: lobbyAttestationRole,
			sessionMode: aptHint.sessionMode,
			signingMode: documentSigningMode,
			signerCount: lobbyAttestationSignerCount,
			principalCapacity: "individual",
		})
		return match?.content.trim() || undefined
	}, [
		aptHint,
		documentSigningMode,
		lobbyAttestationRole,
		lobbyAttestationSignerCount,
		templates,
	])

	const apt = q.data as Appointment | undefined
	const lobbyOk = lobbyCheck?.kind === "ok" ? lobbyCheck : null
	const currentUserId = session?.user?.id
	// Requester-only booking clients may enter the REN to observe; note copy explains they won't sign.
	const { bookingClientRequesterOnly: lobbyRequesterOnly } = useAppointmentRequesterOnly(
		isGuestInvite ? null : apt
	)

	// Hybrid: the notary must set IEN or REN for every invited signer before starting.
	const hybridSetupQ = useHybridSignerSetupQuery(
		appointmentId,
		Boolean(
			!isGuestInvite &&
			apt?.sessionMode === "hybrid" &&
			apt.status === "confirmed" &&
			currentUserId &&
			currentUserId === apt.enpId
		)
	)
	const hybridModesMissing = (hybridSetupQ.data?.slots ?? []).some(
		slot => !slot.isBookingClient && slot.email && !slot.appearanceMode
	)

	const meetingAptEarly = apt
	// Legacy-only compatibility: dedicated ENA commission hearings now use
	// /commission-hearings/[id]/lobby. This redirect is for old appointment-backed rows.
	const isCommissionHearingEarly = meetingAptEarly?.kind === "commission_hearing"
	const isEnaHostEarly =
		isCommissionHearingEarly &&
		Boolean(meetingAptEarly && currentUserId && meetingAptEarly.clientId === currentUserId)

	React.useEffect(() => {
		if (adminShell || isGuestInvite || !profile || !meetingAptEarly) return
		if (!usesAdminAppointmentShell(profile.role) || !isEnaHostEarly) return
		router.replace(appointmentLobbyPath(appointmentId, profile.role, { adminShell: true }))
	}, [adminShell, appointmentId, isEnaHostEarly, isGuestInvite, meetingAptEarly, profile, router])

	React.useEffect(() => {
		if (isGuestInvite || !apt) return
		if (!shouldRedirectEndedPrincipalLobby(apt, currentUserId)) return
		try {
			sessionStorage.setItem(MEETING_ENDED_BY_NOTARY_STORAGE_KEY, "1")
		} catch {
			/* ignore quota / private mode */
		}
		router.replace("/appointments" as Route)
	}, [apt, currentUserId, isGuestInvite, router])

	const shouldRedirectIenLobby = Boolean(
		!isGuestInvite &&
		apt &&
		isInPersonQuicksignAppointment(apt) &&
		apt.status !== "cancelled" &&
		apt.status !== "ended" &&
		ienLobbyDocumentFileId &&
		currentUserId
	)

	React.useEffect(() => {
		if (!shouldRedirectIenLobby || !apt || !ienLobbyDocumentFileId || !currentUserId) return
		router.replace(
			resolveIenSignPathFromLobby({
				appointmentId,
				documentFileId: ienLobbyDocumentFileId,
				currentUserId,
				enpId: apt.enpId,
				clientId: apt.clientId,
			}) as Route
		)
	}, [appointmentId, apt, currentUserId, ienLobbyDocumentFileId, router, shouldRedirectIenLobby])

	/** Clears the join error so prejoin can report ready again without wiping passed checks. */
	const retryGuestJoin = React.useCallback(() => {
		setMeetErr(null)
	}, [])

	// Guests enter with the same Enter button as the booking client (no auto-join).

	React.useEffect(() => {
		if (isGuestInvite) return
		const off = subscribeQlegalEvent("appointments:updated", payload => {
			if (payload.appointmentId !== appointmentId) return
			void queryClient.invalidateQueries({
				queryKey: api.appointment.get.key({ input: { id: appointmentId } }),
			})
		})
		return off
	}, [isGuestInvite, appointmentId, queryClient])

	React.useEffect(() => {
		if (sessionPending || session?.user?.id) return
		if (authRedirectedRef.current) return
		authRedirectedRef.current = true
		const returnPath =
			isGuestInvite && guestInviteToken?.trim()
				? (`/appointments/${appointmentId}/lobby?guest=${encodeURIComponent(guestInviteToken.trim())}` as const)
				: (`/appointments/${appointmentId}/lobby` as const)
		savePostLoginRedirect(returnPath)
		const loginUrl = (
			isGuestInvite && guestInviteToken?.trim()
				? buildGuestSignupPath(appointmentId, guestInviteToken.trim())
				: `/login?redirect=${encodeURIComponent(returnPath)}`
		) as Route
		router.replace(loginUrl)
	}, [isGuestInvite, sessionPending, session?.user?.id, appointmentId, guestInviteToken, router])

	React.useEffect(() => {
		if (!isGuestInvite || !session?.user?.id) return
		let cancelled = false
		setLobbyCheckPending(true)
		setLobbyCheckErr(null)
		void (async () => {
			try {
				const result = (await (
					orpcClient as { session: { lobbyCheck: (p: unknown) => Promise<LobbyCheckResult> } }
				).session.lobbyCheck({
					appointmentId,
					...(guestInviteToken?.trim() ? { guestInviteToken: guestInviteToken.trim() } : {}),
				})) as LobbyCheckResult
				if (!cancelled) setLobbyCheck(result)
			} catch (e) {
				if (!cancelled) {
					setLobbyCheckErr(getOrpcMutationErrorMessage(e, "Could not verify your invite."))
				}
			} finally {
				if (!cancelled) setLobbyCheckPending(false)
			}
		})()
		return () => {
			cancelled = true
		}
	}, [isGuestInvite, session?.user?.id, appointmentId, guestInviteToken])

	const guestAwaitingStart =
		isGuestInvite &&
		((lobbyCheck?.kind === "wrong_status" && lobbyCheck.status === "confirmed") ||
			lobbyCheck?.kind === "signer_slot_not_open")

	React.useEffect(() => {
		if (!guestAwaitingStart) return
		const id = window.setInterval(() => {
			void (
				orpcClient as { session: { lobbyCheck: (p: unknown) => Promise<LobbyCheckResult> } }
			).session
				.lobbyCheck({
					appointmentId,
					...(guestInviteToken?.trim() ? { guestInviteToken: guestInviteToken.trim() } : {}),
				})
				.then(result => setLobbyCheck(result))
				.catch(() => undefined)
		}, GUEST_LOBBY_POLL_MS)
		return () => window.clearInterval(id)
	}, [guestAwaitingStart, appointmentId, guestInviteToken])

	if (!isClient) {
		return <AppointmentLobbySkeleton />
	}

	if (sessionPending) {
		return <AppointmentLobbySkeleton />
	}

	if (!session?.user?.id) {
		return <AppointmentLobbySkeleton />
	}

	if (isGuestInvite && lobbyCheckPending) {
		return <AppointmentLobbySkeleton />
	}

	if (
		guestAwaitingStart &&
		(lobbyCheck?.kind === "wrong_status" || lobbyCheck?.kind === "signer_slot_not_open")
	) {
		return (
			<GuestAwaitingSessionCard
				scheduledAt={lobbyCheck.scheduledAt}
				opensAt={lobbyCheck.opensAt}
				meetingLive={lobbyCheck.kind === "signer_slot_not_open"}
			/>
		)
	}

	// Invited principals/witnesses use the same Session lobby as the booking client. The guest
	// pre-join shell is kept only for invite problems (wrong account, party opened a guest link,
	// blocked/ended invite, identity verification still required).
	const guestLobbyKind = lobbyCheck?.kind
	const guestPartyOpenedInvite =
		lobbyCheck?.kind === "ok" &&
		(lobbyCheck.participantRole === "enp" || lobbyCheck.participantRole === "client")
	const guestNeedsPrejoinShell =
		isGuestInvite &&
		(Boolean(lobbyCheckErr) ||
			guestPartyOpenedInvite ||
			(guestLobbyKind !== undefined &&
				guestLobbyKind !== "ok" &&
				guestLobbyKind !== "signer_slot_not_open"))
	if (guestNeedsPrejoinShell) {
		return (
			<GuestMeetingPrejoinChecks
				appointmentId={appointmentId}
				guestInviteToken={guestInviteToken}
				geoOk={geoOk}
				errorMessage={meetErr ?? lobbyCheckErr}
				joining={guestPrejoinReady || issueGuestJoin.isPending}
				onRetryJoin={meetErr ? retryGuestJoin : undefined}
				onGeoVerifiedChange={setGeoOk}
				onAllStepsReady={setGuestPrejoinReady}
			/>
		)
	}

	if (q.isLoading) {
		return <AppointmentLobbySkeleton />
	}
	if (q.isError || !apt) {
		return (
			<div className="space-y-4">
				<p className="text-destructive text-sm">We could not load this appointment.</p>
				<p className="text-muted-foreground text-sm">
					If you were invited as a witness or signer for an in-person notarization, open the{" "}
					<span className="text-foreground font-medium">Review and sign</span> link from your invite
					email instead of Join session.
				</p>
				<Link href={"/appointments" as Route} className={buttonVariants({ variant: "outline" })}>
					Back
				</Link>
			</div>
		)
	}

	if (!isGuestInvite && apt && shouldRedirectEndedPrincipalLobby(apt, currentUserId)) {
		return <AppointmentLobbySkeleton />
	}

	// IEN has no LiveKit lobby — send participants to the sign page for their document.
	if (
		!isGuestInvite &&
		apt &&
		isInPersonQuicksignAppointment(apt) &&
		apt.status !== "cancelled" &&
		apt.status !== "ended"
	) {
		if (attachmentsQ.isLoading || shouldRedirectIenLobby) {
			return <AppointmentLobbySkeleton />
		}
		return (
			<div className="space-y-4">
				<p className="text-muted-foreground text-sm">
					This in-person notarization does not use a video lobby. Open the{" "}
					<span className="text-foreground font-medium">Review and sign</span> link from your invite
					email to continue.
				</p>
				<Link href={"/appointments" as Route} className={buttonVariants({ variant: "outline" })}>
					Back
				</Link>
			</div>
		)
	}

	if (!isGuestInvite && apt && viewerIsHybridIenBookingClient(apt, currentUserId)) {
		return (
			<div className="space-y-4">
				<p className="text-muted-foreground text-sm">
					You chose to appear in person (IEN), so you do not join the video meeting. Sign with the
					notary using your signing link.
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

	if (!isGuestInvite && apt && !canAccessMeetingLobby(apt)) {
		return (
			<div className="space-y-4">
				<p className="text-muted-foreground text-sm">
					{isClientNoShowCancellation(apt)
						? "This appointment was cancelled as a client no-show after the notary confirmed. No additional client fee applies."
						: apt.status === "cancelled"
							? "This appointment was cancelled, so the lobby is no longer available."
							: "The lobby is only available once this booking is confirmed, or while the session is in progress."}
				</p>
				<Link href={"/appointments" as Route} className={buttonVariants({ variant: "outline" })}>
					Back
				</Link>
			</div>
		)
	}

	if (!isGuestInvite && profileQ.isLoading) {
		return <AppointmentLobbySkeleton />
	}

	if (!isGuestInvite && profile && !kycVerified) {
		return (
			<div className="mx-auto flex max-w-2xl flex-col gap-6">
				<ProfileKycRequiredCard
					profile={profile}
					context="lobby"
					backHref={
						isEnaHostEarly
							? ("/admin/commission-applications" as Route)
							: ("/appointments" as Route)
					}
					backLabel={isEnaHostEarly ? "Back to commission applications" : "Back to appointments"}
				/>
			</div>
		)
	}

	const meetingApt = apt
	// Legacy-only compatibility for pre-dedicated ENA hearing appointment rows.
	const isCommissionHearing = meetingApt?.kind === "commission_hearing"
	const title = isGuestInvite
		? (lobbyOk?.appointmentTitle ?? "Session")
		: (meetingApt?.title ?? "Session")
	const enpLabel = isGuestInvite
		? (lobbyOk?.enpName ?? "Electronic Notary Public")
		: (meetingApt?.enpName ?? "Electronic Notary Public")
	const clientLabel = isGuestInvite
		? "Invited guest (you)"
		: isCommissionHearing
			? (meetingApt?.clientName ?? "Electronic Notary Administrator")
			: (meetingApt?.clientName ?? "Client")
	const busy =
		startSession.isPending ||
		issueJoin.isPending ||
		issueGuestJoin.isPending ||
		joinSignerWaiting.isPending ||
		recordAttestation.isPending
	const isEnpForAppointment = Boolean(
		!isGuestInvite && meetingApt && currentUserId && meetingApt.enpId === currentUserId
	)
	const isClientForAppointment = Boolean(
		!isGuestInvite && meetingApt && currentUserId && meetingApt.clientId === currentUserId
	)
	const isQueuedAdmission =
		!isCommissionHearing && meetingApt?.signerAdmissionMode === "queued_1to1"
	const isEnaHost = isCommissionHearing && isClientForAppointment
	const returnToLiveAppointment =
		!isGuestInvite && !isEnaHost && (cameFromDetails || meetingApt?.status === "in_session")
	const lobbyBackHref = isEnaHost
		? ("/admin/commission-applications" as Route)
		: returnToLiveAppointment
			? appointmentDetailPath(appointmentId, { fromLobby: true })
			: ("/appointments" as Route)
	const lobbyBackLabel = isEnaHost
		? "← Commission applications"
		: returnToLiveAppointment
			? "← Appointment"
			: "← Appointments"
	const meetingNotStartedYet =
		!isGuestInvite &&
		meetingApt?.status === "confirmed" &&
		isCommissionHearing &&
		isEnpForAppointment
	const hearingOutsideStartWindow =
		isEnaHost && meetingApt?.status === "confirmed" && meetingApt.canStart === false
	const renOutsideStartWindow =
		!isCommissionHearing &&
		(isEnpForAppointment || isClientForAppointment) &&
		meetingApt?.status === "confirmed" &&
		meetingApt.canStart === false
	const canEnterMeeting =
		isGuestInvite ||
		(isEnaHost &&
			(meetingApt?.status === "confirmed" ||
				(meetingApt?.status === "in_session" && meetingApt.canRejoin))) ||
		(isCommissionHearing &&
			isEnpForAppointment &&
			meetingApt?.status === "in_session" &&
			meetingApt.canRejoin) ||
		(!isCommissionHearing &&
			!renOutsideStartWindow &&
			(isEnpForAppointment || isClientForAppointment) &&
			(meetingApt?.status === "confirmed" ||
				(meetingApt?.status === "in_session" && meetingApt.canRejoin)))
	const isConsultation = (meetingApt?.appointmentPurpose ?? "notarization") === "consultation"
	// Guests are not asked for daily liveness (the server does not require it for invitees).
	const livenessOk = isConsultation || isGuestInvite || identityOk
	const locationOk = isConsultation || geoOk
	const commissionBlocked = isEnpCommissionBlocked(profile) && !isConsultation
	const queuedSignerScheduledAt =
		isGuestInvite && lobbyCheck?.kind === "signer_slot_not_open"
			? lobbyCheck.scheduledAt
			: (meetingApt?.sessionSignerSlots?.find(slot => slot.role === "principal")?.scheduledAt ??
				meetingApt?.scheduledAt ??
				null)
	const queuedSignerTurnOpensAt =
		isGuestInvite && lobbyCheck?.kind === "signer_slot_not_open"
			? lobbyCheck.opensAt
			: turnOpensAtFromScheduled(queuedSignerScheduledAt)

	const enterButtonLabel = busy
		? queueWaiting
			? "Waiting for your turn…"
			: "Preparing meeting…"
		: isEnaHost && meetingApt?.status === "confirmed"
			? "Start hearing"
			: isEnaHost && meetingApt?.status === "in_session"
				? "Enter hearing"
				: queueWaiting
					? "Waiting for your turn…"
					: (isEnpForAppointment || isClientForAppointment) &&
						  meetingApt?.status === "confirmed" &&
						  !isCommissionHearing
						? isConsultation
							? "Start Consultation"
							: "Start REN"
						: isConsultation
							? "Enter Consultation"
							: "Enter REN"
	const attestationGateActive =
		Boolean(meetingApt) &&
		!isCommissionHearing &&
		!isConsultation &&
		renSessionAttestationRequired(meetingApt!) &&
		roleNeedsRenAttestation({
			role: lobbyAttestationRole,
			notarizationType: meetingApt!.notarizationType,
		})
	const attestationOk = !attestationGateActive || attestationAcknowledged
	const enpTemplateMissing =
		isEnpForAppointment &&
		!isCommissionHearing &&
		!isConsultation &&
		templateReadiness?.ready === false

	const enterBlockedReason = hybridModesMissing
		? "Set IEN or REN for every invited signer in Signer setup before starting this session."
		: !livenessOk
			? "Complete today's liveness check in this lobby before entering this session."
			: !locationOk
				? "Complete the location verification before entering this session."
				: !mediaOk
					? "Allow the camera and microphone in this lobby before entering this session."
					: !attestationOk
						? "Confirm the notarial acknowledgment before entering this session."
						: enpTemplateMissing
							? "Set attestation template before starting this session."
							: hearingOutsideStartWindow
								? "This hearing is not open yet. The Start hearing button activates shortly before the scheduled start time."
								: renOutsideStartWindow
									? isConsultation
										? "This consultation's scheduled window has ended. Reschedule to continue."
										: "This meeting is not open yet. Start activates shortly before the scheduled signing time."
										: isEnpForAppointment && commissionBlocked && !isCommissionHearing
											? "Your notarial commission must be active to start this session."
											: !canEnterMeeting && meetingNotStartedYet
												? isCommissionHearing
													? "The ENA has not started this hearing yet."
													: "This meeting is not open yet. Start activates at the scheduled time."
												: !canEnterMeeting
													? "You cannot enter this session from the lobby yet."
													: isEnpForAppointment && edstBlocksStartRen
														? EDST_SESSION_START_BLOCKED_TITLE
														: null
	const enterButtonBlocked = Boolean(enterBlockedReason)

	async function persistLobbyAttestations(): Promise<boolean> {
		if (!attestationGateActive || !meetingApt) return true
		// Attachments can still be loading when the checkbox is checked; refetch so we do not
		// enter with sessionStorage "acked" and zero `ien_notarial_attestations` rows.
		const refreshed = await attachmentsQ.refetch().catch(() => null)
		const attachmentRows = (refreshed?.data ?? attachmentsQ.data) as
			| { fileObjectId: string; quicksignProjectId?: string | null; signingMode?: string }[]
			| undefined
		const documentIds = (attachmentRows ?? [])
			.filter(a => Boolean(a.quicksignProjectId) || a.signingMode === "pre_signed")
			.map(a => a.fileObjectId)
		if (!documentIds.length) {
			// Enter stays available; meeting sign + server ensure recover when the document binds.
			return true
		}
		try {
			for (const documentFileId of documentIds) {
				await recordAttestation.mutateAsync({
					id: appointmentId,
					documentFileId,
					role: lobbyAttestationRole,
					acknowledged: true,
					acknowledgmentText:
						lobbyAttestationRole === "enp" ? attestationDraft.trim() || undefined : undefined,
					// Backend re-resolves ENP signerCount from the document; pass the lobby
					// count so principal/witness templates stay aligned with the preview.
					signerCount: lobbyAttestationSignerCount,
				})
			}
			writeRenLobbyAttestationAck(
				renLobbyAttestationStorageKey(appointmentId, lobbyAttestationRole),
				true
			)
			return true
		} catch (e) {
			writeRenLobbyAttestationAck(
				renLobbyAttestationStorageKey(appointmentId, lobbyAttestationRole),
				false
			)
			onAttestationChange(false)
			setMeetErr(getOrpcMutationErrorMessage(e, "Could not record your notarial acknowledgment."))
			return false
		}
	}

	async function enterMeeting() {
		if (isEnpForAppointment && edstBlocksStartRen) {
			setMeetErr(EDST_SESSION_START_BLOCKED_TITLE)
			return
		}
		if (!isGuestInvite && isEnpForAppointment && commissionBlocked && !isCommissionHearing) {
			setCommissionGateOpen(true)
			return
		}
		if (enpTemplateMissing) {
			setMeetErr("Set attestation template before starting this session.")
			return
		}
		try {
			setMeetErr(null)
			if (!(await persistLobbyAttestations())) return
			if (isGuestInvite) {
				if (queueWaiting || queueQ.data?.signerAdmissionMode === "queued_1to1") {
					setQueueWaiting(true)
					try {
						await joinSignerWaiting.mutateAsync({ appointmentId })
					} catch {
						// Guest may not be seeded yet; keep waiting UI.
					}
					await queueQ.refetch()
				}
				try {
					const join = (await issueGuestJoin.mutateAsync({
						appointmentId,
						...(guestInviteToken?.trim() ? { guestInviteToken: guestInviteToken.trim() } : {}),
					})) as JoinTokenPayload
					storeJoinPayload(appointmentId, join)
					router.push(`/appointments/${appointmentId}/meeting` as Route)
					return
				} catch (e) {
					const message = getOrpcMutationErrorMessage(e, "")
					if (isQueuedScheduleGateMessage(message)) {
						setQueueWaiting(true)
						setMeetErr(null)
						return
					}
					throw e
				}
			}
			if (!meetingApt) return
			if (meetingApt.status === "confirmed") {
				if (
					!isCommissionHearing &&
					(isEnpForAppointment || isClientForAppointment) &&
					meetingApt.canStart === false
				) {
					setMeetErr(
						isConsultation
							? "This consultation's scheduled window has ended. Reschedule to continue."
							: "This meeting is not open yet. Start activates shortly before the scheduled signing time."
					)
					return
				}
				const canStartSession = isCommissionHearing
					? isEnaHost
					: isEnpForAppointment || isClientForAppointment
				if (!canStartSession) {
					setMeetErr(
						isCommissionHearing
							? "The ENA has not started this hearing yet. Please wait."
							: "You cannot start this meeting."
					)
					return
				}
				await startSession.mutateAsync({ id: appointmentId, status: "in_session" })
				await queryClient.fetchQuery({
					...api.appointment.get.queryOptions({ input: { id: appointmentId } }),
				})
			}

			const queued =
				!isEnpForAppointment &&
				!isCommissionHearing &&
				meetingApt.signerAdmissionMode === "queued_1to1"

			if (queued) {
				setQueueWaiting(true)
				await joinSignerWaiting.mutateAsync({ appointmentId })
				await queueQ.refetch()
			}

			const join = (await issueJoin.mutateAsync(appointmentId)) as JoinTokenPayload
			storeJoinPayload(appointmentId, join)
			router.push(`/appointments/${appointmentId}/meeting` as Route)
		} catch (e) {
			// Invited guests keep the clearer network-failure copy ("... tap Retry") from the old pre-join shell.
			const message = isGuestInvite
				? guestJoinErrorMessage(
						e,
						"Could not open the meeting. Check identity, liveness, and location, then try again."
					)
				: getOrpcMutationErrorMessage(
						e,
						"Could not open the meeting. Check API LiveKit settings, identity requirements, and try again."
					)
			if (isQueuedScheduleGateMessage(message)) {
				setQueueWaiting(true)
				setMeetErr(null)
				return
			}
			setMeetErr(message)
		}
	}
	enterMeetingRef.current = enterMeeting

	const sessionOpen =
		canEnterMeeting && !meetingNotStartedYet && !hearingOutsideStartWindow && !renOutsideStartWindow
	const enterReasonId = "lobby-enter-blocked-reason"

	/** The one Start/Enter button: the desktop tooltip trigger, or the compact sticky bar. */
	function renderEnterButton(placement: "inline" | "sticky") {
		return (
			<Button
				size="lg"
				disabled={busy}
				aria-disabled={enterButtonBlocked}
				aria-describedby={placement === "sticky" && enterBlockedReason ? enterReasonId : undefined}
				type="button"
				className={cn(
					placement === "sticky"
						? [
								"h-12 w-full rounded-xl text-base font-semibold short-landscape:h-11",
								// Short landscape with a reason: one row, reason left, button right. No reason: full width.
								enterBlockedReason && "short-landscape:w-48 short-landscape:shrink-0",
							]
						: "min-w-[12rem]",
					enterButtonBlocked && !busy && "hover:bg-primary cursor-not-allowed opacity-70"
				)}
				onClick={() => {
					if (enterButtonBlocked) return
					void enterMeeting()
				}}
			>
				{enterButtonLabel}
			</Button>
		)
	}

	const hybridBadge =
		meetingApt?.sessionMode === "hybrid" ? (
			<Badge variant="secondary" className="mt-2">
				{isGuestInvite
					? // Guests in the lobby were assigned REN (their link is the meeting link); read-only.
						sessionModeDisplayLabel(meetingApt, "other", "remote")
					: sessionModeDisplayLabel(
							meetingApt,
							isEnpForAppointment ? "enp" : isClientForAppointment ? "client" : "other"
						)}
			</Badge>
		) : null
	const witnessSlots = (meetingApt?.sessionSignerSlots ?? []).filter(
		slot => slot.role === "witness"
	)

	const lobbyStepperSteps: Array<{
		key: "liveness" | "location" | "media" | "attestation"
		label: string
		done: boolean
	}> = [
		...(!isGuestInvite && !isConsultation && profile?.dailyLivenessRequired === true
			? [{ key: "liveness" as const, label: "Today's liveness", done: identityOk }]
			: []),
		...(!isConsultation
			? [{ key: "location" as const, label: "Location", done: geoOk }]
			: []),
		{ key: "media" as const, label: "Camera & mic", done: mediaOk },
		...(attestationGateActive && meetingApt
			? [{ key: "attestation" as const, label: "Acknowledgment", done: attestationAcknowledged }]
			: []),
	]
	const lobbyCompletedSteps = lobbyStepperSteps.filter(step => step.done).length
	const lobbyActiveStepKey = lobbyStepperSteps.find(step => !step.done)?.key ?? null
	const lobbyActiveStepIndex = lobbyActiveStepKey
		? lobbyStepperSteps.findIndex(step => step.key === lobbyActiveStepKey)
		: lobbyStepperSteps.length - 1
	const lobbyProgressPct =
		lobbyStepperSteps.length > 0
			? Math.round((lobbyCompletedSteps / lobbyStepperSteps.length) * 100)
			: 100

	return (
		<div className={cn("mx-auto flex w-full max-w-5xl flex-col", compactLobby ? "gap-3" : "gap-6")}>
			<header className="space-y-1">
				<Link
					href={isGuestInvite ? ("/login" as Route) : lobbyBackHref}
					className={cn(
						buttonVariants({ variant: "ghost", size: "sm" }),
						"-ms-2 inline-flex",
						compactLobby && "h-11 px-2 text-sm font-semibold"
					)}
				>
					{isGuestInvite ? "← Account" : lobbyBackLabel}
				</Link>
				<h1 className="text-xl font-semibold tracking-tight">Session lobby</h1>
				<p
					className={cn(
						"text-muted-foreground max-w-2xl",
						compactLobby ? "text-[13px] leading-snug" : "text-sm leading-relaxed"
					)}
				>
					{isGuestInvite
						? "You were invited to join a live notarization. Complete the checks below, then enter the meeting."
						: isCommissionHearing
							? isEnaHost
								? "Complete today's liveness and location verification, then start the virtual summary hearing when it is time."
								: "Complete today's liveness and location verification, then join when the ENA opens the hearing."
							: "Confirm each step below before opening the encrypted meeting room."}
				</p>
			</header>

			<div
				className={
					compactLobby
						? "flex flex-col gap-3"
						: "grid auto-rows-min gap-4 md:grid-cols-2 lg:grid-cols-12"
				}
			>
				{compactLobby ? (
					<Card className="gap-0 py-0" data-testid="lobby-summary-card">
						<CardContent className="px-3.5 py-3">
							<div className="flex flex-wrap items-baseline gap-x-1.5">
								<p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
									Title
								</p>
								<p className="text-muted-foreground text-xs leading-snug">Subject of this booking.</p>
							</div>
							<p className="mt-0.5 text-base leading-snug font-bold">{title}</p>
							{hybridBadge}
							<div className="mt-2.5 flex flex-wrap items-baseline gap-x-1.5">
								<p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
									Participants
								</p>
								<p className="text-muted-foreground text-xs leading-snug">
									Parties joining this booking.
								</p>
							</div>
							<div className="mt-1.5 grid grid-cols-2 gap-2">
								<div className="bg-muted/40 min-w-0 rounded-[10px] px-2.5 py-2">
									<p className="text-muted-foreground text-[11px] leading-tight font-semibold tracking-wide uppercase">
										{isGuestInvite ? "You" : isCommissionHearing ? "ENA" : "Client"}
									</p>
									<p className="mt-0.5 text-sm font-semibold break-words">{clientLabel}</p>
								</div>
								<div className="bg-muted/40 min-w-0 rounded-[10px] px-2.5 py-2">
									<p className="text-muted-foreground text-[11px] leading-tight font-semibold tracking-wide uppercase">
										{isCommissionHearing ? "Applicant (ENP)" : "Electronic Notary Public"}
									</p>
									<p className="mt-0.5 text-sm font-semibold break-words">{enpLabel}</p>
								</div>
								{witnessSlots.map((slot, index, witnesses) => (
									<div
										key={`witness-slot-${index}-${slot.scheduledAt}`}
										className="bg-muted/40 min-w-0 rounded-[10px] px-2.5 py-2"
									>
										<p className="text-muted-foreground text-[11px] leading-tight font-semibold tracking-wide uppercase">
											{witnesses.length > 1 ? `Witness ${index + 1}` : "Witness"}
										</p>
										<p className="mt-0.5 text-sm font-semibold">Expected in session</p>
										{slot.scheduledAt ? (
											<p className="text-muted-foreground mt-0.5 text-xs">
												{new Date(slot.scheduledAt).toLocaleString()}
											</p>
										) : null}
									</div>
								))}
							</div>
						</CardContent>
					</Card>
				) : null}

				{compactLobby ? null : (
					<Card className="h-full lg:col-span-4">
						<CardHeader>
							<CardTitle className="text-base">Title</CardTitle>
							<CardDescription>Subject of this booking.</CardDescription>
						</CardHeader>
						<CardContent>
							<p className="text-base leading-snug font-semibold">{title}</p>
							{hybridBadge}
						</CardContent>
					</Card>
				)}

				{compactLobby ? null : (
					<Card className="h-full lg:col-span-8">
						<CardHeader>
							<CardTitle className="text-base">Participants</CardTitle>
							<CardDescription>Parties joining this booking.</CardDescription>
						</CardHeader>
						<CardContent className="grid gap-3 sm:grid-cols-2">
							<div className="bg-muted/40 rounded-lg px-3 py-2.5">
								<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
									{isGuestInvite ? "You" : isCommissionHearing ? "ENA" : "Client"}
								</p>
								<p className="mt-1 text-sm font-medium">{clientLabel}</p>
							</div>
							<div className="bg-muted/40 rounded-lg px-3 py-2.5">
								<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
									{isCommissionHearing ? "Applicant (ENP)" : "Electronic Notary Public"}
								</p>
								<p className="mt-1 text-sm font-medium">{enpLabel}</p>
							</div>
							{witnessSlots.map((slot, index, witnesses) => (
								<div
									key={`witness-slot-${index}-${slot.scheduledAt}`}
									className="bg-muted/40 rounded-lg px-3 py-2.5"
								>
									<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
										{witnesses.length > 1 ? `Witness ${index + 1}` : "Witness"}
									</p>
									<p className="mt-1 text-sm font-medium">Expected in session</p>
									{slot.scheduledAt ? (
										<p className="text-muted-foreground mt-0.5 text-xs">
											{new Date(slot.scheduledAt).toLocaleString()}
										</p>
									) : null}
								</div>
							))}
						</CardContent>
					</Card>
				)}

				{/*
				  Desktop: `contents`, so each check stays its own card in the 12-column grid.
				  Compact: one "Ready to join" card of one-line rows. The same elements render in
				  both, so switching layout keeps each check's state (camera stream, GPS run).
				*/}
				{lobbyStepperSteps.length > 0 ? (
					<div
						data-testid="lobby-stepper-header"
						className="bg-card text-card-foreground ring-foreground/10 space-y-2.5 rounded-xl p-3.5 ring-1 lg:col-span-12"
					>
						<div className="flex flex-wrap items-center justify-between gap-2 text-xs">
							<span className="text-foreground font-semibold">
								{lobbyActiveStepKey
									? `Step ${lobbyActiveStepIndex + 1} of ${lobbyStepperSteps.length}: ${lobbyStepperSteps[lobbyActiveStepIndex]?.label ?? ""}`
									: `All ${lobbyStepperSteps.length} pre-session checks complete`}
							</span>
							<span className="text-muted-foreground font-medium">
								{lobbyCompletedSteps} / {lobbyStepperSteps.length} done
							</span>
						</div>
						<div
							role="progressbar"
							aria-label="Pre-session verification progress"
							aria-valuemin={0}
							aria-valuemax={lobbyStepperSteps.length}
							aria-valuenow={lobbyCompletedSteps}
							className="bg-muted h-1.5 w-full overflow-hidden rounded-full"
						>
							<div
								className="bg-primary h-full rounded-full transition-all duration-300"
								style={{ width: `${lobbyProgressPct}%` }}
							/>
						</div>
						<ol className="flex flex-wrap gap-1.5">
							{lobbyStepperSteps.map((step, index) => {
								const isActive = step.key === lobbyActiveStepKey
								return (
									<li
										key={step.key}
										className={cn(
											"inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
											step.done
												? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200"
												: isActive
													? "border-primary/40 bg-primary/10 text-primary font-semibold"
													: "border-border bg-muted/40 text-muted-foreground"
										)}
									>
										<span>{step.done ? "✓" : index + 1}</span>
										<span>{step.label}</span>
									</li>
								)
							})}
						</ol>
					</div>
				) : null}

				<div
					data-testid="lobby-checks"
					className={
						compactLobby
							? "bg-card text-card-foreground ring-foreground/10 overflow-hidden rounded-xl text-sm ring-1"
							: "contents"
					}
				>
					{compactLobby ? (
						<div className="px-3.5 pt-3 pb-2">
							<h2 className="text-base leading-snug font-bold">Ready to join</h2>
							<p className="text-muted-foreground text-xs">
								Complete verification, then enter the encrypted{" "}
								{isCommissionHearing ? "hearing" : "meeting"} room.
							</p>
						</div>
					) : null}

					{!isGuestInvite && !isConsultation ? (
						<DailyLivenessSessionGate
							className={
								!compactLobby && lobbyActiveStepKey === "liveness"
									? "ring-primary/30 lg:col-span-12 ring-2"
									: "bg-card ring-foreground/10 rounded-xl ring-1 lg:col-span-12"
							}
							layout={compactLobby || lobbyActiveStepKey !== "liveness" ? "row" : "card"}
							onVerifiedChange={setIdentityOk}
						/>
					) : null}

					{!isConsultation ? (
						<LobbyLocationBlocker
							className={
								!compactLobby && lobbyActiveStepKey === "location"
									? "ring-primary/30 lg:col-span-12 ring-2"
									: "bg-card ring-foreground/10 rounded-xl ring-1 lg:col-span-12"
							}
							appointmentId={appointmentId}
							role={isGuestInvite ? "guest_signer" : (profile?.role ?? "client")}
							livenessVerified={livenessOk}
							requiresPriorLiveness={!isGuestInvite && profile?.dailyLivenessRequired === true}
							skipVpnCheck={isConsultation}
							onVerifiedChange={setGeoOk}
							variant={compactLobby || lobbyActiveStepKey !== "location" ? "row" : "card"}
						/>
					) : null}

					<LobbyMediaCheck
						className={
							!compactLobby && lobbyActiveStepKey === "media"
								? "ring-primary/30 lg:col-span-12 ring-2"
								: "bg-card ring-foreground/10 rounded-xl ring-1 lg:col-span-12"
						}
						compact={attestationGateActive}
						layout={compactLobby || lobbyActiveStepKey !== "media" ? "row" : "card"}
						release={busy}
						onReadyChange={setMediaOk}
					/>

					{attestationGateActive && meetingApt ? (
						<RenSessionAttestationPanel
							className={
								!compactLobby && lobbyActiveStepKey === "attestation"
									? "ring-primary/30 lg:col-span-12 ring-2"
									: "bg-card ring-foreground/10 rounded-xl ring-1 lg:col-span-12"
							}
							appointmentId={appointmentId}
							role={lobbyAttestationRole}
							notarizationType={meetingApt.notarizationType}
							sessionMode={meetingApt.sessionMode}
							signingMode={documentSigningMode}
							appearanceMode={
								meetingApt.sessionMode === "hybrid"
									? defaultSignerAppearance({
											sessionMode: "hybrid",
											isAppointmentClient: isClientForAppointment,
											isEnp: isEnpForAppointment,
											clientPreferredAppearance: meetingApt.clientAppearanceMode,
										})
									: undefined
							}
							acknowledged={attestationAcknowledged}
							onAcknowledgedChange={onAttestationChange}
							disabled={busy}
							attestationText={attestationPreviewText || resolvedLobbyAttestationText}
							editable={isEnpForAppointment}
							editableText={isEnpForAppointment ? attestationDraft : undefined}
							onEditableTextChange={isEnpForAppointment ? setAttestationDraft : undefined}
							layout={compactLobby || lobbyActiveStepKey !== "attestation" ? "row" : "card"}
						/>
					) : null}

					{compactLobby && !isGuestInvite ? (
						<LobbyCheckRow
							testId="lobby-session-open-row"
							state={sessionOpen ? "done" : "wait"}
							title={isCommissionHearing ? "Hearing open" : "Session open"}
						/>
					) : null}
				</div>

				{enpTemplateMissing ? (
					<AttestationTemplateReadinessCard
						className="lg:col-span-12"
						layout={compactLobby ? "inline" : "card"}
						readiness={templateReadiness}
						initialNotarizationType={meetingApt?.notarizationType}
						initialRole="enp"
						initialSessionMode={meetingApt?.sessionMode}
						initialSigningMode={documentSigningMode}
					/>
				) : null}

				{/* Compact: the checklist moved into the checks card and the button into the sticky bar. */}
				<Card
					className={
						compactLobby
							? "gap-0 overflow-visible rounded-none bg-transparent py-0 ring-0 has-[>[data-slot=card-content]:empty]:hidden"
							: "bg-muted/20 lg:col-span-12"
					}
				>
					{compactLobby ? null : (
						<CardHeader className="border-b">
							<CardTitle className="text-base">Ready to join</CardTitle>
							<CardDescription>
								Complete verification, then enter the encrypted{" "}
								{isCommissionHearing ? "hearing" : "meeting"} room.
							</CardDescription>
						</CardHeader>
					)}
					<CardContent
						className={compactLobby ? "space-y-3 px-0 empty:hidden" : "space-y-4 pt-4"}
					>
						{!isGuestInvite && !compactLobby ? (
							<div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
								{isConsultation || profile?.dailyLivenessRequired !== true ? null : (
									<LobbyReadinessStep label="Today's liveness" done={identityOk} />
								)}
								{isConsultation ? null : (
									<LobbyReadinessStep label="Location verified" done={geoOk} />
								)}
								<LobbyReadinessStep label="Camera and microphone" done={mediaOk} />
								{attestationGateActive ? (
									<LobbyReadinessStep
										label="Notarial acknowledgment"
										done={attestationAcknowledged}
									/>
								) : null}
								<LobbyReadinessStep
									label={isCommissionHearing ? "Hearing open" : "Session open"}
									done={sessionOpen}
								/>
							</div>
						) : null}

						{isEnaHost ? (
							<p className="text-muted-foreground bg-background/60 rounded-lg border p-3 text-sm leading-snug">
								You are hosting this virtual summary hearing. Complete the identity and location
								checks above, then start the session when the scheduled time arrives. The applicant
								will join from their lobby after completing the same checks.
							</p>
						) : null}

						{isEnpForAppointment && meetingApt?.status === "confirmed" && !isCommissionHearing ? (
							<AppointmentQreditEstimate
								appointmentId={appointmentId}
								expectedSessionSignerCount={meetingApt.expectedSessionSignerCount}
								appointmentPurpose={meetingApt.appointmentPurpose ?? "notarization"}
								durationMinutes={meetingApt.durationMinutes}
								kvRows={compactLobby}
							/>
						) : null}

						{hearingOutsideStartWindow ? (
							<p className="text-muted-foreground bg-background/60 rounded-lg border p-3 text-sm leading-snug">
								This hearing opens shortly before the scheduled start time. The Start button will
								activate when the session window opens.
							</p>
						) : null}

						{renOutsideStartWindow ? (
							<p className="text-muted-foreground bg-background/60 rounded-lg border p-3 text-sm leading-snug">
								{isConsultation
									? "This consultation’s scheduled window has ended. Reschedule to continue."
									: "This meeting opens shortly before the scheduled signing time. Start activates when the session window opens."}
							</p>
						) : null}

						{meetingNotStartedYet ? (
							<p className="text-muted-foreground bg-background/60 rounded-lg border p-3 text-sm leading-snug">
								Waiting for the ENA to start this hearing. The Enter button will activate once the
								session is open.
							</p>
						) : null}

						{queueWaiting || (isQueuedAdmission && !isEnpForAppointment) ? (
							<SignerQueueWaitingCard
								snapshot={queueQ.data}
								currentUserId={currentUserId}
								connecting={busy}
								turnOpensAt={queuedSignerTurnOpensAt}
								scheduledAt={queuedSignerScheduledAt}
								onRefresh={() => void queueQ.refetch()}
							/>
						) : null}

						{meetErr ? <p className="text-destructive text-sm">{meetErr}</p> : null}

						{isEnpForAppointment && commissionBlocked && !isCommissionHearing ? (
							<p
								className={cn(
									"text-destructive bg-destructive/5 border-destructive/30 rounded-lg border p-3 text-sm leading-snug",
									compactLobby && "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px]"
								)}
							>
								{compactLobby ? (
									<HugeiconsIcon
										icon={Alert02Icon}
										strokeWidth={2}
										className="size-5 shrink-0"
										aria-hidden
									/>
								) : null}
								Your notarial commission is not active. Update your profile before starting this
								session.
							</p>
						) : null}

						{lobbyRequesterOnly ? (
							<p
								className="text-muted-foreground bg-muted/40 rounded-lg border p-3 text-sm leading-snug"
								data-testid="lobby-requester-only-note"
							>
								{REQUESTER_ONLY_CLIENT_INSTRUCTION}
							</p>
						) : null}
						{compactLobby ? null : (
						<div className="flex flex-wrap items-center gap-3 pt-1">
							<TooltipProvider delay={100}>
								<Tooltip>
									<TooltipTrigger render={renderEnterButton("inline")} />
									{enterBlockedReason ? (
										<TooltipContent className="max-w-80 text-left">
											{enterBlockedReason}
										</TooltipContent>
									) : null}
								</Tooltip>
							</TooltipProvider>
						</div>
						)}
					</CardContent>
				</Card>
			</div>

			{compactLobby ? (
				<LobbyStickyEnterBar reason={enterBlockedReason} reasonId={enterReasonId}>
					{renderEnterButton("sticky")}
				</LobbyStickyEnterBar>
			) : null}

			{profile ? (
				<EnpCommissionBlockedDialog
					open={commissionGateOpen}
					onOpenChange={setCommissionGateOpen}
					profile={profile}
					context="join"
				/>
			) : null}
		</div>
	)
}
