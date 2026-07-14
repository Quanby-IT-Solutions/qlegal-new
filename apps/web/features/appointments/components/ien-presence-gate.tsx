"use client"

import * as React from "react"

import type { IenAttestationRole, PresenceStatusResult } from "@repo/contracts"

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
import {
	useCapturePresenceMutation,
	usePresenceStatusQuery,
} from "@/features/appointments/api/session-presence.hooks"
import { IenAttestationPrompt } from "@/features/appointments/components/ien-attestation-prompt"
import { LobbyHypervergeLivenessCheck } from "@/features/appointments/components/lobby-hyperverge-liveness-check"
import { LobbyLocationBlocker } from "@/features/sessions/components/lobby-location-blocker"

interface IenPresenceGateAttestation {
	role: IenAttestationRole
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
	 * (IEN document sign for principal / witness).
	 */
	attestation?: IenPresenceGateAttestation | null
	/** Persist attestation (and any other prep) before opening DocOnChain. */
	onBeforeGateOpen?: () => Promise<boolean>
	onBack?: () => void
}

/** Re-use a fix from the lobby location step when possible (avoid a second long GPS wait). */
const PRESENCE_CAPTURE_GEO_OPTIONS: PositionOptions = {
	enableHighAccuracy: false,
	timeout: 12_000,
	maximumAge: 120_000,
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
	const [captureError, setCaptureError] = React.useState<string | null>(null)
	const [capturingPresence, setCapturingPresence] = React.useState(false)
	const [preparingOpen, setPreparingOpen] = React.useState(false)

	const capturePresence = useCapturePresenceMutation()
	const captureAttemptedRef = React.useRef(false)
	const gateFiredRef = React.useRef(false)

	const presenceStatusQ = usePresenceStatusQuery(appointmentId, {
		enabled: livenessVerified,
	})
	const presence = presenceStatusQ.data as PresenceStatusResult | undefined

	const acknowledgmentOk = !attestation || attestation.alreadyRecorded || attestation.acknowledged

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

			const submitCapture = (latitude: number, longitude: number, accuracyMeters?: number) => {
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
							latitude,
							longitude,
							accuracyMeters,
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
			}

			if (!navigator.geolocation) {
				setCaptureError("Geolocation is not available in this browser.")
				setCapturingPresence(false)
				captureAttemptedRef.current = false
				return
			}

			navigator.geolocation.getCurrentPosition(
				position => {
					submitCapture(
						position.coords.latitude,
						position.coords.longitude,
						position.coords.accuracy
					)
				},
				geoErr => {
					setCaptureError(
						geoErr.code === 1
							? "Location permission was denied. Enable location access for this site and retry."
							: "Could not read your GPS location. Move to an open area and retry."
					)
					setCapturingPresence(false)
					captureAttemptedRef.current = false
				},
				PRESENCE_CAPTURE_GEO_OPTIONS
			)
		},
		[appointmentId, capturePresence, finishGateOpen, presenceStatusQ]
	)

	React.useEffect(() => {
		if (!presence?.gateOpen || !acknowledgmentOk) return
		void finishGateOpen()
	}, [presence?.gateOpen, acknowledgmentOk, finishGateOpen])

	// After lobby location pipeline succeeds, persist presence for the IEN signing gate.
	React.useEffect(() => {
		if (!lobbyLocationVerified) return
		recordPresenceCapture()
	}, [lobbyLocationVerified, recordPresenceCapture])

	const roleHint =
		role === "principal"
			? "As the principal, acknowledge the statement, then complete identity and location checks before opening the document."
			: role === "enp"
				? "Complete identity liveness and location verification before signing as notary (ENP)."
				: "As the witness, acknowledge the statement, then complete identity and location checks before opening the document."

	const showAttestation = Boolean(attestation) && !attestation?.alreadyRecorded

	return (
		<div className="mx-auto max-w-lg space-y-4 py-6">
			<Card>
				<CardHeader>
					<CardTitle className="text-base">
						{showAttestation ? "Acknowledge & verify before signing" : "Verify before signing"}
					</CardTitle>
					<CardDescription>{roleHint}</CardDescription>
				</CardHeader>
				<CardContent className="space-y-5">
					{showAttestation && attestation ? (
						<section className="space-y-2">
							<p className="text-xs font-medium tracking-wide uppercase">1. Acknowledgment</p>
							<IenAttestationPrompt
								role={attestation.role}
								attestationText={attestation.attestationText}
								acknowledged={attestation.acknowledged}
								onAcknowledgedChange={attestation.onAcknowledgedChange}
								disabled={attestation.disabled || preparingOpen}
								compact
							/>
						</section>
					) : null}

					{attestation?.alreadyRecorded ? (
						<p className="text-muted-foreground text-xs leading-relaxed">
							Notarial acknowledgment is already on file for this session.
						</p>
					) : null}

					<section className="space-y-3">
						<p className="text-xs font-medium tracking-wide uppercase">
							{showAttestation ? "2. Identity & location" : "Identity & location"}
						</p>
						{!acknowledgmentOk ? (
							<p className="text-muted-foreground text-xs leading-relaxed">
								Check the acknowledgment above first. Liveness and location unlock after that.
							</p>
						) : null}
						<div className={!acknowledgmentOk ? "pointer-events-none opacity-50" : undefined}>
							<LobbyHypervergeLivenessCheck
								appointmentId={appointmentId}
								returnPath={returnPath}
								onVerifiedChange={setLivenessVerified}
							/>

							<LobbyLocationBlocker
								appointmentId={appointmentId}
								role={role === "enp" ? "enp" : "client"}
								livenessVerified={acknowledgmentOk && livenessVerified}
								onVerifiedChange={setLobbyLocationVerified}
							/>
						</div>
					</section>

					{capturingPresence || preparingOpen ? (
						<div className="text-muted-foreground flex items-center gap-2 text-sm">
							<Spinner className="size-4" />
							{preparingOpen
								? "Verification complete — opening document to sign…"
								: "Recording your verified presence…"}
						</div>
					) : null}

					{presence?.gateOpen && acknowledgmentOk && !preparingOpen ? (
						<div className="text-muted-foreground flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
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

					{onBack ? (
						<Button type="button" variant="outline" className="w-full" onClick={onBack}>
							Back to meeting
						</Button>
					) : null}
				</CardContent>
			</Card>
		</div>
	)
}
