"use client"

import * as React from "react"
import { CheckmarkCircle02FreeIcons, MapPinFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"
import { useCaptureEnpAnchorMutation } from "@/features/appointments/api/session-presence.hooks"
import { DailyLivenessSessionGate } from "@/features/appointments/components/daily-liveness-session-gate"
import {
	BackgroundLocationCapture,
	type BackgroundCapturedLocation,
} from "@/features/sessions/components/background-location-capture"

interface EnpLocationAnchorCardProps {
	appointmentId: string | undefined
	returnPath: string
	enabled: boolean
	onReady: (ready: boolean) => void
	className?: string
}

/**
 * QuickSign ENP step before sending IEN signing links. The ENP only has to pass today's liveness.
 * The signing location is saved silently in the background and never gates anything: if location
 * is denied, slow, or outside the Philippines, the ENP can still continue.
 */
export function EnpLocationAnchorCard({
	appointmentId,
	returnPath: _returnPath,
	enabled,
	onReady,
	className,
}: EnpLocationAnchorCardProps) {
	const [livenessVerified, setLivenessVerified] = React.useState(false)
	const captureAnchor = useCaptureEnpAnchorMutation()

	React.useEffect(() => {
		onReady(enabled && livenessVerified)
	}, [enabled, livenessVerified, onReady])

	const saveAnchor = React.useCallback(
		(location: BackgroundCapturedLocation) => {
			if (!appointmentId) return
			void (async () => {
				try {
					const captureMutate = captureAnchor.mutateAsync as unknown as (vars: {
						appointmentId: string
						latitude: number
						longitude: number
						accuracyMeters?: number
					}) => Promise<unknown>
					await captureMutate({
						appointmentId,
						latitude: location.latitude,
						longitude: location.longitude,
						accuracyMeters: location.accuracyMeters,
					})
				} catch {
					// Never surfaced: the anchor is a record, not a requirement.
				}
			})()
		},
		[appointmentId, captureAnchor]
	)

	if (!enabled || !appointmentId) return null

	return (
		<Card className={cn("border-primary/20 bg-primary/5", className)}>
			<CardHeader className="space-y-1">
				<div className="flex items-start gap-3">
					<div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-full">
						<HugeiconsIcon icon={MapPinFreeIcons} className="size-5" />
					</div>
					<div className="min-w-0 space-y-1">
						<CardTitle className="text-base">Confirm your identity to sign</CardTitle>
						<CardDescription>
							Complete today&apos;s liveness check. Your signing location is saved in the background
							when your browser allows it. It never stops you from continuing.
						</CardDescription>
					</div>
				</div>
			</CardHeader>
			<CardContent className="space-y-3">
				{livenessVerified ? (
					<div className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
						<HugeiconsIcon icon={CheckmarkCircle02FreeIcons} className="size-4" />
						Identity confirmed
					</div>
				) : null}
				<DailyLivenessSessionGate
					onVerifiedChange={setLivenessVerified}
					compact
					title="Today's liveness"
					description="Once per day (Asia/Manila). Start it here on your first session; later sessions reuse the pass."
					className="bg-background h-full"
				/>
				<BackgroundLocationCapture
					appointmentId={appointmentId}
					enabled={livenessVerified}
					onLocation={saveAnchor}
					timeoutMs={60_000}
				/>
			</CardContent>
		</Card>
	)
}
