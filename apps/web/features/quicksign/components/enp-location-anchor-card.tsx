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
import {
	LobbyLocationBlocker,
	type VerifiedLobbyLocation,
} from "@/features/sessions/components/lobby-location-blocker"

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
	const [verifiedLocation, setVerifiedLocation] = React.useState<VerifiedLobbyLocation | null>(null)
	const [captureError, setCaptureError] = React.useState<string | null>(null)
	const [capturing, setCapturing] = React.useState(false)
	/** Prevents auto-capture from re-firing when mutation/query objects change identity. */
	const autoCaptureStartedRef = React.useRef(false)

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
			if (capturing) return
			if (forceRetry) {
				autoCaptureStartedRef.current = false
			}
			setCaptureError(null)
			setCapturing(true)

			if (!verifiedLocation) {
				setCaptureError("Confirm anchor location before recording the signing location.")
				setCapturing(false)
				return
			}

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
						latitude: verifiedLocation.latitude,
						longitude: verifiedLocation.longitude,
						accuracyMeters: verifiedLocation.accuracyMeters,
					})
					await anchorStatus.refetch()
				} catch (error) {
					const message = getOrpcMutationErrorMessage(
						error,
						"Could not set signing location. Please retry."
					)
					setCaptureError(
						message.includes("Verify your location")
							? `${message} Complete “Confirm anchor location” above first (location verification must succeed before we can save the anchor).`
							: message
					)
				} finally {
					setCapturing(false)
				}
			})()
		},
		[anchorStatus, appointmentId, captureAnchor, capturing, enabled, verifiedLocation]
	)

	React.useEffect(() => {
		if (!enabled || !appointmentId || !locationVerified || !verifiedLocation || ready) return
		if (autoCaptureStartedRef.current) return
		autoCaptureStartedRef.current = true
		capture()
		// Only auto-capture once when location verification flips true — not on every mutation/query update.
	}, [appointmentId, capture, enabled, locationVerified, ready, verifiedLocation])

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
							title="Anchor identity check"
							compactDescription="Once-per-day selfie check before saving the ENP signing anchor."
							description="Complete today's HyperVerge selfie check before saving the ENP signing anchor. This is once per day (Asia/Manila), not per session."
							verifiedMessage="Confirm anchor location next."
							className="bg-background h-full"
						/>
						<LobbyLocationBlocker
							appointmentId={appointmentId}
							role="enp"
							livenessVerified={livenessVerified}
							onVerifiedChange={setLocationVerified}
							compact
							title="Confirm anchor location"
							compactDescription="After liveness, we check VPN/proxy and GPS before saving this ENP anchor."
							description="After identity liveness is complete, we check for VPN or proxy, then verify GPS before saving this ENP anchor."
							awaitingLivenessMessage="Complete anchor identity check first. Location access will be requested after that step succeeds."
							permissionPromptMessage="Allow location access so we can save this ENP anchor."
							geolocationTimeoutMs={60_000}
							onVerifiedLocationChange={setVerifiedLocation}
							className="bg-background h-full"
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
