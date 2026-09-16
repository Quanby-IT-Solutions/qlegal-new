"use client"

import * as React from "react"
import Link from "next/link"

import { Badge } from "@/core/components/ui/badge"
import { buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"
import { useDailyLivenessStatusQuery } from "@/features/appointments/api/daily-liveness.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { profilePath } from "@/features/profile/lib/profile-routes"

interface DailyLivenessSessionGateProps {
	/** When true, parent enables location / join that depend on today's pass. */
	onVerifiedChange: (verified: boolean) => void
	className?: string
	compact?: boolean
	title?: string
	description?: string
}

/**
 * Session surfaces (REN lobby, IEN, hearing) only show today's daily pass status.
 * HyperVerge runs from Profile / login prompt — not per meeting.
 */
export function DailyLivenessSessionGate({
	onVerifiedChange,
	className,
	compact = false,
	title = "Today's liveness",
	description = "Complete once per day on your Profile (Asia/Manila). Sessions reuse that pass — no new selfie per meeting.",
}: DailyLivenessSessionGateProps) {
	const profileQ = useAuthProfileMeQuery()
	const statusQ = useDailyLivenessStatusQuery({
		enabled: true,
		staleTime: 5 * 1000,
	})

	const profile = profileQ.data
	const required = profile?.dailyLivenessRequired !== false
	const fromProfile = profile?.dailyLivenessComplete === true
	const fromStatus = (statusQ.data as { isVerified?: boolean } | undefined)?.isVerified === true
	const loading = (profileQ.isLoading && !profile) || (statusQ.isLoading && !statusQ.data)
	const isVerified = !required || fromProfile || fromStatus

	React.useEffect(() => {
		onVerifiedChange(isVerified)
	}, [isVerified, onVerifiedChange])

	const livenessHref = profilePath(profile?.role, { focus: "liveness" })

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
				) : (
					<div className="space-y-2">
						<p className={cn("text-muted-foreground", compact ? "text-xs" : "text-sm")}>
							Finish today&apos;s selfie check on your Profile, then return here.
						</p>
						<Link
							href={livenessHref}
							className={cn(
								buttonVariants({ size: compact ? "sm" : "default" }),
								"w-full sm:w-auto"
							)}
						>
							Go to Profile liveness
						</Link>
					</div>
				)}
			</CardContent>
		</Card>
	)
}
