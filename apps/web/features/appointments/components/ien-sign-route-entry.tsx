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
import { useAppointmentQuery } from "@/features/appointments/api/appointments.hooks"
import {
	useListAppointmentIenAttestationsQuery,
	useRecordAppointmentIenAttestationMutation,
	useResolveIenSignUrlMutation,
} from "@/features/appointments/api/ien-attestation.hooks"
import { useListMeetingDocumentSignersQuery } from "@/features/appointments/api/meeting.hooks"
import { usePresenceStatusQuery } from "@/features/appointments/api/session-presence.hooks"
import {
	clearEnpSignPending,
	ienEnpSignPendingStorageKey,
} from "@/features/appointments/api/use-ien-enp-sign-completion"
import { IenAttestationPrompt } from "@/features/appointments/components/ien-attestation-prompt"
import { IenPresenceGate } from "@/features/appointments/components/ien-presence-gate"
import { SignConfirmDialog } from "@/features/appointments/components/meeting/dialogs/sign-confirm-dialog"
import { IEN_ATTESTATION_ROLE_LABELS } from "@/features/appointments/lib/ien-attestation-texts"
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

/** Survives HyperVerge redirect so the acknowledgment checkbox stays checked. */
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

export function IenSignRouteEntry({ appointmentId }: { appointmentId: string }) {
	const router = useRouter()
	const searchParams = useSearchParams()
	const documentFileId = searchParams.get("documentFileId")?.trim() ?? ""
	const role = parseRole(searchParams.get("role"))

	const { data: session, isPending: sessionPending } = authClient.useSession()
	const userId = session?.user?.id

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
			IEN_ATTESTATION_ROLE_LABELS[role]
		)
	}, [apt, attestationResponse?.signingMode, role])
	const recordAttestation = useRecordAppointmentIenAttestationMutation()
	const resolveSignUrl = useResolveIenSignUrlMutation()
	const meetingSignersQ = useListMeetingDocumentSignersQuery(
		role === "principal" ? undefined : appointmentId,
		role === "principal" ? undefined : documentFileId,
		{ pollWhileSigning: role !== "principal" }
	)

	const ackStorageKey = React.useMemo(
		() => ienAttestAckStorageKey(appointmentId, documentFileId, role),
		[appointmentId, documentFileId, role]
	)
	const [acknowledged, setAcknowledged] = React.useState(false)
	const [error, setError] = React.useState<string | null>(null)
	const [redirecting, setRedirecting] = React.useState(false)
	const [presenceGateRequired, setPresenceGateRequired] = React.useState(false)
	const [waitingForPrincipal, setWaitingForPrincipal] = React.useState(false)
	const [showEnpSignConfirm, setShowEnpSignConfirm] = React.useState(false)
	const [confirmingEnpSign, setConfirmingEnpSign] = React.useState(false)
	const redirectAttemptedRef = React.useRef(false)
	const presenceGateCompletedRef = React.useRef(false)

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

	// In-person QuickSign: all signers (principal, witness, ENP) verify liveness + location at signing time.
	const isInPersonQuickSign = apt?.sessionMode === "in_person" && apt?.kind === "quicksign"

	const presenceStatusQ = usePresenceStatusQuery(appointmentId, {
		enabled: Boolean(userId && isInPersonQuickSign),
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
		if (sessionPending || session?.user?.id) return
		savePostLoginRedirect(returnPath)
		router.replace(`/login?redirect=${encodeURIComponent(returnPath)}` as Route)
	}, [returnPath, router, session?.user?.id, sessionPending])

	const attestations = attestationResponse?.attestations ?? []

	const userAttested = React.useMemo(() => {
		if (!userId) return false
		return attestations.some(a => a.role === role && a.userId === userId)
	}, [attestations, role, userId])

	const attestationSatisfied = role === "enp" || userAttested

	// Restore checkbox after HyperVerge full-page redirect (sessionStorage only).
	React.useLayoutEffect(() => {
		if (userAttested) {
			setAcknowledged(true)
			writeIenAttestAck(ackStorageKey, false)
			return
		}
		setAcknowledged(readIenAttestAck(ackStorageKey))
	}, [ackStorageKey, userAttested])

	React.useEffect(() => {
		if (userAttested) return
		writeIenAttestAck(ackStorageKey, acknowledged)
	}, [ackStorageKey, acknowledged, userAttested])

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
		setPresenceGateRequired(false)
		void redirectToSign()
	}, [redirectToSign])

	const ensureAttestationRecorded = React.useCallback(async (): Promise<boolean> => {
		if (role === "enp" || userAttested) return true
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
			setPresenceGateRequired(true)
		}
	}, [
		ensureAttestationRecorded,
		waitingForPrincipal,
		role,
		principalHasSigned,
		presenceGateAlreadyOpen,
		redirectToSign,
	])

	React.useEffect(() => {
		if (!userId || !documentFileId || !apt) return
		if (error) return
		if (role !== "enp" && attestationsQ.isPending) return
		if (!isInPersonQuickSign) {
			if (!attestationSatisfied) return
			void redirectToSign()
			return
		}
		if (role === "witness") {
			if (meetingSignersQ.isLoading) return
			if (!principalHasSigned) {
				setWaitingForPrincipal(true)
				setPresenceGateRequired(false)
				return
			}
		}
		setWaitingForPrincipal(false)
		if (presenceGateCompletedRef.current || redirectAttemptedRef.current) return
		if (enpPresenceSatisfied && (role === "enp" || attestationSatisfied)) {
			presenceGateCompletedRef.current = true
			setPresenceGateRequired(false)
			void redirectToSign()
			return
		}
		setPresenceGateRequired(true)
	}, [
		apt,
		attestationSatisfied,
		attestationsQ.isPending,
		documentFileId,
		error,
		enpPresenceSatisfied,
		isInPersonQuickSign,
		meetingSignersQ.isLoading,
		principalHasSigned,
		redirectToSign,
		role,
		userId,
	])

	async function handleContinue() {
		if (!documentFileId) {
			setError("This signing link is missing the document reference.")
			return
		}
		setError(null)
		try {
			await recordAttestation.mutateAsync({
				id: appointmentId,
				documentFileId,
				role,
				acknowledged: true,
			})
			redirectAttemptedRef.current = false
			if (isInPersonQuickSign) {
				if (role === "witness") {
					const result = await meetingSignersQ.refetch()
					const signers = (result.data as ListMeetingDocumentSignersResult | undefined)?.signers
					const principal = signers?.find(s => s.role === "principal")
					if (principal?.status !== "signed") {
						setWaitingForPrincipal(true)
						return
					}
				}
				const presence = (await presenceStatusQ.refetch()).data as PresenceStatusResult | undefined
				const gateOk =
					role === "enp"
						? Boolean(
								presence?.gateOpen ||
								(presence?.self.livenessPassed && presence?.self.locationVerified)
							)
						: presence?.gateOpen === true
				if (gateOk) {
					await redirectToSign()
					return
				}
				setPresenceGateRequired(true)
				return
			}
			await redirectToSign()
		} catch (e) {
			setError(getOrpcMutationErrorMessage(e))
		}
	}

	if (!documentFileId) {
		return (
			<Card className="mx-auto max-w-lg">
				<CardHeader>
					<CardTitle className="text-base">Invalid signing link</CardTitle>
					<CardDescription>
						This link is incomplete. Open the signing link from your invite email again.
					</CardDescription>
				</CardHeader>
			</Card>
		)
	}

	if (sessionPending || !session?.user?.id) {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
				<Spinner />
				Redirecting to sign in…
			</div>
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

	if (role === "enp" && error) {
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

	if (role === "enp" && isInPersonQuickSign && presenceGateRequired && !redirecting) {
		return (
			<IenPresenceGate
				appointmentId={appointmentId}
				role={role}
				returnPath={returnPath}
				onGateOpen={() => {
					void handlePresenceGateOpen()
				}}
				onBack={() => router.push(`/appointments/${appointmentId}/meeting` as Route)}
			/>
		)
	}

	if (role === "enp") {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
				<Spinner />
				{redirecting ? "Opening notary signing…" : "Preparing notary signing…"}
			</div>
		)
	}

	if (waitingForPrincipal) {
		return (
			<Card className="mx-auto max-w-lg">
				<CardHeader>
					<CardTitle className="text-base">Waiting for principal</CardTitle>
					<CardDescription>
						The principal must sign first. After they finish, you will acknowledge, verify your
						presence, and complete your witness signature.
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
				Opening document signing…
			</div>
		)
	}

	// In-person QuickSign: acknowledgment + liveness + location on one page.
	if (
		isInPersonQuickSign &&
		(presenceGateRequired || !attestationSatisfied || !enpPresenceSatisfied)
	) {
		return (
			<>
				<IenPresenceGate
					appointmentId={appointmentId}
					role={role}
					returnPath={returnPath}
					attestation={{
						role,
						attestationText,
						acknowledged: userAttested || acknowledged,
						onAcknowledgedChange,
						alreadyRecorded: userAttested,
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

	const roleLabel = IEN_ATTESTATION_ROLE_LABELS[role]
	const busy = recordAttestation.isPending || resolveSignUrl.isPending || redirecting

	// Remote / non–in-person: acknowledgment only (no presence gate).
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
					onClick={() => void handleContinue()}
				>
					{busy && <Spinner className="mr-2" />}
					Continue to sign document
				</Button>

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
