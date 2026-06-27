"use client"

import * as React from "react"
import {
	AlertCircleFreeIcons,
	CheckmarkCircle02Icon,
	Loading03Icon,
	MapPinFreeIcons,
	UserCircleFreeIcons,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { motion } from "motion/react"
import { toast } from "sonner"

import type {
	IenAttestationRole,
	PresenceStatusResult,
	VerifyLocationResult,
} from "@repo/contracts"

import { Logo } from "@/core/components/logo"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { useGeolocation } from "@/core/hooks/use-geolocation"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import {
	useCompleteSessionLivenessMutation,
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

type StepVisualStatus = "pending" | "active" | "complete" | "error"

interface PresenceStep {
	key: string
	label: string
	status: StepVisualStatus
	statusLabel: string
}

/** Counterpart wording from the current user's role. */
function counterpartLabel(role: IenAttestationRole): string {
	return role === "enp" ? "principal" : "notary"
}

type CapturePhase = "idle" | "locating" | "capturing" | "done"

const GEO_OPTIONS: PositionOptions = { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 }

function livenessAutoStorageKey(appointmentId: string) {
	return `qlegal-ien-liveness-auto:${appointmentId}`
}

function livenessTxnStorageKey(appointmentId: string) {
	return `qlegal-ien-liveness-txn:${appointmentId}`
}

function readPendingLivenessTransaction(appointmentId: string): string | null {
	if (typeof sessionStorage === "undefined") return null
	return sessionStorage.getItem(livenessTxnStorageKey(appointmentId))?.trim() || null
}

function clearPendingLivenessSession(appointmentId: string) {
	if (typeof sessionStorage === "undefined") return
	sessionStorage.removeItem(livenessAutoStorageKey(appointmentId))
	sessionStorage.removeItem(livenessTxnStorageKey(appointmentId))
}

function markPendingLivenessSession(appointmentId: string, transactionId: string) {
	if (typeof sessionStorage === "undefined") return
	sessionStorage.setItem(livenessAutoStorageKey(appointmentId), "1")
	sessionStorage.setItem(livenessTxnStorageKey(appointmentId), transactionId)
}

function hasPendingLivenessAutoStart(appointmentId: string): boolean {
	if (typeof sessionStorage === "undefined") return false
	return sessionStorage.getItem(livenessAutoStorageKey(appointmentId)) === "1"
}

function PresenceStepIndicator({ steps }: { steps: PresenceStep[] }) {
	return (
		<div className="flex justify-center">
			<ol className="flex items-start">
				{steps.map((step, i) => {
					const isComplete = step.status === "complete"
					const isActive = step.status === "active"
					const isError = step.status === "error"

					return (
						<li key={step.key} className="flex items-start">
							<div className="flex w-30 flex-col items-center gap-2 sm:w-32">
								<div
									className={cn(
										"relative flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors",
										isComplete && "bg-primary/20 text-primary",
										isActive && "bg-primary text-primary-foreground ring-primary/30 ring-4",
										isError && "bg-destructive/15 text-destructive",
										step.status === "pending" && "bg-muted text-muted-foreground"
									)}
								>
									{isComplete ? (
										<HugeiconsIcon
											icon={CheckmarkCircle02Icon}
											className="size-4"
											strokeWidth={2}
										/>
									) : (
										i + 1
									)}
								</div>
								<div className="w-full min-w-0 text-center">
									<p
										className={cn(
											"text-xs font-medium",
											isActive || isComplete ? "text-foreground" : "text-muted-foreground"
										)}
									>
										{step.label}
									</p>
									<p
										className={cn(
											"text-[11px]",
											isError && "text-destructive",
											isComplete && "text-primary",
											isActive && "text-foreground",
											step.status === "pending" && "text-muted-foreground"
										)}
									>
										{step.statusLabel}
									</p>
								</div>
							</div>
							{i < steps.length - 1 ? (
								<div
									className={cn(
										"mt-4 h-px w-10 shrink-0 sm:w-14",
										isComplete ? "bg-primary/40" : "bg-border"
									)}
								/>
							) : null}
						</li>
					)
				})}
			</ol>
		</div>
	)
}

function StatusPanel({
	variant,
	icon,
	title,
	children,
	className,
}: {
	variant: "default" | "waiting" | "warning" | "error" | "success"
	icon: React.ReactNode
	title: string
	children?: React.ReactNode
	className?: string
}) {
	return (
		<div
			className={cn(
				"rounded-lg border p-3 sm:p-4",
				variant === "default" && "bg-muted/40",
				variant === "waiting" && "border-primary/20 bg-primary/5",
				variant === "warning" && "border-amber-500/30 bg-amber-500/10",
				variant === "error" && "border-destructive/30 bg-destructive/5",
				variant === "success" && "border-emerald-500/30 bg-emerald-500/10",
				className
			)}
		>
			<div className="flex gap-3">
				<div className="mt-0.5 shrink-0">{icon}</div>
				<div className="min-w-0 space-y-1">
					<p className="text-sm font-semibold">{title}</p>
					{children ? (
						<div className="text-muted-foreground text-sm leading-relaxed">{children}</div>
					) : null}
				</div>
			</div>
		</div>
	)
}

export function IenPresenceGate({ appointmentId, role, onGateOpen }: IenPresenceGateProps) {
	const [pendingTxnId, setPendingTxnId] = React.useState<string | null>(() =>
		readPendingLivenessTransaction(appointmentId)
	)
	const awaitingLivenessCompletion =
		Boolean(pendingTxnId) || hasPendingLivenessAutoStart(appointmentId)

	const livenessStatusQ = useSessionLivenessStatusQuery(appointmentId, null, {
		staleTime: 0,
		refetchIntervalMs: awaitingLivenessCompletion ? 2_000 : false,
	})
	const startLiveness = useStartHostedLivenessMutation()
	const completeLiveness = useCompleteSessionLivenessMutation()
	const { verifyLocation } = useLocationVerification()
	const capturePresence = useCapturePresenceMutation()

	const livenessData = livenessStatusQ.data as { isVerified?: boolean } | undefined
	const livenessVerified = livenessData?.isVerified === true

	React.useEffect(() => {
		if (typeof window === "undefined") return
		const params = new URLSearchParams(window.location.search)
		const txn =
			params.get("transactionId")?.trim() || params.get("transaction_id")?.trim() || null
		if (txn) {
			markPendingLivenessSession(appointmentId, txn)
			setPendingTxnId(txn)
		}
	}, [appointmentId])

	React.useEffect(() => {
		if (livenessVerified) {
			clearPendingLivenessSession(appointmentId)
			setPendingTxnId(null)
		}
	}, [appointmentId, livenessVerified])

	const completePendingRef = React.useRef(false)
	React.useEffect(() => {
		if (livenessVerified || completePendingRef.current) return
		const txn = readPendingLivenessTransaction(appointmentId)
		if (!txn) return
		setPendingTxnId(txn)
		completePendingRef.current = true
		void (async () => {
			try {
				const completeMutate = completeLiveness.mutateAsync as unknown as (vars: {
					appointmentId: string
					transactionId: string
				}) => Promise<{ decision?: { isApproved?: boolean } }>
				await completeMutate({ appointmentId, transactionId: txn })
				await livenessStatusQ.refetch()
			} catch {
				// Callback may have already completed — keep polling status instead of restarting liveness.
				completePendingRef.current = false
			}
		})()
	}, [appointmentId, completeLiveness, livenessStatusQ, livenessVerified])

	const [phase, setPhase] = React.useState<CapturePhase>("idle")
	const [error, setError] = React.useState<string | null>(null)
	const captureInFlight = React.useRef(false)

	const geo = useGeolocation(GEO_OPTIONS, phase === "locating")

	const presenceStatusQ = usePresenceStatusQuery(appointmentId, { enabled: livenessVerified })
	const presence = presenceStatusQ.data as PresenceStatusResult | undefined

	const capturing = phase === "locating" || phase === "capturing"
	const selfCaptured = presence?.self.captured === true && presence?.self.fresh === true

	const firedRef = React.useRef(false)
	React.useEffect(() => {
		const prev = document.body.style.overflow
		document.body.style.overflow = "hidden"
		return () => {
			document.body.style.overflow = prev
		}
	}, [])

	React.useEffect(() => {
		if (presence?.gateOpen && !firedRef.current) {
			firedRef.current = true
			onGateOpen()
		}
	}, [presence?.gateOpen, onGateOpen])

	const runHostedLiveness = React.useCallback(async () => {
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
			if (result.transactionId) {
				markPendingLivenessSession(appointmentId, result.transactionId)
				setPendingTxnId(result.transactionId)
			}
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
	}, [appointmentId, startLiveness])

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

	// Auto-run step 1: open liveness once per session. After HyperVerge redirects back, poll/complete
	// the pending transaction instead of launching a new check (prevents liveness loops).
	const livenessAutoRef = React.useRef(hasPendingLivenessAutoStart(appointmentId))
	React.useEffect(() => {
		if (livenessStatusQ.isLoading || livenessVerified) return
		if (awaitingLivenessCompletion || completeLiveness.isPending) return
		if (livenessAutoRef.current || startLiveness.isPending) return
		livenessAutoRef.current = true
		if (typeof sessionStorage !== "undefined") {
			sessionStorage.setItem(livenessAutoStorageKey(appointmentId), "1")
		}
		void runHostedLiveness()
	}, [
		appointmentId,
		awaitingLivenessCompletion,
		completeLiveness.isPending,
		livenessStatusQ.isLoading,
		livenessVerified,
		runHostedLiveness,
		startLiveness.isPending,
	])

	// Auto-run step 2: once liveness is verified and we have not yet captured a fresh presence,
	// grab the GPS fix automatically. Fires once; on error (e.g. denied permission) the manual
	// retry button takes over so we never loop on a blocked prompt.
	const captureAutoRef = React.useRef(false)
	React.useEffect(() => {
		if (!livenessVerified || presenceStatusQ.isLoading) return
		if (selfCaptured || captureAutoRef.current) return
		if (phase !== "idle" || error) return
		captureAutoRef.current = true
		setPhase("locating")
	}, [livenessVerified, presenceStatusQ.isLoading, selfCaptured, phase, error])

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

	const cpLabel = counterpartLabel(role)
	const livenessPending =
		startLiveness.isPending ||
		completeLiveness.isPending ||
		awaitingLivenessCompletion ||
		(!livenessVerified && (livenessAutoRef.current || hasPendingLivenessAutoStart(appointmentId)))

	const livenessStepStatus: StepVisualStatus = livenessVerified
		? "complete"
		: !livenessVerified && error
			? "error"
			: livenessStatusQ.isLoading || livenessPending
				? "active"
				: "pending"

	const livenessStatusLabel = livenessStatusQ.isLoading
		? "Checking…"
		: livenessVerified
			? "Verified"
			: completeLiveness.isPending
				? "Confirming…"
				: awaitingLivenessCompletion
					? "Finishing check…"
					: livenessPending
						? "Opening check…"
						: !livenessVerified && error
							? "Action needed"
							: "Required"

	const presenceStepStatus: StepVisualStatus = selfCaptured
		? "complete"
		: !livenessVerified
			? "pending"
			: presence?.blockedReason === "too_far" || (error && livenessVerified)
				? "error"
				: capturing
					? "active"
					: "active"

	const presenceStatusLabel = selfCaptured
		? "Verified"
		: !livenessVerified
			? "Waiting"
			: capturing
				? "In progress"
				: presence?.blockedReason === "too_far"
					? "Action needed"
					: error
						? "Action needed"
						: "In progress"

	const steps: PresenceStep[] = [
		{
			key: "liveness",
			label: "Liveness check",
			status: livenessStepStatus,
			statusLabel: livenessStatusLabel,
		},
		{
			key: "presence",
			label: "Presence check",
			status: presenceStepStatus,
			statusLabel: presenceStatusLabel,
		},
	]

	const showLivenessRetry =
		!livenessVerified &&
		error &&
		!startLiveness.isPending &&
		!awaitingLivenessCompletion &&
		!completeLiveness.isPending
	const showRecapture =
		livenessVerified &&
		!selfCaptured &&
		!capturing &&
		(error || presence?.blockedReason === "too_far")

	function handleRecapture() {
		setError(null)
		captureAutoRef.current = false
		setPhase("locating")
	}

	function renderWaiting() {
		if (!presence) return null
		const { blockedReason, counterpartRequired, distanceMeters, radiusMeters } = presence
		if (!counterpartRequired) return null

		switch (blockedReason) {
			case "counterpart_absent":
				return (
					<StatusPanel
						variant="waiting"
						title={`Waiting for the ${cpLabel}`}
						icon={
							<HugeiconsIcon
								icon={Loading03Icon}
								className="text-primary size-5 animate-spin"
								strokeWidth={2}
							/>
						}
					>
						<p>They need to complete verification on their device. This updates automatically.</p>
					</StatusPanel>
				)
			case "counterpart_stale":
				return (
					<StatusPanel
						variant="warning"
						title={`${cpLabel.charAt(0).toUpperCase() + cpLabel.slice(1)} check expired`}
						icon={
							<HugeiconsIcon
								icon={AlertCircleFreeIcons}
								className="size-5 text-amber-600 dark:text-amber-400"
								strokeWidth={2}
							/>
						}
					>
						<p>
							The {cpLabel}&apos;s presence check expired. Ask them to re-verify, then this will
							continue automatically.
						</p>
					</StatusPanel>
				)
			case "too_far":
				return (
					<StatusPanel
						variant="error"
						title="Too far apart"
						icon={
							<HugeiconsIcon
								icon={MapPinFreeIcons}
								className="text-destructive size-5"
								strokeWidth={2}
							/>
						}
					>
						<p>
							You and the {cpLabel} appear to be {distanceMeters} m apart, outside the required{" "}
							{radiusMeters} m. Move closer to each other and re-capture.
						</p>
						{showRecapture ? (
							<Button
								type="button"
								variant="outline"
								className="mt-3 w-full"
								onClick={handleRecapture}
							>
								Re-capture my location
							</Button>
						) : null}
					</StatusPanel>
				)
			default:
				return null
		}
	}

	const showGeneralError =
		error &&
		presence?.blockedReason !== "too_far" &&
		!(selfCaptured && presence?.counterpartRequired)

	return (
		<div className="fixed inset-0 z-10 flex items-center justify-center overflow-hidden overscroll-none px-4 py-4 sm:px-6 sm:py-6">
			{/* Ambient background */}
			<motion.div
				className="pointer-events-none absolute top-1/3 left-1/2 h-[400px] w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-[0.12] blur-[100px] md:h-[500px] md:w-[500px] md:blur-[120px]"
				style={{
					background:
						"radial-gradient(circle, var(--accent) 0%, var(--primary) 40%, var(--secondary) 80%, var(--chart-4) 100%)",
				}}
				animate={{
					scale: [1, 1.1, 0.95, 1.05, 1],
					x: [0, 30, -20, 15, 0],
					y: [0, -20, 25, -10, 0],
				}}
				transition={{
					duration: 30,
					repeat: Infinity,
					ease: "easeInOut",
				}}
			/>
			<div
				className="pointer-events-none absolute inset-0 opacity-[0.04] dark:opacity-[0.06]"
				style={{
					backgroundImage: `
						linear-gradient(to right, var(--border) 1px, transparent 1px),
						linear-gradient(to bottom, var(--border) 1px, transparent 1px)
					`,
					backgroundSize: "40px 40px",
				}}
			/>
			<div className="from-primary/8 to-secondary/8 pointer-events-none absolute inset-0 bg-linear-to-br" />

			<div className="relative z-10 mx-auto flex w-full max-w-lg flex-col items-center gap-3 sm:gap-4">
				<Logo size="sm" text="" showIcon className="shrink-0 opacity-90" />

				<Card className="border-border bg-card relative w-full overflow-hidden shadow-xl shadow-black/5 dark:shadow-black/40">
					<motion.div
						aria-hidden="true"
						className="absolute inset-x-0 top-0 h-[3px]"
						style={{
							background:
								"linear-gradient(90deg, var(--primary) 0%, var(--accent) 33%, var(--secondary) 66%, var(--chart-4) 100%, var(--primary) 200%)",
							backgroundSize: "200% 100%",
						}}
						animate={{
							backgroundPosition: ["0% 0%", "-200% 0%"],
						}}
						transition={{
							duration: 12,
							repeat: Infinity,
							ease: "linear",
						}}
					/>

					<CardHeader className="space-y-2 pb-1 sm:space-y-3 sm:pb-2">
						<span className="border-border text-muted-foreground inline-flex w-fit items-center gap-1.5 rounded-full border bg-(--background)/60 px-2.5 py-1 font-mono text-[10px] tracking-wide uppercase backdrop-blur sm:text-[11px]">
							<span
								className="bg-chart-5 inline-flex size-1.5 animate-pulse rounded-full"
								aria-hidden="true"
							/>
							In-person verification
						</span>
						<div className="space-y-1.5">
							<CardTitle className="font-poppins text-lg font-bold tracking-tight sm:text-xl">
								Verify in-person presence
							</CardTitle>
							<CardDescription className="text-sm leading-relaxed">
								{role === "principal"
									? "Complete your selfie liveness and location check to open the document for signing."
									: "Complete your selfie liveness and location check before applying your notary signature."}
							</CardDescription>
						</div>
					</CardHeader>

					<CardContent className="space-y-3 pt-1 sm:space-y-4 sm:pt-2">
						<PresenceStepIndicator steps={steps} />

						{/* Step icons hint row */}
						<div className="text-muted-foreground flex items-center justify-center gap-6 text-[11px]">
							<span className="flex items-center gap-1.5">
								<HugeiconsIcon icon={UserCircleFreeIcons} className="size-3.5" strokeWidth={2} />
								Selfie liveness
							</span>
							<span className="flex items-center gap-1.5">
								<HugeiconsIcon icon={MapPinFreeIcons} className="size-3.5" strokeWidth={2} />
								GPS proximity
							</span>
						</div>

						{showLivenessRetry ? (
							<Button
								type="button"
								size="sm"
								className="w-full"
								onClick={() => void runHostedLiveness()}
							>
								Retry liveness check
							</Button>
						) : null}

						{showRecapture && presence?.blockedReason !== "too_far" ? (
							<Button
								type="button"
								variant="outline"
								size="sm"
								className="w-full"
								onClick={handleRecapture}
							>
								Re-capture my location
							</Button>
						) : null}

						{selfCaptured ? renderWaiting() : null}

						{presence?.gateOpen ? (
							<StatusPanel
								variant="success"
								title="Presence confirmed"
								icon={
									<HugeiconsIcon
										icon={CheckmarkCircle02Icon}
										className="size-5 text-emerald-600 dark:text-emerald-400"
										strokeWidth={2}
									/>
								}
							>
								<div className="flex items-center gap-2">
									<HugeiconsIcon
										icon={Loading03Icon}
										className="size-4 animate-spin text-emerald-600 dark:text-emerald-400"
										strokeWidth={2}
									/>
									<span>Opening the document to sign…</span>
								</div>
							</StatusPanel>
						) : null}

						{showGeneralError ? (
							<StatusPanel
								variant="error"
								title="Something went wrong"
								icon={
									<HugeiconsIcon
										icon={AlertCircleFreeIcons}
										className="text-destructive size-5"
										strokeWidth={2}
									/>
								}
							>
								<p role="alert">{error}</p>
							</StatusPanel>
						) : null}
					</CardContent>
				</Card>
			</div>
		</div>
	)
}
