"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter, useSearchParams } from "next/navigation"

import {
	notarialAttestationTextFor,
	type Appointment,
	type IenAttestationRole,
	type ListIenAttestationsResponse,
	type ListMeetingDocumentSignersResult,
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
import { useAppointmentQuery } from "@/features/appointments/api/appointments.hooks"
import {
	useListAppointmentIenAttestationsQuery,
	useRecordAppointmentIenAttestationMutation,
	useResolveIenSignUrlMutation,
} from "@/features/appointments/api/ien-attestation.hooks"
import { useListMeetingDocumentSignersQuery } from "@/features/appointments/api/meeting.hooks"
import { IenAttestationPrompt } from "@/features/appointments/components/ien-attestation-prompt"
import { IenPresenceGate } from "@/features/appointments/components/ien-presence-gate"
import { IEN_ATTESTATION_ROLE_LABELS } from "@/features/appointments/lib/ien-attestation-texts"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"

function parseRole(value: string | null): IenAttestationRole {
	if (value === "enp" || value === "witness" || value === "principal") return value
	return "principal"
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

	const [acknowledged, setAcknowledged] = React.useState(false)
	const [error, setError] = React.useState<string | null>(null)
	const [redirecting, setRedirecting] = React.useState(false)
	const [presenceGateRequired, setPresenceGateRequired] = React.useState(false)
	const [waitingForPrincipal, setWaitingForPrincipal] = React.useState(false)
	const redirectAttemptedRef = React.useRef(false)

	const principalHasSigned = React.useMemo(() => {
		const signers = (meetingSignersQ.data as ListMeetingDocumentSignersResult | undefined)?.signers
		const principal = signers?.find(s => s.role === "principal")
		return principal?.status === "signed"
	}, [meetingSignersQ.data])

	const priorSignersCompleteForEnp = React.useMemo(() => {
		const signers = (meetingSignersQ.data as ListMeetingDocumentSignersResult | undefined)?.signers
		if (!signers?.length) return false
		return signers.filter(s => s.role !== "notary").every(s => s.status === "signed")
	}, [meetingSignersQ.data])

	// In-person QuickSign: each party verifies their own liveness + location when it is their
	// turn to sign. Principal goes first; witnesses and ENP verify only after earlier signers finish.
	const isInPersonQuickSign = apt?.sessionMode === "in_person" && apt?.kind === "quicksign"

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

	const redirectToSign = React.useCallback(async () => {
		if (!documentFileId || redirectAttemptedRef.current) return
		redirectAttemptedRef.current = true
		setRedirecting(true)
		setError(null)
		try {
			const result = (await resolveSignUrl.mutateAsync({
				id: appointmentId,
				documentFileId,
				role,
			})) as ResolveIenSignUrlResponse
			if (result.signDocumentUrl) {
				window.location.assign(result.signDocumentUrl)
				return
			}
			if (result.attestationRequired) {
				redirectAttemptedRef.current = false
				setRedirecting(false)
				return
			}
			setError("Signing link is not available yet. Please try again in a moment.")
			redirectAttemptedRef.current = false
			setRedirecting(false)
		} catch (e) {
			setError(getOrpcMutationErrorMessage(e))
			redirectAttemptedRef.current = false
			setRedirecting(false)
		}
	}, [appointmentId, documentFileId, resolveSignUrl, role])

	const handlePresenceGateOpen = React.useCallback(() => {
		redirectAttemptedRef.current = false
		void redirectToSign()
	}, [redirectToSign])

	React.useEffect(() => {
		if (!waitingForPrincipal || role === "principal") return
		if (role === "witness" && principalHasSigned) {
			setWaitingForPrincipal(false)
			setPresenceGateRequired(true)
			return
		}
		if (role === "enp" && priorSignersCompleteForEnp) {
			setWaitingForPrincipal(false)
			setPresenceGateRequired(true)
		}
	}, [waitingForPrincipal, role, principalHasSigned, priorSignersCompleteForEnp])

	React.useEffect(() => {
		if (!userId || !documentFileId || !userAttested || attestationsQ.isPending) return
		if (!apt) return
		if (!isInPersonQuickSign) {
			void redirectToSign()
			return
		}
		if (role === "witness" || role === "enp") {
			if (meetingSignersQ.isLoading) return
			if (role === "witness" && !principalHasSigned) {
				setWaitingForPrincipal(true)
				setPresenceGateRequired(false)
				return
			}
			if (role === "enp" && !priorSignersCompleteForEnp) {
				setWaitingForPrincipal(true)
				setPresenceGateRequired(false)
				return
			}
		}
		setWaitingForPrincipal(false)
		setPresenceGateRequired(true)
	}, [
		apt,
		attestationsQ.isPending,
		documentFileId,
		isInPersonQuickSign,
		meetingSignersQ.isLoading,
		principalHasSigned,
		priorSignersCompleteForEnp,
		redirectToSign,
		role,
		userAttested,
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
				if (role === "witness" || role === "enp") {
					const result = await meetingSignersQ.refetch()
					const signers = (result.data as ListMeetingDocumentSignersResult | undefined)?.signers
					if (role === "witness") {
						const principal = signers?.find(s => s.role === "principal")
						if (principal?.status !== "signed") {
							setWaitingForPrincipal(true)
							return
						}
					}
					if (role === "enp") {
						const pending = signers?.some(s => s.role !== "notary" && s.status !== "signed")
						if (pending) {
							setWaitingForPrincipal(true)
							return
						}
					}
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

	if (attestationsQ.isPending || (userAttested && redirecting)) {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
				<Spinner />
				{userAttested ? "Opening document signing…" : "Loading…"}
			</div>
		)
	}

	if (presenceGateRequired && !redirecting && !waitingForPrincipal) {
		return (
			<IenPresenceGate
				appointmentId={appointmentId}
				role={role}
				onGateOpen={() => {
					void handlePresenceGateOpen()
				}}
			/>
		)
	}

	if (waitingForPrincipal) {
		const waitingTitle =
			role === "enp" ? "Waiting for signers" : "Waiting for principal"
		const waitingDescription =
			role === "enp"
				? "The principal and any witnesses must sign first. After they finish, you will verify your presence and complete your notary signature."
				: "The principal must sign first. After they finish, you will verify your presence and complete your witness signature."

		return (
			<Card className="mx-auto max-w-lg">
				<CardHeader>
					<CardTitle className="text-base">{waitingTitle}</CardTitle>
					<CardDescription>{waitingDescription}</CardDescription>
				</CardHeader>
				<CardContent>
					<div className="text-muted-foreground flex items-center justify-center gap-2 py-4 text-sm">
						<Spinner />
						{role === "enp" ? "Waiting for earlier signers…" : "Waiting for principal to sign…"}
					</div>
				</CardContent>
			</Card>
		)
	}

	const roleLabel = IEN_ATTESTATION_ROLE_LABELS[role]
	const busy = recordAttestation.isPending || resolveSignUrl.isPending || redirecting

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
					onAcknowledgedChange={setAcknowledged}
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
