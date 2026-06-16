"use client"

import * as React from "react"
import { toast } from "sonner"

import type { IenAttestationRole, PresenceStatusResult, VerifyLocationResult } from "@repo/contracts"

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
import { useGeolocation } from "@/core/hooks/use-geolocation"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useSessionLivenessStatusQuery,
	useStartHostedLivenessMutation,
} from "@/features/appointments/api/session-liveness.hooks"
import {
	useCapturePresenceMutation,
	usePresenceStatusQuery,
} from "@/features/appointments/api/session-presence.hooks"
import { useLocationVerification } from "@/features/sessions/api/location-verification.hooks"
import { discoverBrowserPublicIpv4 } from "@/features/sessions/lib/discover-browser-public-ipv4"

interface IenPresenceGateProps {
	appointmentId: string
	role: IenAttestationRole
	onGateOpen: () => void
}

/** Counterpart wording from the current user's role. */
function counterpartLabel(role: IenAttestationRole): string {
	return role === "enp" ? "principal" : "notary"
}

type CapturePhase = "idle" | "locating" | "capturing" | "done"

const GEO_OPTIONS: PositionOptions = { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 }

export function IenPresenceGate({ appointmentId, role, onGateOpen }: IenPresenceGateProps) {
	const livenessStatusQ = useSessionLivenessStatusQuery(appointmentId)
	const startLiveness = useStartHostedLivenessMutation()
	const { verifyLocation } = useLocationVerification()
	const capturePresence = useCapturePresenceMutation()

	const livenessData = livenessStatusQ.data as { isVerified?: boolean } | undefined
	const livenessVerified = livenessData?.isVerified === true

	const [phase, setPhase] = React.useState<CapturePhase>("idle")
	const [error, setError] = React.useState<string | null>(null)
	const captureInFlight = React.useRef(false)

	const geo = useGeolocation(GEO_OPTIONS, phase === "locating")

	const presenceStatusQ = usePresenceStatusQuery(appointmentId, { enabled: livenessVerified })
	const presence = presenceStatusQ.data as PresenceStatusResult | undefined

	const firedRef = React.useRef(false)
	React.useEffect(() => {
		if (presence?.gateOpen && !firedRef.current) {
			firedRef.current = true
			onGateOpen()
		}
	}, [presence?.gateOpen, onGateOpen])

	const runCapture = React.useCallback(
		async (position: GeolocationPosition) => {
			if (captureInFlight.current) return
			captureInFlight.current = true
			setError(null)
			try {
				const browserPublicIp = await discoverBrowserPublicIpv4()
				const locResult = (await verifyLocation.mutateAsync({
					appointmentId,
					latitude: position.coords.latitude,
					longitude: position.coords.longitude,
					accuracyMeters: position.coords.accuracy,
					...(browserPublicIp ? { browserPublicIp } : {}),
				})) as VerifyLocationResult

				if (!locResult.allowed) {
					setError(
						locResult.debugInfo?.userMessage ??
							"Your location could not be verified. Make sure you are in the Philippines with no VPN, then retry."
					)
					setPhase("idle")
					return
				}

				const captureMutate = capturePresence.mutateAsync as unknown as (vars: {
					appointmentId: string
					latitude: number
					longitude: number
					accuracyMeters?: number
				}) => Promise<PresenceStatusResult>
				await captureMutate({
					appointmentId,
					latitude: position.coords.latitude,
					longitude: position.coords.longitude,
					accuracyMeters: position.coords.accuracy,
				})
				setPhase("done")
				geo.clearWatch()
				void presenceStatusQ.refetch()
			} catch (e) {
				setError(getOrpcMutationErrorMessage(e, "Could not capture your presence. Please retry."))
				setPhase("idle")
			} finally {
				captureInFlight.current = false
			}
		},
		[appointmentId, capturePresence, geo, presenceStatusQ, verifyLocation]
	)

	// Once geolocation resolves during the locating phase, verify + capture.
	React.useEffect(() => {
		if (phase !== "locating") return
		if (geo.error) {
			setError(
				geo.error.code === 1
					? "Location permission was denied. Enable location access for this site and retry."
					: "Could not read your GPS location. Move to an open area and retry."
			)
			setPhase("idle")
			return
		}
		if (geo.position) {
			setPhase("capturing")
			void runCapture(geo.position)
		}
	}, [phase, geo.position, geo.error, runCapture])

	async function runHostedLiveness() {
		setError(null)
		try {
			const returnPath = `${globalThis.location.pathname}${globalThis.location.search}`
			const startMutate = startLiveness.mutateAsync as unknown as (vars: {
				appointmentId: string
				returnShell?: "site" | "admin"
				returnPath?: string
			}) => Promise<{ redirectUrl?: string | null }>
			const result = await startMutate({ appointmentId, returnShell: "site", returnPath })
			if (!result.redirectUrl) throw new Error("No redirect URL returned from HyperVerge")
			toast.success("Opening liveness check…")
			globalThis.location.href = result.redirectUrl
		} catch (e) {
			const msg = getOrpcMutationErrorMessage(
				e,
				"Could not start liveness verification. Complete Profile identity verification first if prompted."
			)
			setError(msg)
			toast.error(msg)
		}
	}

	const cpLabel = counterpartLabel(role)
	const capturing = phase === "locating" || phase === "capturing"
	const selfCaptured = presence?.self.captured === true && presence?.self.fresh === true

	function renderWaiting() {
		if (!presence) return null
		const { blockedReason, counterpartRequired, distanceMeters, radiusMeters } = presence
		if (!counterpartRequired) return null
		switch (blockedReason) {
			case "counterpart_absent":
				return (
					<p className="text-muted-foreground flex items-center gap-2 text-sm">
						<Spinner className="size-4" />
						Waiting for the {cpLabel} to verify their presence nearby…
					</p>
				)
			case "counterpart_stale":
				return (
					<p className="text-sm text-amber-600 dark:text-amber-400">
						The {cpLabel}&apos;s presence check expired. Ask them to re-verify, then this will
						continue automatically.
					</p>
				)
			case "too_far":
				return (
					<p className="text-destructive text-sm">
						You and the {cpLabel} appear to be {distanceMeters} m apart, outside the required{" "}
						{radiusMeters} m. Move closer to each other and re-capture.
					</p>
				)
			default:
				return null
		}
	}

	return (
		<Card className="mx-auto max-w-lg">
			<CardHeader>
				<CardTitle className="text-base">Verify in-person presence</CardTitle>
				<CardDescription>
					Before the document opens, confirm a quick selfie liveness check and that you are
					physically together with the {cpLabel}. Both of you must complete this.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				{/* Step 1 — liveness */}
				<div className="space-y-2">
					<div className="flex flex-wrap items-center gap-2">
						<span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
							1. Liveness
						</span>
						<Badge variant="outline">
							{livenessStatusQ.isLoading ? "Checking…" : livenessVerified ? "Complete" : "Required"}
						</Badge>
					</div>
					{!livenessVerified && (
						<Button
							type="button"
							size="sm"
							disabled={startLiveness.isPending}
							onClick={() => void runHostedLiveness()}
						>
							{startLiveness.isPending ? <Spinner className="mr-2 size-4" /> : null}
							Run liveness check
						</Button>
					)}
				</div>

				{/* Step 2 — location + proximity capture */}
				<div className="space-y-2">
					<div className="flex flex-wrap items-center gap-2">
						<span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
							2. Presence
						</span>
						<Badge variant="outline">
							{selfCaptured ? "Captured" : capturing ? "Capturing…" : "Required"}
						</Badge>
					</div>
					<Button
						type="button"
						size="sm"
						variant={selfCaptured ? "outline" : "default"}
						disabled={!livenessVerified || capturing}
						onClick={() => {
							setError(null)
							setPhase("locating")
						}}
					>
						{capturing ? <Spinner className="mr-2 size-4" /> : null}
						{selfCaptured ? "Re-capture my location" : "Capture my location"}
					</Button>
				</div>

				{selfCaptured ? renderWaiting() : null}

				{presence?.gateOpen ? (
					<p className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
						<Spinner className="size-4" />
						Presence confirmed. Opening the document to sign…
					</p>
				) : null}

				{error ? (
					<p className="text-destructive text-sm" role="alert">
						{error}
					</p>
				) : null}
			</CardContent>
		</Card>
	)
}
