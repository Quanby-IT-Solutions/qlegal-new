"use client"

import * as React from "react"
import { toast } from "sonner"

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
import {
	useDailyLivenessStatusQuery,
	useStartDailyLivenessMutation,
} from "@/features/appointments/api/daily-liveness.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { LobbyCheckRow } from "@/features/sessions/components/lobby-check-row"

interface DailyLivenessSessionGateProps {
	/** When true, parent enables location / join that depend on today's pass. */
	onVerifiedChange: (verified: boolean) => void
	className?: string
	compact?: boolean
	title?: string
	description?: string
	/** `row`: one line of the compact lobby checks card. Same states, copy and Start button. */
	layout?: "card" | "row"
}

const DEFAULT_DESCRIPTION =
	"Complete once per day (Asia/Manila) on your first session. Later sessions reuse that pass."

function currentReturnPath(): string {
	if (typeof window === "undefined") return "/appointments"
	const path = `${window.location.pathname}${window.location.search}`
	return path.startsWith("/") ? path : "/appointments"
}

/**
 * Session surfaces (REN lobby, IEN, hearing) start today's daily pass when it is missing.
 * A pass covers the rest of the Asia/Manila day — no new selfie per meeting.
 * Hidden entirely when the daily-liveness platform module is off (`dailyLivenessRequired` false).
 */
export function DailyLivenessSessionGate({
	onVerifiedChange,
	className,
	compact = false,
	title = "Today's liveness",
	description = DEFAULT_DESCRIPTION,
	layout = "card",
}: DailyLivenessSessionGateProps) {
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data
	const profileLoaded = Boolean(profile)
	const required = profile?.dailyLivenessRequired === true

	const statusQ = useDailyLivenessStatusQuery({
		enabled: required,
		staleTime: 5 * 1000,
	})
	const startMut = useStartDailyLivenessMutation()
	const [lastError, setLastError] = React.useState<string | null>(null)
	const [confirmedComplete, setConfirmedComplete] = React.useState(false)

	const fromProfile = profile?.dailyLivenessComplete === true
	const fromStatus = statusQ.data?.isVerified === true
	const loading =
		(profileQ.isLoading && !profile) || (required && statusQ.isLoading && !statusQ.data)
	const isVerified =
		(profileLoaded && !required) || fromProfile || fromStatus || confirmedComplete
	const canStartHere = profile?.role === "enp" || profile?.role === "client"
	const starting = startMut.isPending

	React.useEffect(() => {
		onVerifiedChange(isVerified)
	}, [isVerified, onVerifiedChange])

	async function runDailyLiveness() {
		if (loading || isVerified || starting || !canStartHere || !required) return
		setLastError(null)
		try {
			const result = await startMut.mutateAsync({
				returnPath: currentReturnPath(),
			})
			if (result.alreadyVerified) {
				setConfirmedComplete(true)
				toast.success("Today's liveness check is complete")
				await statusQ.refetch()
				await profileQ.refetch()
				return
			}
			if (!result.redirectUrl) {
				throw new Error("No redirect URL returned from HyperVerge")
			}
			toast.success("Opening HyperVerge liveness…")
			globalThis.location.href = result.redirectUrl
		} catch (e) {
			const msg = getOrpcMutationErrorMessage(
				e,
				"Could not start today's liveness check. Complete identity verification first if prompted."
			)
			setLastError(msg)
			toast.error(msg)
		}
	}

	if (profileLoaded && !required) {
		return null
	}

	if (!profileLoaded) {
		return null
	}

	if (layout === "row") {
		return (
			<LobbyCheckRow
				testId="lobby-liveness-row"
				className={className}
				state={loading ? "spin" : isVerified ? "done" : "wait"}
				statusText={!loading && !isVerified ? "Required" : undefined}
				title={title}
				status={
					loading ? (
						"Checking…"
					) : (
						<span className="inline-flex flex-wrap items-center gap-1.5">
							<span className="text-xs">Status</span>
							<Badge
								variant="outline"
								className={cn(
									isVerified && "border-emerald-200 bg-emerald-50 text-emerald-700"
								)}
							>
								{isVerified ? "Complete" : "Required"}
							</Badge>
						</span>
					)
				}
				autoExpand={!loading && !isVerified}
				lockOpen={!loading && !isVerified}
				details={
					<div className="space-y-1.5">
						<p className="text-muted-foreground text-xs leading-snug">{description}</p>
						{isVerified ? (
							<p className="text-[13px] text-emerald-600 dark:text-emerald-400">
								Today&apos;s check is done. Continue with location verification.
							</p>
						) : loading ? null : canStartHere ? (
							<>
								<p className="text-muted-foreground text-[13px]">
									Start today&apos;s selfie check here. It covers the rest of the day.
								</p>
								{lastError ? <p className="text-destructive text-[13px]">{lastError}</p> : null}
								<Button
									className="mt-2 h-12 w-full rounded-xl text-base font-semibold"
									disabled={starting}
									onClick={() => void runDailyLiveness()}
								>
									{starting ? "Starting…" : "Start liveness"}
								</Button>
							</>
						) : (
							<p className="text-muted-foreground text-[13px]">
								Today&apos;s liveness check is still required before you continue.
							</p>
						)}
					</div>
				}
			/>
		)
	}

	return (
		<Card className={cn(compact && "shadow-xs", className)}>
			<CardHeader className={cn(compact ? "gap-1 px-3 py-3 pb-2" : undefined)}>
				<CardTitle className={cn(compact ? "text-sm" : "text-base")}>{title}</CardTitle>
				<CardDescription className={cn(compact && "text-xs leading-snug")}>
					{description}
				</CardDescription>
			</CardHeader>
			<CardContent className={cn("space-y-3", compact && "px-3 pt-0 pb-3")}>
				<div className="flex flex-wrap items-center gap-2">
					<span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
						Status
					</span>
					{loading ? (
						<span className="text-muted-foreground inline-flex items-center gap-1.5 text-xs">
							<Spinner className="size-3.5" />
							Checking…
						</span>
					) : (
						<Badge variant="outline">{isVerified ? "Complete" : "Required"}</Badge>
					)}
				</div>

				{isVerified ? (
					<p
						className={cn(
							"text-emerald-600 dark:text-emerald-400",
							compact ? "text-xs" : "text-sm"
						)}
					>
						Today&apos;s check is done. Continue with location verification.
					</p>
				) : loading ? null : canStartHere ? (
					<div className="space-y-2">
						<p className={cn("text-muted-foreground", compact ? "text-xs" : "text-sm")}>
							Start today&apos;s selfie check here. It covers the rest of the day.
						</p>
						{lastError ? (
							<p className={cn("text-destructive", compact ? "text-xs" : "text-sm")}>{lastError}</p>
						) : null}
						<Button
							size={compact ? "sm" : "default"}
							className="w-full sm:w-auto"
							disabled={starting}
							onClick={() => void runDailyLiveness()}
						>
							{starting ? "Starting…" : "Start liveness"}
						</Button>
					</div>
				) : (
					<p className={cn("text-muted-foreground", compact ? "text-xs" : "text-sm")}>
						Today&apos;s liveness check is still required before you continue.
					</p>
				)}
			</CardContent>
		</Card>
	)
}
