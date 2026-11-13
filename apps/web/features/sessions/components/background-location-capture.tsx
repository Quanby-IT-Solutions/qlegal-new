"use client"

import * as React from "react"

import { useGeolocation } from "@/core/hooks/use-geolocation"
import { useLocationVerification } from "@/features/sessions/api/location-verification.hooks"
import { buildLobbyGeolocationOptions } from "@/features/sessions/lib/progressive-geolocation"
import { env } from "@/env"

export interface BackgroundCapturedLocation {
	latitude: number
	longitude: number
	accuracyMeters?: number
	/** True only when the server said the fix is inside the Philippines. Informational. */
	verified: boolean
}

interface BackgroundLocationCaptureProps {
	appointmentId: string
	/** Nothing is requested until this is true (e.g. after liveness, so a redirect cannot race the prompt). */
	enabled: boolean
	/**
	 * Called at most once with the fix after the server has recorded it. Never called when no fix
	 * arrives (permission denied, unavailable, timed out).
	 */
	onLocation?: (location: BackgroundCapturedLocation) => void
	/** How long to wait for a fix before using the best one so far, or giving up. */
	timeoutMs?: number
}

/**
 * Silently collects the browser location for a session and records it through the existing
 * `verifyLocation` call (the same audit row the lobby always wrote), and hands the fix to the
 * caller so presence and anchor rows can be saved.
 *
 * It renders nothing and never blocks: no modal, no Retry, no VPN step. Permission denied, a
 * timeout, a server error and an outside-the-Philippines result all end quietly, and the caller's
 * flow does not depend on any of them. It tries once per appointment.
 */
export function BackgroundLocationCapture({
	appointmentId,
	enabled,
	onLocation,
	timeoutMs = 30_000,
}: BackgroundLocationCaptureProps) {
	const { verifyLocation } = useLocationVerification()
	/** The appointment this component has already finished with (one attempt each). */
	const [finishedFor, setFinishedFor] = React.useState<string | null>(null)
	const onLocationRef = React.useRef(onLocation)
	React.useEffect(() => {
		onLocationRef.current = onLocation
	}, [onLocation])

	const options = React.useMemo(
		() =>
			buildLobbyGeolocationOptions({
				targetAccuracyMeters: env.NEXT_PUBLIC_SESSION_GPS_MAX_ACCURACY_M,
				timeoutMs,
				cycle: 0,
			}),
		[timeoutMs]
	)
	const active = enabled && finishedFor !== appointmentId
	const { position, bestPosition, error, isTimedOut } = useGeolocation(options, active)

	React.useEffect(() => {
		if (!active) return
		const target = position && !isTimedOut ? position : isTimedOut ? bestPosition : null
		const accurateEnough =
			position && position.coords.accuracy <= env.NEXT_PUBLIC_SESSION_GPS_MAX_ACCURACY_M

		if (!target || (!accurateEnough && !isTimedOut)) {
			// Nothing usable yet. Give up quietly once the browser refuses or the wait runs out.
			if ((error && !position) || (isTimedOut && !bestPosition)) setFinishedFor(appointmentId)
			return
		}

		setFinishedFor(appointmentId)
		const latitude = target.coords.latitude
		const longitude = target.coords.longitude
		const accuracyMeters = target.coords.accuracy
		const report = (verified: boolean) =>
			onLocationRef.current?.({ latitude, longitude, accuracyMeters, verified })

		verifyLocation.mutate(
			{ latitude, longitude, accuracyMeters, appointmentId },
			{
				onSuccess: result => report(result.allowed === true),
				// The server could not record it, but the coordinates are still worth saving.
				onError: () => report(false),
			}
		)
	}, [active, appointmentId, bestPosition, error, isTimedOut, position, verifyLocation])

	return null
}
