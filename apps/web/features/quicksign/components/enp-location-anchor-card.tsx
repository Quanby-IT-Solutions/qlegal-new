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
import { DailyLivenessSessionGate } from "@/features/appointments/components/daily-liveness-session-gate"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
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
	returnPath: _returnPath,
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
	const profileQ = useAuthProfileMeQuery()
	const dailyLivenessRequired = profileQ.data?.dailyLivenessRequired === true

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
						<CardTitle className="text-base">Confirm signing location</CardTitle>
						<CardDescription>
							Your signing location is captures in the system. Turn off any VPN. Make sure your IP
							location or geo location is accessible during this process to proceed for
							notarization.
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
					<div
						className={cn(
							"grid grid-cols-1 gap-3",
							dailyLivenessRequired && "sm:grid-cols-2"
						)}
					>
						<DailyLivenessSessionGate
							onVerifiedChange={setLivenessVerified}
							compact
							title="Today's liveness"
							description="Once per day (Asia/Manila). Start it here on your first session; later sessions reuse the pass."
							className="bg-background h-full"
						/>
						<LobbyLocationBlocker
							appointmentId={appointmentId}
							role="enp"
							livenessVerified={livenessVerified}
							requiresPriorLiveness={dailyLivenessRequired}
							onVerifiedChange={setLocationVerified}
							compact
							title="Confirm anchor location"
							compactDescription={
								dailyLivenessRequired
									? "After today's liveness, we check VPN/proxy and GPS before saving this ENP anchor."
									: "We check VPN/proxy and GPS before saving this ENP anchor."
							}
							description={
								dailyLivenessRequired
									? "After today's liveness is complete, we check for VPN or proxy, then verify GPS before saving this ENP anchor."
									: "We check for VPN or proxy, then verify GPS before saving this ENP anchor."
							}
							awaitingLivenessMessage={
								dailyLivenessRequired
									? "Complete today's liveness above first. Location access will be requested after that."
									: "Allow location access so we can save this ENP anchor."
							}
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
