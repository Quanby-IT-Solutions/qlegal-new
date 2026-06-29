"use client"

import * as React from "react"

import type { IenAttestationRole, PresenceStatusResult } from "@repo/contracts"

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
import { LobbyHypervergeLivenessCheck } from "@/features/appointments/components/lobby-hyperverge-liveness-check"
import { LobbyLocationBlocker } from "@/features/sessions/components/lobby-location-blocker"

interface IenPresenceGateProps {
	appointmentId: string
	role: IenAttestationRole
	/** Same return URL HyperVerge uses in REN lobby — must be this signing page so callback lands here. */
	returnPath: string
	onGateOpen: () => void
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
}: IenPresenceGateProps) {
	const [livenessVerified, setLivenessVerified] = React.useState(false)
	const [lobbyLocationVerified, setLobbyLocationVerified] = React.useState(false)
	const [captureError, setCaptureError] = React.useState<string | null>(null)
	const [capturingPresence, setCapturingPresence] = React.useState(false)

	const capturePresence = useCapturePresenceMutation()
	const captureAttemptedRef = React.useRef(false)
	const gateFiredRef = React.useRef(false)

	const presenceStatusQ = usePresenceStatusQuery(appointmentId, {
		enabled: livenessVerified,
	})
	const presence = presenceStatusQ.data as PresenceStatusResult | undefined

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
						if (result.gateOpen && !gateFiredRef.current) {
							gateFiredRef.current = true
							onGateOpen()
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
		[appointmentId, capturePresence, onGateOpen, presenceStatusQ]
	)

	React.useEffect(() => {
		if (presence?.gateOpen && !gateFiredRef.current) {
			gateFiredRef.current = true
			onGateOpen()
		}
	}, [presence?.gateOpen, onGateOpen])

	// After REN lobby location pipeline succeeds, persist presence for the IEN signing gate.
	React.useEffect(() => {
		if (!lobbyLocationVerified) return
		recordPresenceCapture()
	}, [lobbyLocationVerified, recordPresenceCapture])

	return (
		<div className="mx-auto max-w-lg space-y-4 py-6">
			<Card>
				<CardHeader>
					<CardTitle className="text-base">Verify before signing</CardTitle>
					<CardDescription>
						{role === "principal"
							? "Complete the same identity liveness and location checks used in the notary session lobby, then open the document to sign."
							: role === "enp"
								? "Complete identity liveness and location verification before signing as notary (ENP)."
								: "Complete identity liveness and location verification before signing as a witness."}
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4">
					<LobbyHypervergeLivenessCheck
						appointmentId={appointmentId}
						returnPath={returnPath}
						onVerifiedChange={setLivenessVerified}
					/>

					<LobbyLocationBlocker
						appointmentId={appointmentId}
						role={role === "enp" ? "enp" : "client"}
						livenessVerified={livenessVerified}
						onVerifiedChange={setLobbyLocationVerified}
					/>

					{capturingPresence ? (
						<div className="text-muted-foreground flex items-center gap-2 text-sm">
							<Spinner className="size-4" />
							Recording your verified presence…
						</div>
					) : null}

					{presence?.gateOpen ? (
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
				</CardContent>
			</Card>
		</div>
	)
}
