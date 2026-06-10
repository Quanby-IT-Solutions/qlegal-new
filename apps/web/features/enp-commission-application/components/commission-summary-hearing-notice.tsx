"use client"

import Link from "next/link"
import type { Route } from "next"

import type { EnpCommissionSummaryHearing } from "@repo/contracts"

import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

export function CommissionSummaryHearingNotice({
	hearing,
}: {
	hearing: EnpCommissionSummaryHearing
}) {
	if (!hearing.scheduledAt) return null

	const scheduledLabel = new Date(hearing.scheduledAt).toLocaleString()
	const lobbyPath = hearing.roomId
		? `/commission-hearings/${hearing.roomId}/lobby`
		: hearing.lobbyPath?.trim()

	return (
		<div className="rounded-lg border border-sky-500/30 bg-sky-500/5 px-4 py-3 text-sm">
			<p className="font-medium text-sky-900 dark:text-sky-200">Virtual summary hearing scheduled</p>
			<p className="text-muted-foreground mt-1 text-xs leading-relaxed">
				Your Electronic Notary Administrator has scheduled your virtual summary hearing on{" "}
				<span className="text-foreground font-medium">{scheduledLabel}</span>. Open the hearing
				lobby, then join when the ENA starts the hearing.
			</p>
			{hearing.instructions?.trim() ? (
				<p className="text-muted-foreground mt-2 text-xs leading-relaxed">
					<span className="text-foreground font-medium">ENA instructions:</span>{" "}
					{hearing.instructions.trim()}
				</p>
			) : null}
			{lobbyPath ? (
				<div className="mt-3">
					<Link href={lobbyPath as Route} className={cn(buttonVariants({ size: "sm" }))}>
						Open hearing lobby
					</Link>
				</div>
			) : null}
		</div>
	)
}
