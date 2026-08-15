"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"

import {
	notarialAttestationTextFor,
	type Appointment,
	type IenAttestationRole,
	type ListIenAttestationsResponse,
	type ListMeetingDocumentSignersResult,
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
import { useAppointmentQuery, usePendingPrincipalIenQuicksignQuery } from "@/features/appointments/api/appointments.hooks"
import {
	useListAppointmentIenAttestationsQuery,
	useRecordAppointmentIenAttestationMutation,
	useResolveIenSignUrlMutation,
} from "@/features/appointments/api/ien-attestation.hooks"
import {
	useAppointmentAttachmentsQuery,
	useListMeetingDocumentSignersQuery,
} from "@/features/appointments/api/meeting.hooks"
import { usePresenceStatusQuery } from "@/features/appointments/api/session-presence.hooks"
import {
	clearEnpSignPending,
	ienEnpSignPendingStorageKey,
} from "@/features/appointments/api/use-ien-enp-sign-completion"
import { IenAttestationPrompt } from "@/features/appointments/components/ien-attestation-prompt"
import { IenPresenceGate } from "@/features/appointments/components/ien-presence-gate"
import { SignConfirmDialog } from "@/features/appointments/components/meeting/dialogs/sign-confirm-dialog"
import {
	IEN_ATTESTATION_ROLE_LABELS,
	IEN_ATTESTATION_TEXTS,
} from "@/features/appointments/lib/ien-attestation-texts"
import {
	GUEST_SESSION_QUERY_PARAM,
	readGuestInviteTokenFromSearchParams,
} from "@/features/appointments/lib/guest-session-url"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"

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
	const documentFileIdFromUrl = searchParams.get("documentFileId")?.trim() ?? ""
	const role = parseRole(searchParams.get("role"))
	const guestInviteToken = readGuestInviteTokenFromSearchParams(searchParams)

	const { data: session, isPending: sessionPending } = authClient.useSession()
	const userId = session?.user?.id

	const pendingIenQ = usePendingPrincipalIenQuicksignQuery({
		enabled: Boolean(userId && !documentFileIdFromUrl),
	})
	const attachmentsQ = useAppointmentAttachmentsQuery(appointmentId, {
		enabled: Boolean(userId && !documentFileIdFromUrl),
	})

	const resolvedDocumentFileId = React.useMemo(() => {
		if (documentFileIdFromUrl) return documentFileIdFromUrl
		const pending = pendingIenQ.data?.items?.find(item => item.appointmentId === appointmentId)
		if (pending?.documentFileId) return pending.documentFileId
		const attachments = attachmentsQ.data as { fileObjectId?: string }[] | undefined
		const first = attachments?.find(a => Boolean(a.fileObjectId?.trim()))
		return first?.fileObjectId?.trim() ?? ""
	}, [
		appointmentId,
		attachmentsQ.data,
		documentFileIdFromUrl,
		pendingIenQ.data?.items,
	])

	const documentFileId = resolvedDocumentFileId
	const resolvingDocument =
		Boolean(userId) &&
		!documentFileIdFromUrl &&
		(pendingIenQ.isPending || attachmentsQ.isPending)

	React.useEffect(() => {
		if (!documentFileId || documentFileIdFromUrl) return
		const params = new URLSearchParams()
		params.set("documentFileId", documentFileId)
		params.set("role", role)
		if (guestInviteToken) params.set(GUEST_SESSION_QUERY_PARAM, guestInviteToken)
		router.replace(
			`/appointments/${appointmentId}/ien-sign?${params.toString()}` as Route
		)
	}, [
		appointmentId,
		documentFileId,
		documentFileIdFromUrl,
		guestInviteToken,
		role,
		router,
	])

	const attestationsQ = useListAppointmentIenAttestationsQuery(appointmentId, documentFileId, {
		enabled: Boolean(userId && documentFileId),
	})
	const aptQ = useAppointmentQuery(appointmentId)
	const apt = aptQ.data as Appointment | undefined
	const attestationResponse = attestationsQ.data as ListIenAttestationsResponse | undefined
	const attestationText = React.useMemo(() => {
		if (!apt) return ""
		const text = notarialAttestationTextFor({
			notarizationType: apt.notarizationType,
			sessionMode: apt.sessionMode,
			role,
			signingMode: attestationResponse?.signingMode ?? "live",
		})
		return (
			text ??
			notarialAttestationTextFor({
				notarizationType: apt.notarizationType,
				sessionMode: apt.sessionMode,
				role,
				signingMode: "live",
			}) ??
			IEN_ATTESTATION_TEXTS[role]
		)
	}, [apt, attestationResponse?.signingMode, role])
	const recordAttestation = useRecordAppointmentIenAttestationMutation()
	const resolveSignUrl = useResolveIenSignUrlMutation()
	const meetingSignersQ = useListMeetingDocumentSignersQuery(
		role === "principal" ? undefined : appointmentId,
		role === "principal" ? undefined : documentFileId || undefined,
		{ pollWhileSigning: role !== "principal" }
	)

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
	const redirectAttemptedRef = React.useRef(false)
	const presenceGateCompletedRef = React.useRef(false)
	const recordThenRedirectInFlightRef = React.useRef(false)

	// Re-opening the ENP sign link should mint a fresh DocOnChain URL (stale locks caused login redirects).
	React.useEffect(() => {
		if (role !== "enp" || !documentFileId || typeof sessionStorage === "undefined") return
		sessionStorage.removeItem(ienSignRedirectLockKey(appointmentId, documentFileId, role))
	}, [appointmentId, documentFileId, role])

	const notaryHasSigned = React.useMemo(() => {
		const signers = (meetingSignersQ.data as ListMeetingDocumentSignersResult | undefined)?.signers
		const notary = signers?.find(s => s.role === "notary")
		return notary?.status === "signed"
	}, [meetingSignersQ.data])

	React.useEffect(() => {
		if (role !== "enp" || !documentFileId) return
		const pendingKey = ienEnpSignPendingStorageKey(appointmentId, documentFileId)
		const pending = sessionStorage.getItem(pendingKey)
		if (!pending) return
		if (notaryHasSigned) {
			clearEnpSignPending(appointmentId, documentFileId)
			return
		}
		const redirectLockKey = ienSignRedirectLockKey(appointmentId, documentFileId, role)
		if (hasActiveIenSignRedirectLock(redirectLockKey)) return

		redirectAttemptedRef.current = true
		presenceGateCompletedRef.current = true
		setRedirecting(false)
		setShowEnpSignConfirm(true)
	}, [appointmentId, documentFileId, notaryHasSigned, role])

	const principalHasSigned = React.useMemo(() => {
		const signers = (meetingSignersQ.data as ListMeetingDocumentSignersResult | undefined)?.signers
		const principal = signers?.find(s => s.role === "principal")
		return principal?.status === "signed"
	}, [meetingSignersQ.data])

	const hasPrincipalAssigned = React.useMemo(() => {
		const signers = (meetingSignersQ.data as ListMeetingDocumentSignersResult | undefined)?.signers
		return Boolean(signers?.some(s => s.role === "principal"))
	}, [meetingSignersQ.data])

	const isInPersonQuickSign =
		apt?.sessionMode === "in_person" && apt?.kind === "quicksign"
	const myPresenceMode = React.useMemo(() => {
		if (!userId) return null
		const fromRoster = (
			meetingSignersQ.data as ListMeetingDocumentSignersResult | undefined
		)?.signers?.find(s => s.userId === userId)?.presenceMode
		if (fromRoster === "in_person" || fromRoster === "remote") return fromRoster
		return null
	}, [meetingSignersQ.data, userId])
	/**
	 * `/ien-sign` is the office presence path. Show the IEN gate unless the roster
	 * explicitly marks this party as hybrid remote (they should use the video meeting).
	 * Do not wait on appointment.get — office invitees were previously forbidden from
	 * loading the appointment, which incorrectly fell through to ack-only UI.
	 */
	const isHybridRemoteParty = apt?.sessionMode === "hybrid" && myPresenceMode === "remote"
	const isHybridInPersonParty =
		apt?.sessionMode === "hybrid" && myPresenceMode !== "remote"
	const usesIenPresenceGate = Boolean(
		!isHybridRemoteParty &&
			(isInPersonQuickSign ||
				isHybridInPersonParty ||
				Boolean(guestInviteToken) ||
				// Appointment still loading / forbidden before access fix: still office path
				!apt ||
				aptQ.isError)
	)
	const witnessBlockedOnPrincipal =
		role === "witness" && usesIenPresenceGate && !meetingSignersQ.isLoading && !principalHasSigned
	const aptLoading = aptQ.isPending && !apt
	const rosterLoadingForHybridVenue =
		apt?.sessionMode === "hybrid" &&
		!guestInviteToken &&
		meetingSignersQ.isLoading &&
		myPresenceMode == null

	const presenceStatusQ = usePresenceStatusQuery(appointmentId, {
		enabled: Boolean(userId && usesIenPresenceGate),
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
		if (guestInviteToken) params.set(GUEST_SESSION_QUERY_PARAM, guestInviteToken)
		const qs = params.toString()
		return `/appointments/${appointmentId}/ien-sign${qs ? `?${qs}` : ""}`
	}, [appointmentId, documentFileId, guestInviteToken, role])

	React.useEffect(() => {
		if (sessionPending || session?.user?.id) return
		savePostLoginRedirect(returnPath)
		router.replace(`/login?redirect=${encodeURIComponent(returnPath)}` as Route)
	}, [returnPath, router, session?.user?.id, sessionPending])

	const attestations = attestationResponse?.attestations ?? []

	const userAttested = React.useMemo(() => {
		if (!userId) return false
		return attestations.some(a => a.role === role && a.userId === userId)
	}, [attestations, role, userId])

	// ENP re-confirms the notarial statement on the presence gate; principal/witness can reuse a prior row.
	const enpMustConfirmOnSignPage = role === "enp"
	const attestationSatisfied = usesIenPresenceGate
		? // Doc 2+ (presence already open): no second ack screen — auto-record below.
			// First visit: checkbox on the presence gate unlocks liveness + location.
			enpPresenceSatisfied
			? true
			: enpMustConfirmOnSignPage
				? acknowledged
				: userAttested || acknowledged
		: userAttested || acknowledged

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
				if (role === "enp") {
					sessionStorage.setItem(
						ienEnpSignPendingStorageKey(appointmentId, documentFileId),
						String(Date.now())
					)
				}
				window.location.replace(result.signDocumentUrl)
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
	}, [appointmentId, documentFileId, resolveSignUrl, role])

	const handlePresenceGateOpen = React.useCallback(() => {
		if (redirectAttemptedRef.current || presenceGateCompletedRef.current) return
		presenceGateCompletedRef.current = true
		// Witness may finish presence before the principal; hold DocOnChain until their turn.
		if (role === "witness" && !principalHasSigned) {
			setWaitingForPrincipal(true)
			return
		}
		void redirectToSign()
	}, [principalHasSigned, redirectToSign, role])

	const ensureAttestationRecorded = React.useCallback(async (): Promise<boolean> => {
		if (userAttested && !enpMustConfirmOnSignPage) return true
		if (!documentFileId) return false
		try {
			await recordAttestation.mutateAsync({
				id: appointmentId,
				documentFileId,
				role,
				acknowledged: true,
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
		attestationsQ,
		documentFileId,
		enpMustConfirmOnSignPage,
		recordAttestation,
		role,
		userAttested,
	])

	React.useEffect(() => {
		if (!waitingForPrincipal || role !== "witness") return
		if (principalHasSigned) {
			setWaitingForPrincipal(false)
			if (presenceGateAlreadyOpen) {
				void (async () => {
					const ok = await ensureAttestationRecorded()
					if (ok) void redirectToSign()
				})()
				return
			}
		}
	}, [
		ensureAttestationRecorded,
		waitingForPrincipal,
		role,
		principalHasSigned,
		presenceGateAlreadyOpen,
		redirectToSign,
	])

	const recordThenRedirect = React.useCallback(async () => {
		if (redirectAttemptedRef.current || recordThenRedirectInFlightRef.current) return
		recordThenRedirectInFlightRef.current = true
		try {
			const ok = await ensureAttestationRecorded()
			if (!ok) return
			await redirectToSign()
		} finally {
			recordThenRedirectInFlightRef.current = false
		}
	}, [ensureAttestationRecorded, redirectToSign])

	React.useEffect(() => {
		if (!userId || !documentFileId || !apt) return
		if (error) return
		if (attestationsQ.isPending) return
		if (!usesIenPresenceGate) {
			if (!attestationSatisfied) return
			// Must persist attestation before resolveSignUrl; otherwise the backend
			// returns attestationRequired and the Continue-to-sign card reappears.
			void recordThenRedirect()
			return
		}
		if (role === "witness") {
			if (meetingSignersQ.isLoading) return
			setWaitingForPrincipal(!principalHasSigned)
			if (!principalHasSigned) {
				// Stay on presence / waiting UI — do not open DocOnChain yet.
				return
			}
		}
		setWaitingForPrincipal(false)
		if (presenceGateCompletedRef.current || redirectAttemptedRef.current) return
		// Doc 2+: presence already verified — auto-record attestation and open signing.
		if (enpPresenceSatisfied) {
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
		isInPersonQuickSign,
		usesIenPresenceGate,
		meetingSignersQ.isLoading,
		principalHasSigned,
		recordThenRedirect,
		role,
		userId,
	])

	if (sessionPending || !session?.user?.id) {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
				<Spinner />
				Redirecting to sign in…
			</div>
		)
	}

	if (aptLoading || rosterLoadingForHybridVenue) {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
				<Spinner />
				Loading session…
			</div>
		)
	}

	if (resolvingDocument || (!documentFileId && (pendingIenQ.isFetching || attachmentsQ.isFetching))) {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
				<Spinner />
				Preparing your office signing link…
			</div>
		)
	}

	if (!documentFileId) {
		return (
			<Card className="mx-auto max-w-lg">
				<CardHeader>
					<CardTitle className="text-base">Waiting for the document</CardTitle>
					<CardDescription>
						{guestInviteToken
							? "Your office invite is valid. Ask the notary to start the hybrid session and assign you as a signer — then refresh this page or open the signing link from your email again."
							: "This link is missing a document. Open the signing link from your invite email again once the notary assigns you."}
					</CardDescription>
				</CardHeader>
			</Card>
		)
	}

	if (isHybridRemoteParty) {
		return (
			<Card className="mx-auto max-w-lg">
				<CardHeader>
					<CardTitle className="text-base">Video session (REN)</CardTitle>
					<CardDescription>
						You are assigned to join this hybrid act online. Use the video meeting to sign — office
						(IEN) signing is for in-person parties only.
					</CardDescription>
				</CardHeader>
				<CardContent>
					<Button
						className="w-full"
						onClick={() => router.push(`/appointments/${appointmentId}/meeting` as Route)}
					>
						Go to video meeting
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
			router.push(`/appointments/${appointmentId}/meeting` as Route)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not update your signature status."))
		} finally {
			setConfirmingEnpSign(false)
		}
	}

	if (role === "enp" && showEnpSignConfirm) {
		return (
			<>
				<Card className="mx-auto max-w-lg">
					<CardHeader>
						<CardTitle className="text-base">Confirm notary signing</CardTitle>
						<CardDescription>
							If you finished signing in DocOnChain, confirm below to record your notary signature
							and return to the session.
						</CardDescription>
					</CardHeader>
					<CardContent>
						<Button
							variant="outline"
							className="w-full"
							onClick={() => router.push(`/appointments/${appointmentId}/meeting` as Route)}
						>
							Back to session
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
							void redirectToSign()
						}}
					>
						Try again
					</Button>
					<Button
						variant="outline"
						onClick={() => router.push(`/appointments/${appointmentId}/meeting` as Route)}
					>
						Back to session
					</Button>
				</CardContent>
			</Card>
		)
	}

	if (waitingForPrincipal && enpPresenceSatisfied) {
		return (
			<Card className="mx-auto max-w-lg">
				<CardHeader>
					<CardTitle className="text-base">
						{hasPrincipalAssigned ? "Waiting for principal" : "Waiting for signer assignment"}
					</CardTitle>
					<CardDescription>
						{hasPrincipalAssigned
							? "Your presence check is done. The principal must sign first — this page will continue automatically when it is your turn."
							: "Your office invite is ready. Ask the notary to assign signers (including the principal). After the principal signs, this page will continue automatically."}
					</CardDescription>
				</CardHeader>
				<CardContent>
					<div className="text-muted-foreground flex items-center justify-center gap-2 py-4 text-sm">
						<Spinner />
						{hasPrincipalAssigned
							? "Waiting for principal to sign…"
							: "Waiting for the notary to assign signers…"}
					</div>
				</CardContent>
			</Card>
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

	// In-person / hybrid office parties: acknowledgment checkbox sits with liveness + location on the presence gate.
	// Doc 2+ (presence already verified): skip a second ack-only screen; auto-record and open signing.
	if (usesIenPresenceGate) {
		if (!enpPresenceSatisfied) {
			return (
				<>
					{witnessBlockedOnPrincipal ? (
						<Card className="mx-auto mb-4 max-w-lg">
							<CardHeader className="pb-2">
								<CardTitle className="text-base">Office witness — not your turn yet</CardTitle>
								<CardDescription>
									{hasPrincipalAssigned
										? "The principal must sign before you can open the document. Complete your presence check now — signing continues automatically when it is your turn."
										: "Complete your presence check now. Ask the notary to assign signers; after the principal signs, this page continues automatically."}
								</CardDescription>
							</CardHeader>
						</Card>
					) : null}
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
							disabled: recordAttestation.isPending || resolveSignUrl.isPending,
						}}
						onBeforeGateOpen={ensureAttestationRecorded}
						onGateOpen={() => {
							void handlePresenceGateOpen()
						}}
						onBack={() => router.push(`/appointments/${appointmentId}/meeting` as Route)}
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
			<div className="mx-auto flex max-w-lg flex-col items-center gap-3 py-12 text-center">
				<div className="text-muted-foreground flex items-center justify-center gap-2 text-sm">
					<Spinner />
					{role === "enp" ? "Opening notary signing…" : "Opening document signing…"}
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
					onClick={() => router.push(`/appointments/${appointmentId}/meeting` as Route)}
				>
					Back to meeting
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
					onClick={() => router.push(`/appointments/${appointmentId}/meeting` as Route)}
				>
					Back to meeting
				</Button>
			</CardContent>
		</Card>
	)
}
