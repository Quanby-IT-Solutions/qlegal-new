"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter, useSearchParams } from "next/navigation"
import { format, parseISO } from "date-fns"
import { toast } from "sonner"

import {
	appointmentSupportsIenSigning,
	defaultSignerAppearance,
	notarialAttestationTextFor,
	requiresNotarialAttestation,
	signerUsesIenSigningPath,
	type Appointment,
	type IenAttestationRole,
	type ListIenAttestationsResponse,
	type ListMeetingDocumentSignersResult,
	type MeetingEnbSigningStatus,
	type PresenceStatusResult,
	type ResolveIenSignUrlResponse,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Spinner } from "@/core/components/ui/spinner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { authClient } from "@/services/better-auth/auth-client"
import { orpcClient } from "@/services/orpc/client"
import {
	useAppointmentQuery,
	usePendingPrincipalIenQuicksignQuery,
} from "@/features/appointments/api/appointments.hooks"
import {
	useListAppointmentIenAttestationsQuery,
	usePreviewAppointmentIenAttestationQuery,
	useRecordAppointmentIenAttestationMutation,
	useResolveIenSignUrlMutation,
} from "@/features/appointments/api/ien-attestation.hooks"
import {
	SIGNER_ASSIGNMENT_POLL_MS,
	useAppointmentAttachmentsQuery,
	useListMeetingDocumentSignersQuery,
	useMeetingEnbSigningStatusQuery,
	useSignMeetingEnbEntryMutation,
	useViewerAssignedMeetingDocuments,
} from "@/features/appointments/api/meeting.hooks"
import { usePresenceStatusQuery } from "@/features/appointments/api/session-presence.hooks"
import { clearEnpSignPending } from "@/features/appointments/api/use-ien-enp-sign-completion"
import { IenAttestationPrompt } from "@/features/appointments/components/ien-attestation-prompt"
import { IenPresenceGate } from "@/features/appointments/components/ien-presence-gate"
import { EnbSigningModal } from "@/features/appointments/components/meeting/dialogs/enb-signing-modal"
import { SignConfirmDialog } from "@/features/appointments/components/meeting/dialogs/sign-confirm-dialog"
import { attestationSignerCountFromSigners } from "@/features/appointments/lib/attestation-signer-count"
import {
	IEN_ATTESTATION_ROLE_LABELS,
	IEN_ATTESTATION_TEXTS,
} from "@/features/appointments/lib/ien-attestation-texts"
import { ienSignViewerIsPreSignedParty } from "@/features/appointments/lib/ien-sign-presigned-party"
import { principalsHaveCompletedSigning } from "@/features/appointments/lib/ien-witness-principal-gate"
import {
	appointmentSessionReturnPath,
	buildIenSignHref,
	resolveDefaultIenSignDocumentFileId,
	viewerIsHybridIenBookingClient,
	viewerIsHybridIenGuestInvitee,
	viewerIsInPersonIenBookingClient,
} from "@/features/appointments/lib/meeting-access"
import { openDoconchainTab } from "@/features/appointments/lib/open-doconchain-plot-window"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import { QsignSignerCeremony } from "@/features/qsign-signing/components/qsign-signer-ceremony"
import { isQsignSigningProvider } from "@/features/qsign-signing/lib/signing-ui-data-source"
import {
	buildIenSessionHref,
	IEN_SESSION_ENP_SIGN_ACTION,
	shouldRedirectEnpToIenSession,
} from "@/features/quicksign/lib/ien-session-deep-link"

import { isAppointmentTerminalForIenResume } from "../lib/ien-session-cancel-guards"

const SIGN_VERIFY_ATTEMPTS = 3
const SIGN_VERIFY_RETRY_MS = 1500
const SIGN_TAB_POLL_MS = 800
const SIGN_TAB_MIN_OPEN_MS = 1500
const ENB_STATUS_POLL_MS = 5000

/** Appointment document ids, oldest link first (the order the default-document pick uses). */
function attachmentIdsOldestFirst(
	attachments: readonly { fileObjectId?: string | null; linkedAt?: string | null }[]
): string[] {
	return attachments
		.map((attachment, index) => ({
			id: attachment.fileObjectId?.trim() ?? "",
			time: attachment.linkedAt ? new Date(attachment.linkedAt).getTime() : Number.NaN,
			index,
		}))
		.filter(doc => doc.id)
		.sort((a, b) => {
			const at = Number.isNaN(a.time) ? Number.POSITIVE_INFINITY : a.time
			const bt = Number.isNaN(b.time) ? Number.POSITIVE_INFINITY : b.time
			return at === bt ? a.index - b.index : at - bt
		})
		.map(doc => doc.id)
}

/**
 * Shown until the notary lists the viewer as a signer. The server refuses an attestation
 * before that ("You cannot record the principal attestation…"), so the acknowledgment is not
 * offered; the page re-reads the assignment and continues on its own.
 */
function WaitingForAssignmentCard({
	backLabel,
	onBack,
}: {
	backLabel?: string
	onBack?: () => void
}) {
	return (
		<Card className="mx-auto max-w-lg">
			<CardHeader>
				<CardTitle className="text-base">Waiting for document assignment</CardTitle>
				<CardDescription>
					You are invited to sign in person. The notary has not assigned you to a document yet. This
					page checks again every few seconds and continues on its own once they do.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-3">
				<div className="text-muted-foreground flex items-center gap-2 text-sm">
					<Spinner />
					Waiting for the notary…
				</div>
				{backLabel && onBack ? (
					<Button variant="outline" className="w-full" onClick={onBack}>
						{backLabel}
					</Button>
				) : null}
			</CardContent>
		</Card>
	)
}

function sleep(ms: number): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, ms))
}

function parseRole(value: string | null): IenAttestationRole {
	if (value === "enp" || value === "witness" || value === "principal") return value
	return "principal"
}

const IEN_SIGN_REDIRECT_LOCK_MS = 60_000

function ienSignRedirectLockKey(
	appointmentId: string,
	documentFileId: string,
	role: IenAttestationRole
) {
	return `qlegal:ien-sign-redirect:${appointmentId}:${documentFileId}:${role}`
}

function hasActiveIenSignRedirectLock(lockKey: string): boolean {
	if (typeof sessionStorage === "undefined") return false
	const raw = sessionStorage.getItem(lockKey)
	if (!raw) return false
	const ts = Number(raw)
	if (Number.isNaN(ts) || Date.now() - ts > IEN_SIGN_REDIRECT_LOCK_MS) {
		sessionStorage.removeItem(lockKey)
		return false
	}
	return true
}

/** Survives HyperVerge redirect so the acknowledgment checkbox stays checked beside liveness. */
function ienAttestAckStorageKey(
	appointmentId: string,
	documentFileId: string,
	role: IenAttestationRole
) {
	return `qlegal:ien-attest-ack:${appointmentId}:${documentFileId || "_"}:${role}`
}

function readIenAttestAck(storageKey: string): boolean {
	if (typeof sessionStorage === "undefined") return false
	try {
		return sessionStorage.getItem(storageKey) === "1"
	} catch {
		return false
	}
}

function writeIenAttestAck(storageKey: string, acknowledged: boolean) {
	if (typeof sessionStorage === "undefined") return
	try {
		if (acknowledged) sessionStorage.setItem(storageKey, "1")
		else sessionStorage.removeItem(storageKey)
	} catch {
		/* private mode / quota */
	}
}

