"use client"

import * as React from "react"
import {
	CheckmarkCircle02FreeIcons,
	Loading01FreeIcons,
	MapPinFreeIcons,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { PresenceAnchorStatusResult } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import {
	useCaptureEnpAnchorMutation,
	useEnpAnchorStatusQuery,
} from "@/features/appointments/api/session-presence.hooks"
import { LobbyHypervergeLivenessCheck } from "@/features/appointments/components/lobby-hyperverge-liveness-check"
import { LobbyLocationBlocker } from "@/features/sessions/components/lobby-location-blocker"

const ANCHOR_CAPTURE_GEO_OPTIONS: PositionOptions = {
	enableHighAccuracy: true,
	timeout: 30_000,
	maximumAge: 0,
}

interface EnpLocationAnchorCardProps {
	appointmentId: string | undefined
	returnPath: string
	enabled: boolean
	onReady: (ready: boolean) => void
	className?: string
}

export function EnpLocationAnchorCard({
	appointmentId,
	returnPath,
	enabled,
	onReady,
	className,
}: EnpLocationAnchorCardProps) {
	const [livenessVerified, setLivenessVerified] = React.useState(false)
	const [locationVerified, setLocationVerified] = React.useState(false)
	const [captureError, setCaptureError] = React.useState<string | null>(null)
	const [capturing, setCapturing] = React.useState(false)
	const captureAttemptedRef = React.useRef(false)

	const anchorStatus = useEnpAnchorStatusQuery(appointmentId, {
		enabled: enabled && Boolean(appointmentId),
	})
	const captureAnchor = useCaptureEnpAnchorMutation()
	const anchorData = anchorStatus.data as PresenceAnchorStatusResult | undefined

	const ready = Boolean(anchorData?.anchorCaptured && anchorData.anchorFresh)

	React.useEffect(() => {
		onReady(enabled && ready)
	}, [enabled, onReady, ready])

	const capture = React.useCallback(
		(forceRetry = false) => {
			if (!appointmentId || !enabled) return
			if (captureAttemptedRef.current && !forceRetry) return
			captureAttemptedRef.current = true
			setCaptureError(null)
			setCapturing(true)

			if (!navigator.geolocation) {
				setCaptureError("Geolocation is not available in this browser.")
				setCapturing(false)
				captureAttemptedRef.current = false
				return
			}

			navigator.geolocation.getCurrentPosition(
					position => {
						void (async () => {
							try {
								const captureMutate = captureAnchor.mutateAsync as unknown as (vars: {
									appointmentId: string
									latitude: number
									longitude: number
									accuracyMeters?: number
								}) => Promise<PresenceAnchorStatusResult & { captured?: boolean }>
								await captureMutate({
									appointmentId,
									latitude: position.coords.latitude,
									longitude: position.coords.longitude,
								accuracyMeters: position.coords.accuracy,
							})
							await anchorStatus.refetch()
						} catch (error) {
							setCaptureError(
								getOrpcMutationErrorMessage(
									error,
									"Could not set signing location. Please retry."
								)
							)
							captureAttemptedRef.current = false
						} finally {
							setCapturing(false)
						}
					})()
				},
				error => {
					setCaptureError(
						error.code === 1
							? "Location permission was denied. Enable location access for this site and retry."
							: "Could not read your GPS location. Move to an open area and retry."
					)
					setCapturing(false)
					captureAttemptedRef.current = false
				},
				ANCHOR_CAPTURE_GEO_OPTIONS
			)
		},
		[anchorStatus, appointmentId, captureAnchor, enabled]
	)

	React.useEffect(() => {
		if (!enabled || !appointmentId || !locationVerified || ready) return
		capture()
	}, [appointmentId, capture, enabled, locationVerified, ready])

	if (!enabled || !appointmentId) return null

	return (
		<Card className={cn("border-primary/20 bg-primary/5", className)}>
			<CardHeader className="space-y-1">
				<div className="flex items-start gap-3">
					<div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-full">
						<HugeiconsIcon icon={MapPinFreeIcons} className="size-5" />
					</div>
					<div className="min-w-0 space-y-1">
							<CardTitle className="text-base">Set signing location</CardTitle>
							<CardDescription>
								Capture your verified location before sending signing links. Clients must be within{" "}
								{anchorData?.radiusMeters ?? 50}m of this point when they sign.
							</CardDescription>
					</div>
				</div>
			</CardHeader>
			<CardContent className="space-y-3">
				{ready ? (
					<div className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
						<HugeiconsIcon icon={CheckmarkCircle02FreeIcons} className="size-4" />
						Signing location set
					</div>
				) : (
					<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
						<LobbyHypervergeLivenessCheck
							appointmentId={appointmentId}
							returnPath={returnPath}
							onVerifiedChange={setLivenessVerified}
							compact
							className="h-full bg-background"
						/>
						<LobbyLocationBlocker
							appointmentId={appointmentId}
							role="enp"
							livenessVerified={livenessVerified}
							onVerifiedChange={setLocationVerified}
							compact
							className="h-full bg-background"
						/>
					</div>
				)}

				{capturing ? (
					<div className="text-muted-foreground flex items-center gap-2 text-sm">
						<HugeiconsIcon icon={Loading01FreeIcons} className="size-4 animate-spin" />
						Recording signing location...
					</div>
				) : null}

				{captureError ? (
					<div className="space-y-2">
						<p className="text-destructive text-sm" role="alert">
							{captureError}
						</p>
						<Button type="button" variant="outline" size="sm" onClick={() => capture(true)}>
							Retry signing location
						</Button>
					</div>
				) : null}
			</CardContent>
		</Card>
	)
}
