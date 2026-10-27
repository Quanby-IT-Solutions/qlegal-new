"use client"

import * as React from "react"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import type {
	SessionSignerQueueEntry,
	SessionSignerQueueSnapshot,
	SessionSignerQueueStatus,
} from "@/features/sessions/api/session-signer-queue.hooks"

function statusLabel(status: SessionSignerQueueStatus): string {
	switch (status) {
		case "waiting":
			return "Waiting"
		case "next":
			return "Upcoming"
		case "connecting":
			return "Connecting"
		case "in_notarization":
			return "In session"
		case "completed":
			return "Completed"
		case "skipped":
			return "Skipped"
		case "no_show":
			return "No show"
		default:
			return status
	}
}

function formatTurnLabel(iso: string | null | undefined): string | null {
	if (!iso) return null
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return null
	return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
}

function waitingCopy(args: {
	entry: SessionSignerQueueEntry | undefined
	turnOpensAt?: string | null
	scheduledAt?: string | null
}): string {
	const { entry, turnOpensAt, scheduledAt } = args
	const opensLabel = formatTurnLabel(turnOpensAt) ?? formatTurnLabel(scheduledAt)
	if (!entry) {
		return opensLabel
			? `Your turn opens at ${opensLabel}. Stay on this page — you will enter automatically when the window opens.`
			: "You are not on the signer list for this session yet. Wait for the notary to assign you, then stay on this page."
	}
	if (entry.status === "connecting" || entry.status === "in_notarization") {
		return "Your turn is open. Connecting you to the Electronic Notary Public…"
	}
	if (entry.status === "completed") {
		return "Your turn is complete. Follow any post-session instructions from the platform."
	}
	if (entry.status === "skipped" || entry.status === "no_show") {
		return `Your queue status is ${statusLabel(entry.status)}. Contact the notary if you still need to sign.`
	}
	if (opensLabel) {
		return `Your turn opens at ${opensLabel}. Keep this page open — you will join automatically when the window begins.`
	}
	return "Your scheduled joining window is not open yet. Keep this page open."
}

export function SignerQueueWaitingCard({
	snapshot,
	currentUserId,
	connecting,
	onRefresh,
	turnOpensAt,
	scheduledAt,
	className,
}: {
	snapshot: SessionSignerQueueSnapshot | undefined
	currentUserId: string | undefined
	connecting?: boolean
	onRefresh?: () => void
	/** Earliest moment this signer may join (scheduledAt − lead). */
	turnOpensAt?: string | null
	scheduledAt?: string | null
	className?: string
}) {
	const myEntry = snapshot?.entries.find(e => e.signerUserId === currentUserId)

	return (
		<div
			className={cn(
				"bg-background/60 space-y-3 rounded-lg border p-4 text-sm leading-relaxed",
				className
			)}
		>
			<div className="flex flex-wrap items-center gap-2">
				<p className="text-foreground font-medium">Your signing turn</p>
				{myEntry ? (
					<Badge variant="secondary" className="text-xs">
						{statusLabel(myEntry.status)}
					</Badge>
				) : null}
			</div>
			<p className="text-muted-foreground">
				{waitingCopy({ entry: myEntry, turnOpensAt, scheduledAt })}
			</p>
			{myEntry && myEntry.pendingDocumentFileObjectIds.length > 0 ? (
				<p className="text-muted-foreground text-xs">
					Documents assigned to you: {myEntry.pendingDocumentFileObjectIds.length}
				</p>
			) : null}
			{onRefresh ? (
				<Button type="button" variant="outline" size="sm" disabled={connecting} onClick={onRefresh}>
					{connecting ? "Refreshing…" : "Refresh status"}
				</Button>
			) : null}
		</div>
	)
}