export function IenSignRouteEntry({ appointmentId }: { appointmentId: string }) {
	const router = useRouter()
	const searchParams = useSearchParams()
	const documentFileId = searchParams.get("documentFileId")?.trim() ?? ""
	const role = parseRole(searchParams.get("role"))

	const { data: session, isPending: sessionPending } = authClient.useSession()
	const userId = session?.user?.id
	const [hasHydrated, setHasHydrated] = React.useState(false)
	const [qsignReady, setQsignReady] = React.useState(false)

	const attestationsQ = useListAppointmentIenAttestationsQuery(appointmentId, documentFileId, {
		enabled: Boolean(userId && documentFileId),
	})
	const aptQ = useAppointmentQuery(appointmentId)
	const apt = aptQ.data as Appointment | undefined
	const aptLoading = aptQ.isPending || aptQ.isLoading
	const aptUnavailable = !aptLoading && (aptQ.isError || !apt)
	const sessionReturnPath = appointmentSessionReturnPath({
		appointmentId,
		appointment: apt,
		isEnp: role === "enp",
		fromIenSign: true,
	}) as Route
	// Principals and witnesses return to the appointment page, the ENP to the IEN session.
	const sessionReturnLabel = role === "enp" ? "Back to IEN session" : "Back to appointment"

	// Links without `documentFileId` (e.g. the hybrid client's "Open signing link" button):
	// pick the viewer's document, then reopen this page with it in the query string.
	// Hybrid, plus the pure in-person booking client's own "Join session" link (principal
	// role): pure IEN QuickSign guests keep the waiting card until a link with `documentFileId`
	// is used.
	const isInPersonIenBookingClient = Boolean(
		apt && role === "principal" && viewerIsInPersonIenBookingClient(apt, userId)
	)
	const needsDefaultDocument = Boolean(
		!documentFileId &&
		userId &&
		apt &&
		((apt.sessionMode === "hybrid" && role !== "enp" && appointmentSupportsIenSigning(apt)) ||
			(isInPersonIenBookingClient && appointmentSupportsIenSigning(apt)))
	)
	const isHybridIenBookingClient = Boolean(
		apt && role === "principal" && viewerIsHybridIenBookingClient(apt, userId)
	)
	// An invited in-person guest on a hybrid booking (not the booking client). The server accepts
	// their attestation only once the notary lists them as a signer on the document, so they
	// sign assigned documents only and wait on the assignment otherwise.
	const isIenGuestInvitee = Boolean(apt && role !== "enp" && viewerIsHybridIenGuestInvitee(apt))
	// The oldest-attachment fallback is the booking client's alone: the server already treats
	// them as the principal before any assignment, and a guest would hit a refused attestation.
	const allowHybridDocumentFallback = isHybridIenBookingClient
	const pendingIenQ = usePendingPrincipalIenQuicksignQuery({ enabled: needsDefaultDocument })
	const defaultDocAttachmentsQ = useAppointmentAttachmentsQuery(appointmentId, {
		enabled: needsDefaultDocument,
		refetchIntervalMs:
			needsDefaultDocument && isIenGuestInvitee ? SIGNER_ASSIGNMENT_POLL_MS : false,
	})
	// The pending-IEN list covers QuickSign appointments only; a guest on a standard hybrid
	// booking is found on the documents' own signer lists, re-read until they appear.
	const guestDocumentIds = React.useMemo(
		() =>
			attachmentIdsOldestFirst(
				(defaultDocAttachmentsQ.data as
					| { fileObjectId?: string | null; linkedAt?: string | null }[]
					| undefined) ?? []
			),
		[defaultDocAttachmentsQ.data]
	)
	const guestAssignedDocs = useViewerAssignedMeetingDocuments({
		appointmentId,
		documentIds: guestDocumentIds,
		userId,
		enabled: needsDefaultDocument && isIenGuestInvitee,
	})
	const defaultDocumentLoading =
		needsDefaultDocument &&
		(pendingIenQ.isLoading ||
			defaultDocAttachmentsQ.isLoading ||
			(isIenGuestInvitee && guestAssignedDocs.loading))
	const defaultDocumentFileId = React.useMemo(() => {
		if (!needsDefaultDocument) return null
		const assigned = (pendingIenQ.data?.items ?? [])
			.filter(item => item.appointmentId === appointmentId && item.signerRole === role)
			.map(item => item.documentFileId)
		if (isIenGuestInvitee) {
			// Their first document still to sign, else the first one they are on.
			return [...assigned, ...guestAssignedDocs.documentIds][0] ?? null
		}
		return resolveDefaultIenSignDocumentFileId({
			isHybridIenBookingClient,
			// The in-person booking client only gets a document already assigned to them, never the
			// oldest-attachment fallback (the server refuses an unassigned attestation).
			allowAppointmentDocumentFallback:
				allowHybridDocumentFallback || (isInPersonIenBookingClient && assigned.length > 0),
			assignedDocumentFileIds: assigned,
			attachments:
				(defaultDocAttachmentsQ.data as
					| { fileObjectId?: string | null; linkedAt?: string | null }[]
					| undefined) ?? [],
		})
	}, [
		allowHybridDocumentFallback,
		appointmentId,
		defaultDocAttachmentsQ.data,
		isInPersonIenBookingClient,
		guestAssignedDocs.documentIds,
		isHybridIenBookingClient,
		isIenGuestInvitee,
		needsDefaultDocument,
		pendingIenQ.data,
		role,
	])
	React.useEffect(() => {
		if (documentFileId || !defaultDocumentFileId) return
		router.replace(
			buildIenSignHref({ appointmentId, role, documentFileId: defaultDocumentFileId }) as Route
		)
	}, [appointmentId, defaultDocumentFileId, documentFileId, role, router])

	const signerAvailableAt = React.useMemo(() => {
		const slots = apt?.sessionSignerSlots ?? []
		const slotRole = role === "enp" ? "enp" : role
		const match = slots.find(slot => slot.role === slotRole)
		return match?.scheduledAt?.trim() || apt?.scheduledAt || null
	}, [apt?.scheduledAt, apt?.sessionSignerSlots, role])
	const scheduleWindowOpen = React.useMemo(() => {
		if (!signerAvailableAt) return true
		const opens = new Date(signerAvailableAt).getTime() - 15 * 60_000
		if (Number.isNaN(opens)) return true
		return Date.now() >= opens
	}, [signerAvailableAt])
	const attestationResponse = attestationsQ.data as ListIenAttestationsResponse | undefined
	const meetingSignersQ = useListMeetingDocumentSignersQuery(
		appointmentId,
		documentFileId || undefined,
		{
			pollWhileSigning: role !== "principal",
			// A guest who opened a document link before the notary assigned them.
			pollUntilSignerUserId: isIenGuestInvitee ? userId : null,
		}
	)
	const meetingSignerResult = meetingSignersQ.data as ListMeetingDocumentSignersResult | undefined
	// The document's principals pick the "individual" or "multiple" template. Wait for the
	// signers so the editable text is not swapped under the ENP once they load.
	const attestationSignerCount = attestationSignerCountFromSigners(meetingSignerResult?.signers)
	const attestationPreviewQ = usePreviewAppointmentIenAttestationQuery(
		appointmentId,
		documentFileId,
		role,
		{
			enabled: Boolean(userId && documentFileId) && !meetingSignersQ.isPending,
			signerCount: attestationSignerCount,
		}
	)
	const isQsignSigning = isQsignSigningProvider(meetingSignerResult?.signingProvider)
	const signingProviderKnown = !meetingSignersQ.isPending || meetingSignerResult !== undefined
	const assignedMeetingSigner = userId
		? meetingSignerResult?.signers?.find(s => s.userId === userId)
		: undefined
	// The acknowledgment is offered to a guest only once this document lists them.
	const guestAssignmentLoading = Boolean(
		isIenGuestInvitee && documentFileId && meetingSignersQ.isPending
	)
	const guestAwaitingAssignment = Boolean(
		isIenGuestInvitee && documentFileId && !meetingSignersQ.isPending && !assignedMeetingSigner
	)
	// A principal or witness who already completed this document: the server refuses any
	// further change, so never reopen the editable ceremony (Redo, terms, Complete) for them.
	// Pre-signed parties keep their attestation / notarial book flow below.
	const viewerFinishedSigning =
		role !== "enp" &&
		attestationResponse?.signingMode !== "pre_signed" &&
		assignedMeetingSigner?.status === "signed"
	// Pure pre-signed viewers only attest here. Mixed to-sign parties continue to DocOnChain.
	const preSignedViewerStatusPending =
		role !== "enp" &&
		attestationResponse?.signingMode === "pre_signed" &&
		(meetingSignersQ.isLoading || meetingSignersQ.isPending) &&
		!assignedMeetingSigner
	const isUnassignedPreSignedUploader = Boolean(
		role === "principal" &&
		userId &&
		apt?.clientId === userId &&
		attestationResponse?.signingMode === "pre_signed" &&
		!assignedMeetingSigner
	)
	const isPreSignedParty = ienSignViewerIsPreSignedParty({
		role,
		signingMode: attestationResponse?.signingMode,
		assignedSigner: assignedMeetingSigner,
		isUnassignedPreSignedUploader,
	})
	const fallbackAttestationText = React.useMemo(() => {
		if (!apt) return ""
		const signers = (meetingSignersQ.data as ListMeetingDocumentSignersResult | undefined)?.signers
		const assignedAppearance = userId
			? signers?.find(s => s.userId === userId)?.appearanceMode
			: undefined
		const appearanceMode =
			assignedAppearance === "in_person" || assignedAppearance === "remote"
				? assignedAppearance
				: apt.sessionMode === "hybrid"
					? defaultSignerAppearance({
							sessionMode: "hybrid",
							isAppointmentClient: Boolean(userId && apt.clientId === userId),
							isEnp: role === "enp" || Boolean(userId && apt.enpId === userId),
							clientPreferredAppearance: apt.clientAppearanceMode,
						})
					: undefined
		const text = notarialAttestationTextFor({
			notarizationType: apt.notarizationType,
			sessionMode: apt.sessionMode,
			role,
			signingMode: attestationResponse?.signingMode ?? "live",
			appearanceMode,
		})
		return (
			text ??
			notarialAttestationTextFor({
				notarizationType: apt.notarizationType,
				sessionMode: apt.sessionMode,
				role,
				signingMode: "live",
				appearanceMode,
			}) ??
			IEN_ATTESTATION_TEXTS[role]
		)
	}, [apt, attestationResponse?.signingMode, meetingSignersQ.data, role, userId])
	const attestationText =
		(attestationPreviewQ.data as { content?: string } | undefined)?.content?.trim() ||
		fallbackAttestationText
	const [attestationDraft, setAttestationDraft] = React.useState(attestationText)
	React.useEffect(() => {
		setAttestationDraft(attestationText)
	}, [attestationText])
	const recordAttestation = useRecordAppointmentIenAttestationMutation()
	const resolveSignUrl = useResolveIenSignUrlMutation()

	/** Checkbox on the presence gate (with liveness + location). Remote flows also use this. */
	const ackStorageKey = React.useMemo(
		() => ienAttestAckStorageKey(appointmentId, documentFileId, role),
		[appointmentId, documentFileId, role]
	)
	const [acknowledged, setAcknowledged] = React.useState(false)
	const [error, setError] = React.useState<string | null>(null)
	const [redirecting, setRedirecting] = React.useState(false)
	const [waitingForPrincipal, setWaitingForPrincipal] = React.useState(false)
	const [showEnpSignConfirm, setShowEnpSignConfirm] = React.useState(false)
	const [confirmingEnpSign, setConfirmingEnpSign] = React.useState(false)
	const [enbModalOpen, setEnbModalOpen] = React.useState(false)
	const [dismissedEnbForLater, setDismissedEnbForLater] = React.useState(false)
	const [signingEnbRequestId, setSigningEnbRequestId] = React.useState<string | null>(null)
	const [enbPresenceVerified, setEnbPresenceVerified] = React.useState(false)
	const [readySignUrl, setReadySignUrl] = React.useState<string | null>(null)
	const [signingInOtherTab, setSigningInOtherTab] = React.useState(false)
	const redirectAttemptedRef = React.useRef(false)
	const presenceGateCompletedRef = React.useRef(false)
	const recordThenRedirectInFlightRef = React.useRef(false)
	const signRecordStartedRef = React.useRef(false)
	const signWatchCleanupRef = React.useRef<(() => void) | null>(null)

	React.useEffect(() => {
		return () => signWatchCleanupRef.current?.()
	}, [])

	React.useEffect(() => {
		setHasHydrated(true)
	}, [])

	// Re-opening the ENP sign link should mint a fresh DocOnChain URL (stale locks caused login redirects).
	React.useEffect(() => {
		if (role !== "enp" || !documentFileId || typeof sessionStorage === "undefined") return
		sessionStorage.removeItem(ienSignRedirectLockKey(appointmentId, documentFileId, role))
	}, [appointmentId, documentFileId, role])

	/**
	 * Parent "Sign as notary" clones sessionStorage into this tab. That pending flag is for the
	 * opener to auto-verify when this tab closes (REN-style). Do not trap the ENP in a confirm
	 * dialog here — closing DocOnChain without finishing must still allow reopening signing.
	 * Signer status itself is driven by DocOnChain webhooks + live markSigned checks.
	 */
	React.useEffect(() => {
		if (role !== "enp" || !documentFileId) return
		clearEnpSignPending(appointmentId, documentFileId)
		setShowEnpSignConfirm(false)
	}, [appointmentId, documentFileId, role])

	const principalHasSigned = React.useMemo(() => {
		const signers = (meetingSignersQ.data as ListMeetingDocumentSignersResult | undefined)?.signers
		return principalsHaveCompletedSigning(signers)
	}, [meetingSignersQ.data])
	const meetingSignersLoadFailed = Boolean(
		role === "witness" && meetingSignersQ.isError && !meetingSignersQ.isLoading
	)

	// IEN path: pure in-person QuickSign, or hybrid when this user was assigned in person.
	// Missing hybrid appearance must not default into the IEN/geofence path (remote guests).
	const assignedAppearance = React.useMemo(() => {
		const signers = (meetingSignersQ.data as ListMeetingDocumentSignersResult | undefined)?.signers
		const assigned = userId ? signers?.find(s => s.userId === userId)?.appearanceMode : undefined
		if (assigned === "in_person" || assigned === "remote") return assigned
		if (!apt || apt.sessionMode !== "hybrid") return undefined
		return defaultSignerAppearance({
			sessionMode: "hybrid",
			isAppointmentClient: Boolean(userId && apt.clientId === userId),
			isEnp: role === "enp" || Boolean(userId && apt.enpId === userId),
			clientPreferredAppearance: apt.clientAppearanceMode,
		})
	}, [apt, meetingSignersQ.data, role, userId])
	const isInPersonQuickSign = Boolean(
		apt &&
			appointmentSupportsIenSigning(apt) &&
			signerUsesIenSigningPath(apt.sessionMode, assignedAppearance)
	)

	// QSign in person: the appointment's ENP signs and seals in the /ien-session modal (presence
	// check + once-per-session notarial certification), so this old page sends them there and
	// records nothing. DocOnChain/other providers and additional ENPs keep this page.
	const viewerIsAppointmentEnp = Boolean(userId && apt?.enpId && apt.enpId === userId)
	const redirectEnpToIenSession = shouldRedirectEnpToIenSession({
		viewerIsAppointmentEnp,
		sessionMode: apt?.sessionMode,
		qsignSigning: signingProviderKnown && isQsignSigning,
		documentFileId,
	})
	const enpIenSessionRedirectPending = Boolean(
		viewerIsAppointmentEnp &&
		apt?.sessionMode === "in_person" &&
		documentFileId &&
		!signingProviderKnown
	)
	const holdForIenSessionRedirect = redirectEnpToIenSession || enpIenSessionRedirectPending
	React.useEffect(() => {
		if (!redirectEnpToIenSession) return
		router.replace(
			buildIenSessionHref({
				appointmentId,
				documentFileId,
				action: IEN_SESSION_ENP_SIGN_ACTION,
			}) as Route
		)
	}, [appointmentId, documentFileId, redirectEnpToIenSession, router])

	const presenceStatusQ = usePresenceStatusQuery(appointmentId, {
		enabled: Boolean(userId && isInPersonQuickSign && !holdForIenSessionRedirect),
	})
	const presenceStatus = presenceStatusQ.data as PresenceStatusResult | undefined
	const presenceGateAlreadyOpen = presenceStatus?.gateOpen === true
	const enpSelfPresenceCaptured = Boolean(
		presenceStatus?.self.livenessPassed && presenceStatus?.self.locationVerified
	)
	const enpPresenceSatisfied =
		presenceGateAlreadyOpen || (role === "enp" && enpSelfPresenceCaptured)

	const returnPath = React.useMemo(() => {
		const params = new URLSearchParams()
		if (documentFileId) params.set("documentFileId", documentFileId)
		params.set("role", role)
		const qs = params.toString()
		return `/appointments/${appointmentId}/ien-sign${qs ? `?${qs}` : ""}`
	}, [appointmentId, documentFileId, role])

	React.useEffect(() => {
		if (!hasHydrated || sessionPending || session?.user?.id) return
		savePostLoginRedirect(returnPath)
		router.replace(`/login?redirect=${encodeURIComponent(returnPath)}` as Route)
	}, [hasHydrated, returnPath, router, session?.user?.id, sessionPending])

	const attestations = attestationResponse?.attestations ?? []

	const userAttested = React.useMemo(() => {
		if (!userId) return false
		return attestations.some(a => a.role === role && a.userId === userId)
	}, [attestations, role, userId])
	const isAttestedPresignedClient = Boolean(
		role === "principal" &&
		userId &&
		apt?.clientId === userId &&
		attestationResponse?.signingMode === "pre_signed" &&
		isPreSignedParty &&
		userAttested
	)
	const enbSigningQ = useMeetingEnbSigningStatusQuery(appointmentId, {
		enabled: isAttestedPresignedClient && apt?.enbSigningStatus === "active",
	})
	const enbSigningData = enbSigningQ.data as MeetingEnbSigningStatus | undefined
	const enbSigningStatus = enbSigningData?.status ?? apt?.enbSigningStatus ?? "not_started"
	const pendingEnbEntries = enbSigningData?.myPending ?? []
	const hasPendingEnbEntries = pendingEnbEntries.length > 0
	const signEnbEntry = useSignMeetingEnbEntryMutation(appointmentId)
	const enbNeedsPresence = Boolean(
		isAttestedPresignedClient &&
		enbSigningData?.myPendingRequiresPresence &&
		hasPendingEnbEntries &&
		!presenceGateAlreadyOpen &&
		!enbPresenceVerified
	)
	const enbModalReady = Boolean(
		isAttestedPresignedClient &&
		enbSigningStatus === "active" &&
		hasPendingEnbEntries &&
		!enbNeedsPresence
	)
	const shouldPollEnbSigningStatus =
		isAttestedPresignedClient &&
		apt?.enbSigningStatus !== "active" &&
		apt?.enbSigningStatus !== "completed"

	React.useEffect(() => {
		if (!presenceGateAlreadyOpen) return
		setEnbPresenceVerified(true)
	}, [presenceGateAlreadyOpen])

	React.useEffect(() => {
		if (!enbModalReady || dismissedEnbForLater) return
		setEnbModalOpen(true)
	}, [dismissedEnbForLater, enbModalReady])

	React.useEffect(() => {
		if (!shouldPollEnbSigningStatus) return
		const intervalId = window.setInterval(() => {
			void aptQ.refetch()
		}, ENB_STATUS_POLL_MS)
		return () => window.clearInterval(intervalId)
	}, [aptQ.refetch, shouldPollEnbSigningStatus])

	// ENP re-confirms the notarial statement on the presence gate; principal/witness can reuse a prior row.
	const enpMustConfirmOnSignPage = role === "enp"
	const attestationSatisfied =
		isInPersonQuickSign && enpMustConfirmOnSignPage ? acknowledged : userAttested || acknowledged

	// Restore checkbox after HyperVerge full-page redirect (sessionStorage only).
	React.useLayoutEffect(() => {
		if (userAttested && !enpMustConfirmOnSignPage) {
			setAcknowledged(true)
			writeIenAttestAck(ackStorageKey, false)
			return
		}
		setAcknowledged(readIenAttestAck(ackStorageKey))
	}, [ackStorageKey, enpMustConfirmOnSignPage, userAttested])

	React.useEffect(() => {
		if (userAttested && !enpMustConfirmOnSignPage) return
		writeIenAttestAck(ackStorageKey, acknowledged)
	}, [ackStorageKey, acknowledged, enpMustConfirmOnSignPage, userAttested])

	const onAcknowledgedChange = React.useCallback(
		(checked: boolean) => {
			setAcknowledged(checked)
			writeIenAttestAck(ackStorageKey, checked)
		},
		[ackStorageKey]
	)

	const recordSignatureSameAsRemote = React.useCallback(async () => {
		if (!documentFileId || signRecordStartedRef.current) return
		signRecordStartedRef.current = true
		signWatchCleanupRef.current?.()
		signWatchCleanupRef.current = null
		try {
			for (let attempt = 0; attempt < SIGN_VERIFY_ATTEMPTS; attempt++) {
				if (attempt > 0) await sleep(SIGN_VERIFY_RETRY_MS)
				try {
					await (orpcClient as any).session.markSignedForCurrentUser({
						meetingId: appointmentId,
						documentId: documentFileId,
					})
					toast.success("Your signature was recorded. The next signer can proceed.")
					router.push(sessionReturnPath)
					return
				} catch (e) {
					const msg = getOrpcMutationErrorMessage(e, "")
					if (/declined this document/i.test(msg)) {
						toast.error(msg)
						setSigningInOtherTab(false)
						return
					}
				}
			}
			signRecordStartedRef.current = false
			setSigningInOtherTab(false)
			toast.info(
				"Signing not finished — your signature was not recorded. Open signing again when you're ready."
			)
		} catch (e) {
			signRecordStartedRef.current = false
			setSigningInOtherTab(false)
			setError(getOrpcMutationErrorMessage(e))
		}
	}, [appointmentId, documentFileId, router, sessionReturnPath])

	const watchSignTab = React.useCallback(
		(tab: Window) => {
			signWatchCleanupRef.current?.()
			const openedAt = Date.now()
			const tick = () => {
				if (signRecordStartedRef.current) return
				if (Date.now() - openedAt < SIGN_TAB_MIN_OPEN_MS) return
				if (!tab.closed) return
				void recordSignatureSameAsRemote()
			}
			const interval = setInterval(tick, SIGN_TAB_POLL_MS)
			const onFocus = () => tick()
			window.addEventListener("focus", onFocus)
			signWatchCleanupRef.current = () => {
				clearInterval(interval)
				window.removeEventListener("focus", onFocus)
			}
		},
		[recordSignatureSameAsRemote]
	)

	const openSignTab = React.useCallback(
		(url: string) => {
			const tab = openDoconchainTab(url)
			if (!tab) {
				setReadySignUrl(url)
				setSigningInOtherTab(false)
				setRedirecting(false)
				redirectAttemptedRef.current = true
				setError("Allow pop-ups for this site, then open signing.")
				return
			}
			setReadySignUrl(null)
			setError(null)
			setRedirecting(false)
			setSigningInOtherTab(true)
			watchSignTab(tab)
		},
		[watchSignTab]
	)

	const redirectToSign = React.useCallback(async () => {
		if (!documentFileId || redirectAttemptedRef.current) return

		const redirectLockKey = ienSignRedirectLockKey(appointmentId, documentFileId, role)
		if (hasActiveIenSignRedirectLock(redirectLockKey)) return

		redirectAttemptedRef.current = true
		if (typeof sessionStorage !== "undefined") {
			sessionStorage.setItem(redirectLockKey, String(Date.now()))
		}
		setRedirecting(true)
		setError(null)
		try {
			const result = (await resolveSignUrl.mutateAsync({
				id: appointmentId,
				documentFileId,
				role,
			})) as ResolveIenSignUrlResponse
			if (result.signDocumentUrl) {
				openSignTab(result.signDocumentUrl)
				return
			}
			if (result.attestationRequired) {
				redirectAttemptedRef.current = false
				if (typeof sessionStorage !== "undefined") {
					sessionStorage.removeItem(redirectLockKey)
				}
				setRedirecting(false)
				return
			}
			setError("Signing link is not available yet. Please try again in a moment.")
			redirectAttemptedRef.current = false
			if (typeof sessionStorage !== "undefined") {
				sessionStorage.removeItem(redirectLockKey)
			}
			setRedirecting(false)
		} catch (e) {
			setError(getOrpcMutationErrorMessage(e))
			redirectAttemptedRef.current = false
			if (typeof sessionStorage !== "undefined") {
				sessionStorage.removeItem(redirectLockKey)
			}
			setRedirecting(false)
		}
	}, [appointmentId, documentFileId, openSignTab, resolveSignUrl, role])

	const handlePresenceGateOpen = React.useCallback(() => {
		if (holdForIenSessionRedirect) return
		if (redirectAttemptedRef.current || presenceGateCompletedRef.current) return
		presenceGateCompletedRef.current = true
		if (isQsignSigning) {
			setQsignReady(true)
			return
		}
		void redirectToSign()
	}, [holdForIenSessionRedirect, isQsignSigning, redirectToSign])

	const ensureAttestationRecorded = React.useCallback(async (): Promise<boolean> => {
		// Never record an ENP attestation here for a document sealed from /ien-session.
		if (holdForIenSessionRedirect) return false
		if (userAttested && !enpMustConfirmOnSignPage) return true
		if (!documentFileId) return false
		try {
			await recordAttestation.mutateAsync({
				id: appointmentId,
				documentFileId,
				role,
				acknowledged: true,
				acknowledgmentText: role === "enp" ? attestationDraft.trim() || undefined : undefined,
				signerCount: attestationSignerCount,
			})
			writeIenAttestAck(ackStorageKey, false)
			await attestationsQ.refetch()
			return true
		} catch (e) {
			setError(getOrpcMutationErrorMessage(e))
			return false
		}
	}, [
		ackStorageKey,
		appointmentId,
		attestationSignerCount,
		attestationsQ,
		documentFileId,
		enpMustConfirmOnSignPage,
		holdForIenSessionRedirect,
		recordAttestation,
		role,
		attestationDraft,
		userAttested,
	])

	const handleSignEnbEntry = React.useCallback(
		async (requestId: string, acknowledgment: string, signatureImageData: string | undefined) => {
			setSigningEnbRequestId(requestId)
			try {
				const result = await signEnbEntry.mutateAsync({
					requestId,
					signatureAcknowledgment: acknowledgment,
					signatureImageData,
				})
				if (result.status.myPending.length === 0) {
					setEnbModalOpen(false)
					setDismissedEnbForLater(false)
					toast.success("Your notarial book signature has been recorded.")
				}
			} catch (e) {
				toast.error(getOrpcMutationErrorMessage(e, "Could not sign the notarial book entry."))
			} finally {
				setSigningEnbRequestId(null)
			}
		},
		[signEnbEntry]
	)

	React.useEffect(() => {
		if (!waitingForPrincipal || role !== "witness") return
		if (principalHasSigned) setWaitingForPrincipal(false)
	}, [waitingForPrincipal, role, principalHasSigned])

	const recordThenRedirect = React.useCallback(async () => {
		if (redirectAttemptedRef.current || recordThenRedirectInFlightRef.current) return
		recordThenRedirectInFlightRef.current = true
		try {
			const ok = await ensureAttestationRecorded()
			if (!ok) return
			if (isQsignSigning) {
				setQsignReady(true)
				return
			}
			await redirectToSign()
		} finally {
			recordThenRedirectInFlightRef.current = false
		}
	}, [ensureAttestationRecorded, isQsignSigning, redirectToSign])

	React.useEffect(() => {
		if (!userId || !documentFileId || !apt) return
		if (holdForIenSessionRedirect) return
		if (viewerFinishedSigning) return
		if (guestAssignmentLoading || guestAwaitingAssignment) return
		if (error) return
		if (attestationsQ.isPending) return
		if (!signingProviderKnown) return
		if (preSignedViewerStatusPending || isPreSignedParty) return
		if (!isInPersonQuickSign) {
			if (isQsignSigning) return
			if (!attestationSatisfied) return
			// Must persist attestation before resolveSignUrl; otherwise the backend
			// returns attestationRequired and the Continue-to-sign card reappears.
			void recordThenRedirect()
			return
		}
		if (role === "witness") {
			if (meetingSignersQ.isLoading) return
			if (meetingSignersQ.isError) {
				setWaitingForPrincipal(false)
				return
			}
			if (!principalHasSigned) {
				setWaitingForPrincipal(true)
				return
			}
		}
		setWaitingForPrincipal(false)
		if (presenceGateCompletedRef.current || redirectAttemptedRef.current) return
		// Reuse an existing participant attestation when presence is already verified. A
		// location pass alone must never count as acknowledgment; new acknowledgments are
		// explicitly checked and saved from the page below.
		if (enpPresenceSatisfied && role !== "enp" && userAttested) {
			presenceGateCompletedRef.current = true
			void recordThenRedirect()
		}
	}, [
		apt,
		attestationSatisfied,
		attestationsQ.isPending,
		documentFileId,
		error,
		enpPresenceSatisfied,
		guestAssignmentLoading,
		guestAwaitingAssignment,
		holdForIenSessionRedirect,
		isInPersonQuickSign,
		isPreSignedParty,
		isQsignSigning,
		preSignedViewerStatusPending,
		signingProviderKnown,
		meetingSignersQ.isError,
		meetingSignersQ.isLoading,
		principalHasSigned,
		recordThenRedirect,
		role,
		userAttested,
		userId,
		viewerFinishedSigning,
	])

	// An ENP link (role=enp) usually ends on /ien-session: say so while the redirect is decided.
	const pendingLabel = role === "enp" && documentFileId ? "Opening the notary session…" : "Loading…"

	if (holdForIenSessionRedirect) {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
				<Spinner />
				Opening the notary session…
			</div>
		)
	}

	if (!documentFileId) {
		const resolvingDefaultDocument =
			Boolean(defaultDocumentFileId) ||
			defaultDocumentLoading ||
			!hasHydrated ||
			sessionPending ||
			(Boolean(userId) && aptLoading)
		if (resolvingDefaultDocument) {
			return (
				<div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
					<Spinner />
					Loading…
				</div>
			)
		}
		return (
			<WaitingForAssignmentCard
				backLabel={sessionReturnLabel}
				onBack={() => router.push(sessionReturnPath)}
			/>
		)
	}

	if (!hasHydrated || sessionPending) {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
				<Spinner />
				{pendingLabel}
			</div>
		)
	}

	if (!session?.user?.id) {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
				<Spinner />
				Redirecting to sign in…
			</div>
		)
	}

	// Appointment mode drives presence vs ack-only — wait so IEN witnesses never skip the gate.
	if (aptLoading) {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
				<Spinner />
				{pendingLabel}
			</div>
		)
	}

	if (aptUnavailable) {
		return (
			<Card className="mx-auto max-w-lg">
				<CardHeader>
					<CardTitle className="text-base">Could not open signing</CardTitle>
					<CardDescription>
						This signing link could not load the appointment. Ask the ENP to confirm you are
						assigned as a signer, then open the invite again.
					</CardDescription>
				</CardHeader>
				<CardContent>
					<Button
						variant="outline"
						className="w-full"
						onClick={() => router.push(sessionReturnPath)}
					>
						{sessionReturnLabel}
					</Button>
				</CardContent>
			</Card>
		)
	}

	if (apt && isAppointmentTerminalForIenResume(apt.status)) {
		return (
			<Card className="mx-auto max-w-lg">
				<CardHeader>
					<CardTitle className="text-base">Session cancelled</CardTitle>
					<CardDescription>
						This appointment was cancelled, so the IEN signing session is no longer available.
					</CardDescription>
				</CardHeader>
				<CardContent>
					<Button
						variant="outline"
						className="w-full"
						onClick={() => router.push("/appointments" as Route)}
					>
						Back to appointments
					</Button>
				</CardContent>
			</Card>
		)
	}

	if (guestAssignmentLoading) {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
				<Spinner />
				{pendingLabel}
			</div>
		)
	}

	if (guestAwaitingAssignment) {
		return (
			<WaitingForAssignmentCard
				backLabel={sessionReturnLabel}
				onBack={() => router.push(sessionReturnPath)}
			/>
		)
	}

	if (viewerFinishedSigning) {
		const notarized =
			meetingSignerResult?.completed === true ||
			apt?.enbSigningStatus === "completed" ||
			apt?.status === "ended"
		return (
			<Card className="mx-auto max-w-lg">
				<CardHeader>
					<CardTitle className="text-base">
						{notarized ? "Notarization completed" : "Your signature is recorded"}
					</CardTitle>
					<CardDescription>
						{notarized
							? "The notary has completed the notarization of this document. There is nothing left for you to sign."
							: "You already signed this document, so your signature can no longer change. The notary will complete the notarization."}
					</CardDescription>
				</CardHeader>
				<CardContent>
					<Button className="w-full" onClick={() => router.push(sessionReturnPath)}>
						{sessionReturnLabel}
					</Button>
				</CardContent>
			</Card>
		)
	}

	if (signingInOtherTab || readySignUrl) {
		return (
			<Card className="mx-auto max-w-lg">
				<CardHeader>
					<CardTitle className="text-base">
						{signingInOtherTab ? "Finish signing in the other tab" : "Open signing"}
					</CardTitle>
					<CardDescription>
						{signingInOtherTab
							? "When you finish in Blockchain, this page records your signature the same way a remote session does."
							: "Allow pop-ups, then open signing. This page stays here and records your signature when you finish."}
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-3">
					{error ? (
						<p className="text-destructive text-sm" role="alert">
							{error}
						</p>
					) : null}
					{readySignUrl ? (
						<Button
							className="w-full"
							onClick={() => {
								redirectAttemptedRef.current = true
								openSignTab(readySignUrl)
							}}
						>
							Open signing
						</Button>
					) : (
						<div className="text-muted-foreground flex items-center gap-2 text-sm">
							<Spinner />
							Waiting for Blockchain…
						</div>
					)}
				</CardContent>
			</Card>
		)
	}

	if (role !== "enp" && attestationsQ.isPending) {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
				<Spinner />
				Loading…
			</div>
		)
	}

	if (preSignedViewerStatusPending) {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
				<Spinner />
				Loading…
			</div>
		)
	}

	if (isPreSignedParty) {
		const roleLabel = IEN_ATTESTATION_ROLE_LABELS[role]
		const busy = recordAttestation.isPending

		if (userAttested) {
			if (enbNeedsPresence) {
				return (
					<IenPresenceGate
						appointmentId={appointmentId}
						role="principal"
						returnPath={returnPath}
						target="notarial_book"
						completion="manual"
						onGateOpen={() => setEnbPresenceVerified(true)}
						onBack={() => router.push(sessionReturnPath)}
						backLabel={sessionReturnLabel}
					/>
				)
			}

			const enbStatusPending =
				isAttestedPresignedClient && apt?.enbSigningStatus === "active" && enbSigningQ.isPending
			const enbSignatureComplete =
				isAttestedPresignedClient &&
				enbSigningStatus === "active" &&
				!hasPendingEnbEntries &&
				!enbSigningQ.isPending

			return (
				<>
					<Card className="mx-auto max-w-lg">
						<CardHeader>
							<CardTitle className="text-base">
								{enbSignatureComplete ? "Notarial book signature recorded" : "Attestation recorded"}
							</CardTitle>
							<CardDescription>
								{enbSignatureComplete
									? "Your signature is on the notarial book. The ENP can complete the remaining session steps."
									: hasPendingEnbEntries
										? "Your attestation and location check are complete. If you have a saved profile signature, it will be added to the notarial book automatically. Otherwise, sign the entry here."
										: enbStatusPending
											? "Your attestation is recorded. Checking whether the notarial book needs your signature."
											: `Thank you. Your attestation as ${roleLabel.toLowerCase()} has been recorded. The notary can sign and seal the document once every party has attested.`}
							</CardDescription>
						</CardHeader>
						<CardContent className="flex flex-col gap-2">
							{dismissedEnbForLater && hasPendingEnbEntries ? (
								<Button
									className="w-full"
									onClick={() => {
										setDismissedEnbForLater(false)
										setEnbModalOpen(true)
									}}
								>
									Continue ENB signature
								</Button>
							) : null}
							<Button
								variant="outline"
								className="w-full"
								onClick={() => router.push(sessionReturnPath)}
							>
								{sessionReturnLabel}
							</Button>
						</CardContent>
					</Card>
					<EnbSigningModal
						open={enbModalOpen && enbModalReady}
						onOpenChange={open => {
							setEnbModalOpen(open)
							if (!open) setDismissedEnbForLater(true)
						}}
						pending={pendingEnbEntries}
						signingRequestId={signingEnbRequestId}
						attestationRequired={Boolean(
							apt &&
								requiresNotarialAttestation({
									kind: apt.kind,
									sessionMode: apt.sessionMode,
									appearanceMode: assignedAppearance,
								})
						)}
						notarizationType={apt?.notarizationType ?? "acknowledgment"}
						sessionMode={apt?.sessionMode ?? "in_person"}
						autoSignSavedSignature
						onSign={handleSignEnbEntry}
					/>
				</>
			)
		}

		if (isInPersonQuickSign) {
			return (
				<>
					<IenPresenceGate
						appointmentId={appointmentId}
						role={role}
						returnPath={returnPath}
						completion="manual"
						attestation={{
							role,
							notarizationType: apt?.notarizationType ?? "acknowledgment",
							attestationText,
							acknowledged,
							onAcknowledgedChange,
							alreadyRecorded: false,
							disabled: busy,
						}}
						onBeforeGateOpen={async () => {
							setError(null)
							return ensureAttestationRecorded()
						}}
						onGateOpen={() => {}}
						onBack={() => router.push(sessionReturnPath)}
						backLabel={sessionReturnLabel}
					/>
					{error ? (
						<p className="text-destructive mx-auto mt-2 max-w-lg text-center text-sm" role="alert">
							{error}
						</p>
					) : null}
				</>
			)
		}

		return (
			<Card className="mx-auto max-w-lg">
				<CardHeader>
					<CardTitle className="text-base">Attest before notarization</CardTitle>
					<CardDescription>
						As the {roleLabel.toLowerCase()}, read and confirm the notarial statement below, then
						click Done. The notary can only sign after every party has attested.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4">
					<IenAttestationPrompt
						role={role}
						notarizationType={apt?.notarizationType ?? "acknowledgment"}
						attestationText={attestationText}
						acknowledged={acknowledged}
						onAcknowledgedChange={onAcknowledgedChange}
						disabled={busy}
					/>

					{error ? (
						<p className="text-destructive text-sm" role="alert">
							{error}
						</p>
					) : null}

					<Button
						className="w-full"
						disabled={!acknowledged || busy}
						onClick={() => {
							setError(null)
							void ensureAttestationRecorded()
						}}
					>
						{busy && <Spinner className="mr-2" />}
						Done
					</Button>
				</CardContent>
			</Card>
		)
	}

	async function handleConfirmEnpSignDone() {
		if (!documentFileId) return
		setConfirmingEnpSign(true)
		try {
			await (orpcClient as any).session.markSignedForCurrentUser({
				meetingId: appointmentId,
				documentId: documentFileId,
			})
			clearEnpSignPending(appointmentId, documentFileId)
			setShowEnpSignConfirm(false)
			router.push(sessionReturnPath)
		} catch (e) {
			const msg = getOrpcMutationErrorMessage(e, "Could not update your signature status.")
			clearEnpSignPending(appointmentId, documentFileId)
			setShowEnpSignConfirm(false)
			redirectAttemptedRef.current = false
			if (/does not show your signature yet|not finished/i.test(msg)) {
				toast.info(
					"Signing not finished — your notary seal was not recorded. Open signing again when you're ready."
				)
			} else {
				toast.error(msg)
			}
		} finally {
			setConfirmingEnpSign(false)
		}
	}

	function handleCancelEnpSignConfirm() {
		clearEnpSignPending(appointmentId, documentFileId)
		setShowEnpSignConfirm(false)
		redirectAttemptedRef.current = false
		toast.info(
			"Signing not finished — your notary seal was not recorded. Open signing again when you're ready."
		)
	}

	if (role === "enp" && showEnpSignConfirm) {
		return (
			<>
				<Card className="mx-auto max-w-lg">
					<CardHeader>
						<CardTitle className="text-base">Confirm notary signing</CardTitle>
						<CardDescription>
							If you finished signing in Blockchain, confirm below to record your notary signature
							and return to the session.
						</CardDescription>
					</CardHeader>
					<CardContent>
						<Button
							variant="outline"
							className="w-full"
							onClick={() => router.push(sessionReturnPath)}
						>
							{sessionReturnLabel}
						</Button>
					</CardContent>
				</Card>
				<SignConfirmDialog
					open={showEnpSignConfirm}
					onOpenChange={open => {
						setShowEnpSignConfirm(open)
						if (!open && !confirmingEnpSign) {
							clearEnpSignPending(appointmentId, documentFileId)
							redirectAttemptedRef.current = false
						}
					}}
					documentName={null}
					isConfirming={confirmingEnpSign}
					onConfirm={() => void handleConfirmEnpSignDone()}
					onCancel={handleCancelEnpSignConfirm}
				/>
			</>
		)
	}

	if (role === "enp" && error && attestationSatisfied) {
		return (
			<Card className="mx-auto max-w-lg">
				<CardHeader>
					<CardTitle className="text-base">Could not open notary signing</CardTitle>
					<CardDescription>{error}</CardDescription>
				</CardHeader>
				<CardContent className="flex flex-col gap-2">
					<Button
						onClick={() => {
							redirectAttemptedRef.current = false
							presenceGateCompletedRef.current = false
							if (typeof sessionStorage !== "undefined") {
								sessionStorage.removeItem(
									ienSignRedirectLockKey(appointmentId, documentFileId, role)
								)
							}
							setError(null)
							setRedirecting(false)
							if (isQsignSigning) {
								setQsignReady(true)
								return
							}
							void redirectToSign()
						}}
					>
						Try again
					</Button>
					<Button variant="outline" onClick={() => router.push(sessionReturnPath)}>
						{sessionReturnLabel}
					</Button>
				</CardContent>
			</Card>
		)
	}

	if (meetingSignersLoadFailed) {
		const detail = getOrpcMutationErrorMessage(
			meetingSignersQ.error,
			"We could not check whether the principal has finished signing."
		)
		return (
			<Card className="mx-auto max-w-lg">
				<CardHeader>
					<CardTitle className="text-base">Could not load signing status</CardTitle>
					<CardDescription>
						Confirm you are signed in with the email from your witness invite, then try again.
					</CardDescription>
				</CardHeader>
				<CardContent className="flex flex-col gap-2">
					<p className="text-destructive text-sm">{detail}</p>
					<Button
						onClick={() => {
							void meetingSignersQ.refetch()
						}}
					>
						Retry
					</Button>
					<Button variant="outline" onClick={() => router.push(sessionReturnPath)}>
						{sessionReturnLabel}
					</Button>
				</CardContent>
			</Card>
		)
	}

	if (waitingForPrincipal) {
		return (
			<Card className="mx-auto max-w-lg">
				<CardHeader>
					<CardTitle className="text-base">Waiting for principal</CardTitle>
					<CardDescription>
						The principal must sign first. After they finish, you will verify your presence and
						complete your witness signature.
					</CardDescription>
				</CardHeader>
				<CardContent>
					<div className="text-muted-foreground flex items-center justify-center gap-2 py-4 text-sm">
						<Spinner />
						Waiting for principal to sign…
					</div>
				</CardContent>
			</Card>
		)
	}

	if (!scheduleWindowOpen && signerAvailableAt) {
		const availableLabel = (() => {
			try {
				return format(parseISO(signerAvailableAt), "MMM d, yyyy · h:mm a")
			} catch {
				return signerAvailableAt
			}
		})()
		return (
			<Card className="mx-auto max-w-lg">
				<CardHeader>
					<CardTitle className="text-base">Signing not available yet</CardTitle>
					<CardDescription>
						Your signing window opens at the scheduled time. Available at {availableLabel}.
					</CardDescription>
				</CardHeader>
				<CardContent>
					<Button variant="outline" className="w-full" disabled>
						Continue to sign
					</Button>
					<Button
						variant="ghost"
						className="mt-2 w-full"
						onClick={() => router.push(sessionReturnPath)}
					>
						{sessionReturnLabel}
					</Button>
				</CardContent>
			</Card>
		)
	}

	if (
		isQsignSigning &&
		userId &&
		documentFileId &&
		!isPreSignedParty &&
		(qsignReady || (!isInPersonQuickSign && attestationSatisfied))
	) {
		const otherPending = (meetingSignerResult?.signers ?? []).some(
			signer => signer.role !== "notary" && signer.status !== "signed"
		)
		return (
			// Bounded height + fill, like the meeting and ENP signing pages: the PDF pane scrolls
			// inside the viewport and keeps its zoom bar in view. Without a bounded parent the
			// pane grew past the screen and clipped the document and its zoom controls.
			<div className="flex h-[calc(100dvh-3rem)] min-h-[28rem] flex-col">
				<QsignSignerCeremony
					scope={{
						kind: "meeting",
						appointmentId,
						documentFileObjectId: documentFileId,
					}}
					signer={{
						id: userId,
						name: session?.user?.name?.trim() || "Signer",
						role,
					}}
					fieldOwnerId={userId}
					otherSignersPending={role === "enp" && otherPending}
					onPoll={() => {
						void meetingSignersQ.refetch()
					}}
					onClose={() => router.push(sessionReturnPath)}
					closeLabel={sessionReturnLabel}
					fill
					onCompleted={() => router.push(sessionReturnPath)}
				/>
			</div>
		)
	}

	if (attestationsQ.isPending && !attestationSatisfied) {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
				<Spinner />
				Loading…
			</div>
		)
	}

	if (redirecting) {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
				<Spinner />
				{role === "enp" ? "Opening notary signing…" : "Opening document signing…"}
			</div>
		)
	}

	// In-person QuickSign: acknowledgment is explicit and persisted before signing, even when
	// today's location check was completed earlier in the session.
	if (isInPersonQuickSign) {
		if (!enpPresenceSatisfied) {
			return (
				<>
					<IenPresenceGate
						appointmentId={appointmentId}
						role={role}
						returnPath={returnPath}
						attestation={{
							role,
							notarizationType: apt?.notarizationType ?? "acknowledgment",
							attestationText,
							acknowledged: enpMustConfirmOnSignPage ? acknowledged : userAttested || acknowledged,
							onAcknowledgedChange,
							alreadyRecorded: enpMustConfirmOnSignPage ? false : userAttested,
							editable: role === "enp",
							editableText: role === "enp" ? attestationDraft : undefined,
							onEditableTextChange: role === "enp" ? setAttestationDraft : undefined,
							disabled: recordAttestation.isPending || resolveSignUrl.isPending,
						}}
						onBeforeGateOpen={ensureAttestationRecorded}
						onGateOpen={() => {
							void handlePresenceGateOpen()
						}}
						onBack={() => router.push(sessionReturnPath)}
						backLabel={sessionReturnLabel}
					/>
					{error ? (
						<p className="text-destructive mx-auto mt-2 max-w-lg text-center text-sm" role="alert">
							{error}
						</p>
					) : null}
				</>
			)
		}
		if (enpMustConfirmOnSignPage || !userAttested) {
			const roleLabel = IEN_ATTESTATION_ROLE_LABELS[role]
			const busy = recordAttestation.isPending || resolveSignUrl.isPending || redirecting
			return (
				<Card className="mx-auto max-w-lg">
					<CardHeader>
						<CardTitle className="text-base">Acknowledge before signing</CardTitle>
						<CardDescription>
							Your in-person location check is complete. As the {roleLabel.toLowerCase()}, confirm
							the notarial statement before signing this document.
						</CardDescription>
					</CardHeader>
					<CardContent className="space-y-4">
						<IenAttestationPrompt
							role={role}
							notarizationType={apt?.notarizationType ?? "acknowledgment"}
							attestationText={attestationText}
							editable={role === "enp"}
							editableText={role === "enp" ? attestationDraft : undefined}
							onEditableTextChange={role === "enp" ? setAttestationDraft : undefined}
							acknowledged={acknowledged}
							onAcknowledgedChange={onAcknowledgedChange}
							disabled={busy}
						/>
						{error ? (
							<p className="text-destructive text-sm" role="alert">
								{error}
							</p>
						) : null}
						<Button
							className="w-full"
							disabled={!acknowledged || busy}
							onClick={() => {
								presenceGateCompletedRef.current = true
								void recordThenRedirect()
							}}
						>
							{busy && <Spinner className="mr-2" />}
							Continue to sign
						</Button>
					</CardContent>
				</Card>
			)
		}

		return (
			<div className="mx-auto flex max-w-lg flex-col items-center gap-3 py-12 text-center">
				<div className="text-muted-foreground flex items-center justify-center gap-2 text-sm">
					<Spinner />
					Opening document signing…
				</div>
				{error ? (
					<>
						<p className="text-destructive text-sm" role="alert">
							{error}
						</p>
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={() => {
								redirectAttemptedRef.current = false
								presenceGateCompletedRef.current = false
								setError(null)
								void recordThenRedirect()
							}}
						>
							Try again
						</Button>
					</>
				) : null}
				<Button
					type="button"
					variant="ghost"
					size="sm"
					onClick={() => router.push(sessionReturnPath)}
				>
					{sessionReturnLabel}
				</Button>
			</div>
		)
	}

	const roleLabel = IEN_ATTESTATION_ROLE_LABELS[role]
	const busy = recordAttestation.isPending || resolveSignUrl.isPending || redirecting

	// Remote / non–in-person: acknowledgment only (no presence gate).
	// Checkbox auto-opens signing after record; keep a backup Continue control if auto-redirect stalls.
	return (
		<Card className="mx-auto max-w-lg">
			<CardHeader>
				<CardTitle className="text-base">Acknowledge before signing</CardTitle>
				<CardDescription>
					As the {roleLabel.toLowerCase()}, confirm the notarial statement below before opening the
					document for electronic signing.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				<IenAttestationPrompt
					role={role}
					notarizationType={apt?.notarizationType ?? "acknowledgment"}
					attestationText={attestationText}
					editable={role === "enp"}
					editableText={role === "enp" ? attestationDraft : undefined}
					onEditableTextChange={role === "enp" ? setAttestationDraft : undefined}
					acknowledged={acknowledged}
					onAcknowledgedChange={onAcknowledgedChange}
					disabled={busy}
				/>

				{error ? (
					<p className="text-destructive text-sm" role="alert">
						{error}
					</p>
				) : null}

				{acknowledged && busy ? (
					<div className="text-muted-foreground flex items-center justify-center gap-2 py-2 text-sm">
						<Spinner />
						Opening document signing…
					</div>
				) : null}

				{acknowledged ? (
					<Button
						className="w-full"
						disabled={busy}
						onClick={() => {
							redirectAttemptedRef.current = false
							setError(null)
							void recordThenRedirect()
						}}
					>
						{busy && <Spinner className="mr-2" />}
						{error ? "Try again" : "Continue to sign"}
					</Button>
				) : null}

				<Button
					variant="outline"
					className="w-full"
					disabled={busy}
					onClick={() => router.push(sessionReturnPath)}
				>
					{sessionReturnLabel}
				</Button>
			</CardContent>
		</Card>
	)
}
