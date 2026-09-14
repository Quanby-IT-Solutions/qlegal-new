"use client"

import * as React from "react"

import type {
	IenAttestationRole,
	NotarialAttestationActType,
	PresenceStatusResult,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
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
import { cn } from "@/core/lib/utils"
import { useSessionLivenessStatusQuery } from "@/features/appointments/api/session-liveness.hooks"
import {
	useCapturePresenceMutation,
	usePresenceStatusQuery,
} from "@/features/appointments/api/session-presence.hooks"
import { IenAttestationPrompt } from "@/features/appointments/components/ien-attestation-prompt"
import { LobbyHypervergeLivenessCheck } from "@/features/appointments/components/lobby-hyperverge-liveness-check"
import {
	LobbyLocationBlocker,
	type VerifiedLobbyLocation,
} from "@/features/sessions/components/lobby-location-blocker"

interface IenPresenceGateAttestation {
	role: IenAttestationRole
	notarizationType: NotarialAttestationActType
	attestationText: string
	acknowledged: boolean
	onAcknowledgedChange: (checked: boolean) => void
	/** True when the server already has this user's attestation for the role. */
	alreadyRecorded: boolean
	disabled?: boolean
}

interface IenPresenceGateProps {
	appointmentId: string
	role: IenAttestationRole
	/** Same return URL HyperVerge uses in REN lobby — must be this signing page so callback lands here. */
	returnPath: string
	onGateOpen: () => void
	/**
	 * When set, notarial acknowledgment appears on the same page as liveness + location
	 * (IEN document sign for principal / witness / ENP).
	 */
	attestation?: IenPresenceGateAttestation | null
	/** Persist attestation (and any other prep) before opening DocOnChain. */
	onBeforeGateOpen?: () => Promise<boolean>
	onBack?: () => void
}

interface SessionLivenessStatus {
	isVerified?: boolean
}

function presenceBlockedCopy(
	presence: PresenceStatusResult | undefined,
	role: IenAttestationRole
): string | null {
	if (!presence?.blockedReason) return null
	if (presence.blockedReason === "too_far") {
		const distance = presence.distanceMeters
			? `${presence.distanceMeters}m`
			: `more than ${presence.radiusMeters}m`
		return `You are ${distance} from the ENP signing location. Move within ${presence.radiusMeters}m and retry.`
	}
	if (presence.blockedReason === "counterpart_absent" && role !== "enp") {
		return "The ENP has not set the signing location yet."
	}
	if (presence.blockedReason === "counterpart_stale" && role !== "enp") {
		return "The ENP signing location has expired. Ask the ENP to capture it again."
	}
	if (presence.blockedReason === "self_stale") {
		return "Your location check expired. Retry presence capture."
	}
	return null
}

export function IenPresenceGate({
	appointmentId,
	role,
	returnPath,
	onGateOpen,
	attestation = null,
	onBeforeGateOpen,
	onBack,
}: IenPresenceGateProps) {
	const [livenessVerified, setLivenessVerified] = React.useState(false)
	const [lobbyLocationVerified, setLobbyLocationVerified] = React.useState(false)
	const [verifiedLocation, setVerifiedLocation] = React.useState<VerifiedLobbyLocation | null>(null)
	const [captureError, setCaptureError] = React.useState<string | null>(null)
	const [capturingPresence, setCapturingPresence] = React.useState(false)
	const [preparingOpen, setPreparingOpen] = React.useState(false)

	const capturePresence = useCapturePresenceMutation()
	const captureAttemptedRef = React.useRef(false)
	const gateFiredRef = React.useRef(false)

	const acknowledgmentOk = !attestation || attestation.alreadyRecorded || attestation.acknowledged
	const sessionLivenessQ = useSessionLivenessStatusQuery(appointmentId, undefined, {
		staleTime: 0,
	})
	const sessionLivenessStatus = sessionLivenessQ.data as SessionLivenessStatus | undefined
	const sessionLivenessVerified = sessionLivenessStatus?.isVerified === true
	const effectiveLivenessVerified = livenessVerified || sessionLivenessVerified

	const presenceStatusQ = usePresenceStatusQuery(appointmentId, {
		enabled: acknowledgmentOk && effectiveLivenessVerified,
	})
	const presence = presenceStatusQ.data as PresenceStatusResult | undefined
	const blockedCopy = presenceBlockedCopy(presence, role)

	const finishGateOpen = React.useCallback(async () => {
		if (gateFiredRef.current) return
		if (!acknowledgmentOk) return
		gateFiredRef.current = true
		setPreparingOpen(true)
		try {
			if (onBeforeGateOpen) {
				const ok = await onBeforeGateOpen()
				if (!ok) {
					gateFiredRef.current = false
					setPreparingOpen(false)
					return
				}
			}
			onGateOpen()
		} catch {
			gateFiredRef.current = false
			setPreparingOpen(false)
		}
	}, [acknowledgmentOk, onBeforeGateOpen, onGateOpen])

	const recordPresenceCapture = React.useCallback(
		(forceRetry = false) => {
			if (captureAttemptedRef.current && !forceRetry) return
			captureAttemptedRef.current = true
			setCaptureError(null)
			setCapturingPresence(true)

			if (!verifiedLocation) {
				setCaptureError("Confirm your location before recording your presence.")
				setCapturingPresence(false)
				captureAttemptedRef.current = false
				return
			}

			void (async () => {
				try {
					const captureMutate = capturePresence.mutateAsync as unknown as (vars: {
						appointmentId: string
						latitude: number
						longitude: number
						accuracyMeters?: number
					}) => Promise<PresenceStatusResult & { captured?: boolean }>
					const result = await captureMutate({
						appointmentId,
						latitude: verifiedLocation.latitude,
						longitude: verifiedLocation.longitude,
						accuracyMeters: verifiedLocation.accuracyMeters,
					})
					await presenceStatusQ.refetch()
					if (result.gateOpen) {
						await finishGateOpen()
					}
				} catch (e) {
					setCaptureError(
						getOrpcMutationErrorMessage(e, "Could not record your presence. Please retry.")
					)
					captureAttemptedRef.current = false
				} finally {
					setCapturingPresence(false)
				}
			})()
		},
		[appointmentId, capturePresence, finishGateOpen, presenceStatusQ, verifiedLocation]
	)

	React.useEffect(() => {
		if (!presence?.gateOpen || !acknowledgmentOk) return
		void finishGateOpen()
	}, [presence?.gateOpen, acknowledgmentOk, finishGateOpen])

	// After lobby location pipeline succeeds, persist presence for the IEN signing gate.
	React.useEffect(() => {
		if (!lobbyLocationVerified) return
		if (!verifiedLocation) return
		recordPresenceCapture()
	}, [lobbyLocationVerified, recordPresenceCapture, verifiedLocation])

	const showAttestation = Boolean(attestation)

	const roleHint =
		role === "enp"
			? showAttestation
				? "Acknowledge the notarial certification, then complete identity and location before signing as notary (ENP)."
				: "Complete identity and location before signing as notary (ENP)."
			: showAttestation
				? "Acknowledge the statement, then complete identity and location before opening the document."
				: "Complete identity and location before opening the document."

	return (
		<div className="mx-auto w-full max-w-2xl px-3 py-5 sm:px-4">
			<div className="space-y-3">
				<header className="space-y-1">
					<h1 className="text-foreground text-lg font-semibold tracking-tight">
						{showAttestation ? "Acknowledge & verify before signing" : "Verify before signing"}
					</h1>
					<p className="text-muted-foreground text-sm leading-snug">
						{roleHint}
						{showAttestation && !acknowledgmentOk
							? " Check the acknowledgment first — identity and location unlock after that."
							: null}
					</p>
				</header>

				{showAttestation && attestation ? (
					<IenAttestationPrompt
						role={attestation.role}
						notarizationType={attestation.notarizationType}
						attestationText={attestation.attestationText}
						acknowledged={attestation.acknowledged}
						onAcknowledgedChange={attestation.onAcknowledgedChange}
						disabled={attestation.disabled || preparingOpen}
						layout="stack"
					/>
				) : null}

				{/* Bottom bento row: equal identity + location tiles */}
				<div
					className={cn(
						"grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-stretch",
						!acknowledgmentOk && "pointer-events-none opacity-50"
					)}
				>
					{sessionLivenessVerified ? (
						<Card className="flex h-full flex-col shadow-xs">
							<CardHeader className="gap-1 px-3 py-3 pb-2">
								<CardTitle className="text-sm">Today&apos;s liveness</CardTitle>
								<CardDescription className="text-xs leading-snug">
									Using today&apos;s daily liveness pass (Asia/Manila).
								</CardDescription>
							</CardHeader>
							<CardContent className="mt-auto space-y-2 px-3 pt-0 pb-3">
								<div className="flex flex-wrap items-center gap-2">
									<span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
										Liveness
									</span>
									<Badge variant="outline">Complete</Badge>
								</div>
								<p className="text-xs text-emerald-600 dark:text-emerald-400">
									Confirm location next.
								</p>
							</CardContent>
						</Card>
					) : (
						<LobbyHypervergeLivenessCheck
							appointmentId={appointmentId}
							returnPath={returnPath}
							onVerifiedChange={setLivenessVerified}
							compact
							className="h-full"
						/>
					)}
					<LobbyLocationBlocker
						appointmentId={appointmentId}
						role={role === "enp" ? "enp" : "client"}
						livenessVerified={acknowledgmentOk && effectiveLivenessVerified}
						onVerifiedChange={setLobbyLocationVerified}
						onVerifiedLocationChange={setVerifiedLocation}
						compact
						className="h-full"
					/>
				</div>

				{capturingPresence || preparingOpen ? (
					<div className="text-muted-foreground flex items-center gap-2 text-sm">
						<Spinner className="size-4" />
						{preparingOpen
							? "Verification complete — opening document to sign…"
							: "Recording your verified presence…"}
					</div>
				) : null}

				{presence?.gateOpen && acknowledgmentOk && !preparingOpen ? (
					<div className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
						<Spinner className="size-4" />
						Verification complete — opening document to sign…
					</div>
				) : null}

				{captureError ? (
					<div className="space-y-2">
						<p className="text-destructive text-sm" role="alert">
							{captureError}
						</p>
						<button
							type="button"
							className="text-primary text-sm underline"
							onClick={() => recordPresenceCapture(true)}
						>
							Retry presence capture
						</button>
					</div>
				) : null}

				{blockedCopy ? (
					<p className="text-muted-foreground text-sm" role="status">
						{blockedCopy}
					</p>
				) : null}

				{onBack ? (
					<div className="pt-1">
						<Button type="button" variant="ghost" size="sm" className="-ml-2" onClick={onBack}>
							Back to meeting
						</Button>
					</div>
				) : null}
			</div>
		</div>
	)
}
