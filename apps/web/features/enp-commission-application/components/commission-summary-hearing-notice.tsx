"use client"

import type { Route } from "next"
import Link from "next/link"

import type { EnpCommissionSummaryHearing } from "@repo/contracts"

import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

export function CommissionSummaryHearingNotice({
	hearing,
	hearingStatus,
	applicationStatus,
}: {
	hearing: EnpCommissionSummaryHearing
	hearingStatus?: string | null
	applicationStatus?: string | null
}) {
	if (!hearing.scheduledAt) return null

	const scheduledLabel = new Date(hearing.scheduledAt).toLocaleString()
	const lobbyPath = hearing.roomId
		? `/commission-hearings/${hearing.roomId}/lobby`
		: hearing.lobbyPath?.trim()
	const noticePath = hearing.roomId ? `/commission-hearings/${hearing.roomId}/notice` : null
	const showOutcome =
		hearingStatus === "ended" ||
		applicationStatus === "approved" ||
		applicationStatus === "rejected"
	const actionPath = showOutcome ? noticePath : lobbyPath
	const instructions = hearing.instructions?.trim()

	return (
		<div className="border-border flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-end sm:justify-between">
			<div className="min-w-0 space-y-1">
				<p className="text-foreground text-sm font-medium">
					{showOutcome ? "Virtual summary hearing completed" : "Virtual summary hearing scheduled"}
				</p>
				<p className="text-muted-foreground text-sm leading-relaxed">
					{scheduledLabel}
					{showOutcome
						? " — outcome and decision notice are available."
						: " — join from the lobby when the ENA starts the hearing."}
				</p>
				{instructions ? (
					<p className="text-muted-foreground text-sm leading-relaxed">
						<span className="text-foreground">Instructions:</span> {instructions}
					</p>
				) : null}
			</div>
			{actionPath ? (
				<Link
					href={actionPath as Route}
					className={cn(buttonVariants({ variant: "outline", size: "sm" }), "shrink-0")}
				>
					{showOutcome ? "View outcome" : "Open lobby"}
				</Link>
			) : null}
		</div>
	)
}
