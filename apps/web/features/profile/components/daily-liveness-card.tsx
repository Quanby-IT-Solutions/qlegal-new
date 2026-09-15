"use client"

import * as React from "react"
import { toast } from "sonner"

import type { UserProfile } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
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
	useDailyLivenessStatusQuery,
	useStartDailyLivenessMutation,
} from "@/features/appointments/api/daily-liveness.hooks"
import { profilePath } from "@/features/profile/lib/profile-routes"

interface DailyLivenessCardProps {
	profile: UserProfile
	onRefetch?: () => void | Promise<unknown>
	className?: string
}

export function DailyLivenessCard({ profile, onRefetch, className }: DailyLivenessCardProps) {
	const required = profile.dailyLivenessRequired
	const statusQ = useDailyLivenessStatusQuery({ enabled: required })
	const startMut = useStartDailyLivenessMutation()
	const [lastError, setLastError] = React.useState<string | null>(null)

	if (!required) return null

	const fromProfile = profile.dailyLivenessComplete
	const fromStatus = (statusQ.data as { isVerified?: boolean } | undefined)?.isVerified === true
	const isComplete = fromStatus || fromProfile
	const busy = startMut.isPending || statusQ.isFetching

	async function runDailyLiveness() {
		setLastError(null)
		try {
			const startMutate = startMut.mutateAsync as unknown as (vars: {
				returnPath?: string
			}) => Promise<{ redirectUrl?: string | null; alreadyVerified?: boolean }>
			const result = await startMutate({
				returnPath: profilePath(profile.role, { focus: "liveness" }),
			})
			if (result.alreadyVerified) {
				toast.success("Today's liveness check is complete")
				await statusQ.refetch()
				await onRefetch?.()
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

	return (
		<Card
			id="profile-daily-liveness"
			className={cn("border-border/80 shadow-sm scroll-mt-24", className)}
		>
			<CardHeader className="space-y-2 pb-3">
				<div className="flex items-start justify-between gap-3">
					<div className="space-y-1">
						<CardTitle className="text-base">Today&apos;s liveness</CardTitle>
						<CardDescription>
							Complete a HyperVerge selfie check once per calendar day (Asia/Manila). REN lobby and
							IEN presence use this daily pass instead of a per-meeting check.
						</CardDescription>
					</div>
					<Badge variant={isComplete ? "default" : "destructive"}>
						{isComplete ? "Complete" : "Required"}
					</Badge>
				</div>
			</CardHeader>
			<CardContent className="space-y-3">
				{isComplete ? (
					<p className="text-muted-foreground text-sm">
						You&apos;re verified for today
						{profile.dailyLivenessValidForDate
							? ` (${profile.dailyLivenessValidForDate})`
							: ""}
						.
					</p>
				) : (
					<p className="text-sm leading-relaxed">
						Run today&apos;s check before joining meetings or capturing IEN presence.
					</p>
				)}
				{lastError ? <p className="text-destructive text-sm">{lastError}</p> : null}
				{!isComplete ? (
					<Button disabled={busy} onClick={() => void runDailyLiveness()}>
						{busy ? "Starting…" : "Start today's liveness"}
					</Button>
				) : null}
			</CardContent>
		</Card>
	)
}
