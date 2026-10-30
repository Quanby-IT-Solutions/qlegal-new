"use client"

import type { UserProfile } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"
import { useDailyLivenessStatusQuery } from "@/features/appointments/api/daily-liveness.hooks"

interface DailyLivenessCardProps {
	profile: UserProfile
	className?: string
}

export function DailyLivenessCard({ profile, className }: DailyLivenessCardProps) {
	const required = profile.dailyLivenessRequired
	const statusQ = useDailyLivenessStatusQuery({ enabled: required })

	if (!required) return null

	const fromProfile = profile.dailyLivenessComplete
	const fromStatus = statusQ.data?.isVerified === true
	const isComplete = fromStatus || fromProfile
	const statusPending =
		!isComplete && (statusQ.isPending || (statusQ.isFetching && statusQ.data === undefined))

	return (
		<Card
			id="profile-daily-liveness"
			className={cn("border-border/80 scroll-mt-24 shadow-sm lg:gap-3 lg:py-3", className)}
		>
			<CardHeader className="space-y-2 pb-3 lg:pb-1">
				<div className="flex items-start justify-between gap-3">
					<div className="space-y-1">
						<CardTitle className="text-base">Today&apos;s liveness</CardTitle>
						<CardDescription>
							Complete a selfie check once per calendar day (Asia/Manila). Start it in the session
							lobby on your first session of the day. Later sessions reuse that pass.
						</CardDescription>
					</div>
					<Badge
						variant="outline"
						className={cn(
							"shrink-0",
							isComplete
								? "border-transparent bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-100"
								: statusPending
									? undefined
									: "border-transparent bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-100"
						)}
					>
						{isComplete ? "Complete" : statusPending ? "Checking…" : "Pending"}
					</Badge>
				</div>
			</CardHeader>
			<CardContent>
				{isComplete ? (
					<p className="text-muted-foreground text-sm">
						You&apos;re verified for today
						{profile.dailyLivenessValidForDate ? ` (${profile.dailyLivenessValidForDate})` : ""}.
					</p>
				) : statusPending ? (
					<p className="text-muted-foreground text-sm">Checking today&apos;s liveness status…</p>
				) : (
					<p className="text-sm leading-relaxed">
						Complete today&apos;s check in the session lobby on your first session.
					</p>
				)}
			</CardContent>
		</Card>
	)
}
