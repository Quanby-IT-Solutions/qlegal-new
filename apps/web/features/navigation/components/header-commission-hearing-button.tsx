"use client"

import type { Route } from "next"
import Link from "next/link"
import { Calendar03FreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { buttonVariants } from "@/core/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import { cn } from "@/core/lib/utils"
import { useMyEnpCommissionApplicationsQuery } from "@/features/enp-commission-application/api/enp-commission-application.hooks"

/** Compact header control — hearing details live in a popover instead of a page banner. */
export function HeaderCommissionHearingButton() {
	const appsQ = useMyEnpCommissionApplicationsQuery()
	const application =
		appsQ.data?.find(app => app.summaryHearing.scheduledAt) ??
		appsQ.data?.find(app => app.status === "hearing_scheduled") ??
		null
	const hearing = application?.summaryHearing
	if (!hearing?.scheduledAt) return null

	const scheduledLabel = new Date(hearing.scheduledAt).toLocaleString()
	const lobbyPath = hearing.roomId
		? `/commission-hearings/${hearing.roomId}/lobby`
		: hearing.lobbyPath?.trim()
	const noticePath = hearing.roomId ? `/commission-hearings/${hearing.roomId}/notice` : null
	const showOutcome =
		application?.hearingStatus === "ended" ||
		application?.status === "approved" ||
		application?.status === "rejected"
	const actionPath = showOutcome ? noticePath : lobbyPath
	const instructions = hearing.instructions?.trim()

	return (
		<Popover>
			<PopoverTrigger
				className={cn(
					"border-primary/30 text-primary hover:bg-primary/5 inline-flex size-8 shrink-0 items-center justify-center rounded-full border transition-colors sm:h-8 sm:w-auto sm:gap-1.5 sm:px-3"
				)}
				aria-label={
					showOutcome ? "Virtual summary hearing completed" : "Virtual summary hearing scheduled"
				}
			>
				<HugeiconsIcon icon={Calendar03FreeIcons} className="size-3.5" strokeWidth={2} />
				<span className="hidden text-xs font-semibold sm:inline">
					{showOutcome ? "Hearing done" : "Hearing"}
				</span>
			</PopoverTrigger>
			<PopoverContent align="end" className="w-[min(22rem,calc(100vw-2rem))] space-y-3 p-4">
				<div className="space-y-1">
					<p className="text-foreground text-sm font-medium">
						{showOutcome
							? "Virtual summary hearing completed"
							: "Virtual summary hearing scheduled"}
					</p>
					<p className="text-muted-foreground text-xs leading-relaxed">
						{scheduledLabel}
						{showOutcome
							? " — outcome and decision notice are available."
							: " — join from the lobby when the ENA starts the hearing."}
					</p>
					{instructions ? (
						<p className="text-muted-foreground text-xs leading-relaxed">
							<span className="text-foreground font-medium">Instructions:</span> {instructions}
						</p>
					) : null}
				</div>
				{actionPath ? (
					<Link
						href={actionPath as Route}
						className={cn(buttonVariants({ size: "sm" }), "w-full")}
					>
						{showOutcome ? "View outcome" : "Open lobby"}
					</Link>
				) : null}
			</PopoverContent>
		</Popover>
	)
}
